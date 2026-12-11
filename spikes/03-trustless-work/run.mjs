// Spike 3: Trustless Work multi-release escrow via API, 2 of 3 stewards approve, release to payout account.
// The TW API accepts one `approver` per escrow (no approvers/approvalsTarget), so the approver is a classic
// Stellar multisig account: 3 steward signers (weight 1), master weight 0, thresholds 2. Stellar enforces 2 of 3.
// Usage: node spikes/03-trustless-work/run.mjs   (reads apps/web/.env.local, needs `stellar` identity "spike")
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { Asset, Horizon, Keypair, Networks, Operation, TransactionBuilder } from "@stellar/stellar-sdk";

const root = fileURLToPath(new URL("../../", import.meta.url));
const env = Object.fromEntries(
  readFileSync(root + "apps/web/.env.local", "utf8").split("\n")
    .map((l) => l.match(/^([A-Z0-9_]+)=(.*)$/)).filter(Boolean).map((m) => [m[1], m[2].replace(/^"|"$/g, "")]),
);
const TW = env.TRUSTLESS_WORK_API_URL;
const horizon = new Horizon.Server(env.NEXT_PUBLIC_STELLAR_HORIZON_URL);
const USDC = new Asset("USDC", env.NEXT_PUBLIC_USDC_ISSUER);
const EXPERT = "https://stellar.expert/explorer/testnet";

// --- Accounts ---
const funder = Keypair.fromSecret(execFileSync("stellar", ["keys", "show", "spike"], { encoding: "utf8" }).trim());
const releaseSigner = Keypair.fromSecret(env.RELEASE_SIGNER_SECRET);
const payout = Keypair.fromSecret(env.PAYOUT_ACCOUNT_SECRET);
const buildDir = fileURLToPath(new URL("./build/", import.meta.url));
mkdirSync(buildDir, { recursive: true });
const accFile = buildDir + "accounts.json";
if (!existsSync(accFile)) {
  writeFileSync(accFile, JSON.stringify({
    approver: Keypair.random().secret(),
    stewards: [0, 1, 2].map(() => Keypair.random().secret()),
  }, null, 2));
}
const saved = JSON.parse(readFileSync(accFile, "utf8"));
const approver = Keypair.fromSecret(saved.approver);
const stewards = saved.stewards.map((s) => Keypair.fromSecret(s));

const exists = (pk) => horizon.loadAccount(pk).then(() => true, () => false);
const friendbot = async (pk) => { if (!(await exists(pk))) await fetch(`https://friendbot.stellar.org/?addr=${pk}`); };
const submit = async (sourcePk, ops, signers) => {
  const tx = new TransactionBuilder(await horizon.loadAccount(sourcePk), { fee: "1000", networkPassphrase: Networks.TESTNET })
    .setTimeout(60);
  ops.forEach((op) => tx.addOperation(op));
  const built = tx.build();
  signers.forEach((k) => built.sign(k));
  return horizon.submitTransaction(built);
};
const usdcBalance = async (pk) =>
  Number((await horizon.loadAccount(pk)).balances.find((b) => b.asset_code === "USDC" && b.asset_issuer === USDC.issuer)?.balance ?? 0);
const hasTrust = async (pk) => (await horizon.loadAccount(pk)).balances.some((b) => b.asset_code === "USDC" && b.asset_issuer === USDC.issuer);

await friendbot(approver.publicKey());
for (const s of stewards) await friendbot(s.publicKey());

// Approver multisig: 3 stewards weight 1, master 0, every threshold 2.
const appAcc = await horizon.loadAccount(approver.publicKey());
if (appAcc.thresholds.med_threshold !== 2) {
  await submit(approver.publicKey(), [
    ...stewards.map((s) => Operation.setOptions({ signer: { ed25519PublicKey: s.publicKey(), weight: 1 } })),
    Operation.setOptions({ masterWeight: 0, lowThreshold: 2, medThreshold: 2, highThreshold: 2 }),
  ], [approver]);
}
console.log("approver multisig:", approver.publicKey(), "signers:", stewards.map((s) => s.publicKey().slice(0, 6)).join(","));

for (const k of [funder, payout, releaseSigner]) {
  if (!(await hasTrust(k.publicKey()))) await submit(k.publicKey(), [Operation.changeTrust({ asset: USDC })], [k]);
}
if ((await usdcBalance(funder.publicKey())) < 10) {
  // Testnet DEX has XLM/USDC liquidity; buy 20 USDC for the donor side.
  await submit(funder.publicKey(), [Operation.pathPaymentStrictReceive({
    sendAsset: Asset.native(), sendMax: "200", destination: funder.publicKey(), destAsset: USDC, destAmount: "20", path: [],
  })], [funder]);
}
console.log("funder USDC:", await usdcBalance(funder.publicKey()));

// --- Trustless Work helpers ---
const tw = async (method, path, body) => {
  const res = await fetch(TW + path, {
    method, headers: { "x-api-key": env.TRUSTLESS_WORK_API_KEY, "content-type": "application/json" },
    body: body && JSON.stringify(body),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${method} ${path} ${res.status}: ${JSON.stringify(json)}`);
  return json;
};
const signAndSend = async (unsignedXdr, keys) => {
  const tx = TransactionBuilder.fromXDR(unsignedXdr, Networks.TESTNET);
  keys.forEach((k) => tx.sign(k));
  return tw("POST", "/helper/send-transaction", { signedXdr: tx.toXDR() });
};

// --- Deploy multi-release escrow ---
const deploy = await tw("POST", "/deployer/multi-release", {
  signer: funder.publicKey(),
  engagementId: `spike03-${Date.now()}`,
  title: "Spike 03 Masjid roof",
  description: "intereliJ spike: 2 stages, collective trust 2 of 3",
  platformFee: 0,
  roles: {
    approver: approver.publicKey(),
    serviceProvider: releaseSigner.publicKey(),
    platformAddress: releaseSigner.publicKey(),
    releaseSigner: releaseSigner.publicKey(),
    disputeResolver: releaseSigner.publicKey(),
  },
  milestones: [
    { description: "Stage 1: materials", amount: 2, receiver: payout.publicKey() },
    { description: "Stage 2: labor", amount: 3, receiver: payout.publicKey() },
  ],
  trustline: { symbol: "USDC", address: USDC.issuer }, // object, not the array the OpenAPI doc shows
});
const deployed = await signAndSend(deploy.unsignedTransaction, [funder]);
const contractId = deployed.contractId ?? deployed.escrow?.contractId;
console.log("deploy:", JSON.stringify({ ...deployed, escrow: undefined }).slice(0, 300));
console.log("escrow:", contractId, `${EXPERT}/contract/${contractId}`);

// --- Fund ---
const fund = await tw("POST", "/escrow/multi-release/fund-escrow", { contractId, signer: funder.publicKey(), amount: 5 });
const funded = await signAndSend(fund.unsignedTransaction, [funder]);
console.log("fund:", JSON.stringify(funded).slice(0, 200));

// --- Approve milestone 1 (index 0) ---
const approvePayload = { contractId, milestoneIndex: "0", approver: approver.publicKey() };
// Negative: one steward alone must be rejected by Stellar.
const one = await tw("POST", "/escrow/multi-release/approve-milestone", approvePayload);
const oneRes = await signAndSend(one.unsignedTransaction, [stewards[0]]).then((r) => `ACCEPTED ${JSON.stringify(r)}`, (e) => `REJECTED ${e.message.slice(0, 200)}`);
console.log("approve with 1 of 3:", oneRes);
// Positive: 2 of 3.
const two = await tw("POST", "/escrow/multi-release/approve-milestone", approvePayload);
const twoRes = await signAndSend(two.unsignedTransaction, [stewards[0], stewards[2]]);
console.log("approve with 2 of 3:", JSON.stringify(twoRes).slice(0, 200));

// --- Release milestone 1 to the payout account ---
const before = await usdcBalance(payout.publicKey());
const rel = await tw("POST", "/escrow/multi-release/release-milestone-funds", {
  contractId, releaseSigner: releaseSigner.publicKey(), milestoneIndex: "0",
});
const released = await signAndSend(rel.unsignedTransaction, [releaseSigner]);
console.log("release:", JSON.stringify(released).slice(0, 200));
const after = await usdcBalance(payout.publicKey());
console.log(`payout USDC ${before} -> ${after} (+${(after - before).toFixed(7)})`);

const escrow = (await tw("GET", `/helper/get-escrow-by-contract-ids?contractIds[]=${contractId}&validateOnChain=true`))?.[0];
console.log("milestones on chain:", JSON.stringify(escrow?.milestones?.map((m) => ({ d: m.description, amount: m.amount, flags: m.flags }))));
console.log("escrow balance:", escrow?.balance);

const pass = oneRes.startsWith("REJECTED") && after - before > 1.9;
console.log(pass ? "PASS" : "FAIL");
process.exit(pass ? 0 : 1);
