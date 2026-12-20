// Demo seed: one sample program with 2 stages and 5 donors' donations on testnet, through the app's real routes.
//   pnpm --filter web seed                         # against http://localhost:3000 (pnpm dev running)
//   pnpm --filter web seed https://<app>.vercel.app
// Needs apps/web/.env.local (DEMO_FAUCET_SECRET funds the donors with test USDC).
// Writes apps/web/.data/seed.json (or $SEED_OUT) with the steward secrets (import into Freighter for the demo), donor
// secrets (to object with) and receipt codes. Testnet keys only: never reuse them anywhere else.
import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import {
  Address, Asset, BASE_FEE, Contract, Horizon, Keypair, Networks, Operation, TransactionBuilder, nativeToScVal, rpc,
} from "@stellar/stellar-sdk";
import { poseidon2 } from "poseidon-lite";

const base = (process.argv[2] ?? "http://localhost:3000").replace(/\/$/, "");

// Testnet services drop connections now and then (ECONNRESET). Retry network failures, except for creating
// the program, which is not safe to repeat. Everything else here is idempotent: reads, friendbot, and
// transaction submission (a resent transaction has the same hash) or donation recording (keyed by tx).
const realFetch = globalThis.fetch;
globalThis.fetch = async (input, init) => {
  const url = String(input instanceof Request ? input.url : input);
  const retryable = !(init?.method === "POST" && url.endsWith("/api/programs"));
  for (let attempt = 1; ; attempt++) {
    try {
      return await realFetch(input, init);
    } catch (e) {
      if (!retryable || attempt >= 4) throw e;
      console.log(`  network error on ${new URL(url).host} (${e.cause?.code ?? e.message}), retry ${attempt}`);
      await new Promise((r) => setTimeout(r, 1500 * attempt));
    }
  }
};
const webDir = fileURLToPath(new URL("../", import.meta.url));
const env = Object.fromEntries(
  readFileSync(webDir + ".env.local", "utf8").split("\n")
    .map((l) => l.match(/^([A-Z0-9_]+)=(.*)$/)).filter(Boolean).map((m) => [m[1], m[2].replace(/^"|"$/g, "")]),
);
const NETWORK = Networks.TESTNET;
const horizon = new Horizon.Server(env.NEXT_PUBLIC_STELLAR_HORIZON_URL ?? "https://horizon-testnet.stellar.org");
const server = new rpc.Server(env.NEXT_PUBLIC_STELLAR_RPC_URL ?? "https://soroban-testnet.stellar.org");
const USDC = new Asset("USDC", env.NEXT_PUBLIC_USDC_ISSUER);
const USDC_SAC = env.NEXT_PUBLIC_USDC_CONTRACT_ID;
const faucet = Keypair.fromSecret(env.DEMO_FAUCET_SECRET);

const DONORS = Number(process.env.SEED_DONORS ?? 5);
const DONATION_USDC = 4; // 5 x 4 = 20 USDC covers both 10 USDC stages; 3 donors (e2e) cover stage 1
const PROGRAM = {
  // SEED_PROGRAM_NAME lets a verification run use a clearly different name from the demo program.
  name: process.env.SEED_PROGRAM_NAME ?? "Masjid Al-Ikhlas renovation",
  worshipType: "mosque",
  city: "Bandung",
  description: "Replace the leaking roof and repaint the prayer hall before Ramadan.",
  country: "ID",
  targetFiat: 326_000,
  stages: [
    { title: "Roof: materials and labor", amountFiat: 163_000 },
    { title: "Prayer hall: paint and finishing", amountFiat: 163_000 },
  ],
  preset: "collective-2-of-3",
};

const step = (msg) => console.log(`\n== ${msg}`);
const rand31 = () => BigInt("0x" + randomBytes(31).toString("hex"));

async function call(path, { method = "POST", body, cookie } = {}) {
  const res = await fetch(base + path, {
    method,
    headers: { "content-type": "application/json", ...(cookie ? { cookie } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${method} ${path} -> ${res.status}: ${json.error ?? JSON.stringify(json)}`);
  return { json, res };
}

async function friendbot(pk) {
  const ok = await horizon.loadAccount(pk).then(() => true, () => false);
  if (!ok) await fetch(`https://friendbot.stellar.org/?addr=${pk}`);
}

/** Sign in like Freighter would: sign the SEP-10 challenge with the steward key. Returns the session cookie. */
async function signIn(kp) {
  const { json } = await call("/api/auth/challenge", { body: { address: kp.publicKey() } });
  const tx = TransactionBuilder.fromXdr(json.transaction, NETWORK);
  tx.sign(kp);
  const { res } = await call("/api/auth/verify", { body: { transaction: tx.toXdr() } });
  return res.headers.get("set-cookie").split(";")[0];
}

async function sorobanSend(kp, op) {
  const tx = new TransactionBuilder(await server.getAccount(kp.publicKey()), { fee: BASE_FEE, networkPassphrase: NETWORK })
    .setTimeout(60).addOperation(op).build();
  const prepared = await server.prepareTransaction(tx);
  prepared.sign(kp);
  const sent = await server.sendTransaction(prepared);
  if (sent.status === "ERROR") throw new Error("transaction rejected");
  const final = await server.pollTransaction(sent.hash, { attempts: 30 });
  if (final.status !== "SUCCESS") throw new Error(`transaction ${final.status}`);
  return sent.hash;
}

const registryDonate = (program, from, amount, commitment) =>
  new Contract(program.registryContractId).call("donate", nativeToScVal(program.id, { type: "symbol" }), new Address(from).toScVal(),
    nativeToScVal(BigInt(Math.round(amount * 1e7)), { type: "i128" }), nativeToScVal(commitment, { type: "u256" }));
const usdcTransfer = (from, to, amount) =>
  new Contract(USDC_SAC).call("transfer", new Address(from).toScVal(), new Address(to).toScVal(),
    nativeToScVal(BigInt(Math.round(amount * 1e7)), { type: "i128" }));

// --- run ---
const outDir = webDir + ".data/";
mkdirSync(outDir, { recursive: true });
const outFile = outDir + (process.env.SEED_OUT ?? "seed.json");
if (existsSync(outFile)) console.log(`(overwriting ${outFile}; the previous seed's program stays on chain and in the database)`);

step(`Stewards (3), app at ${base}`);
const stewards = [0, 1, 2].map(() => Keypair.random());
await Promise.all(stewards.map((k) => friendbot(k.publicKey())));
stewards.forEach((k, i) => console.log(`steward ${i + 1}: ${k.publicKey()}`));
const cookie = await signIn(stewards[0]);
console.log("steward 1 signed in");

step("Program (2 stages, Collective trust 2 of 3)");
const { json: created } = await call("/api/programs", {
  cookie,
  body: { ...PROGRAM, stewards: stewards.map((k) => k.publicKey()), creator: stewards[0].publicKey() },
});
const program = created.program;
console.log(`${program.name}: ${base}/programs/${program.id}`);
console.log(`escrow ${program.escrowContractId}, approver ${program.approverAccount}`);

step(`Donors (${DONORS} x ${DONATION_USDC} USDC)`);
const donors = [];
for (let i = 0; i < DONORS; i++) {
  const kp = Keypair.random();
  await friendbot(kp.publicKey());
  // Trustline, then test USDC from the demo faucet, then the donation itself (a SAC transfer into the escrow).
  const acc = await horizon.loadAccount(kp.publicKey());
  const trust = new TransactionBuilder(acc, { fee: BASE_FEE, networkPassphrase: NETWORK }).setTimeout(60)
    .addOperation(Operation.changeTrust({ asset: USDC })).build();
  trust.sign(kp);
  await horizon.submitTransaction(trust);
  await sorobanSend(faucet, usdcTransfer(faucet.publicKey(), kp.publicKey(), DONATION_USDC));

  const note = { secret: rand31(), nullifier: rand31() };
  const commitment = poseidon2([note.secret, note.nullifier]);
  // Version 2 programs: the registry's donate() moves the USDC into the escrow and appends the commitment in one tx.
  const txHash = await sorobanSend(
    kp,
    program.version === 2
      ? registryDonate(program, kp.publicKey(), DONATION_USDC, commitment)
      : usdcTransfer(kp.publicKey(), program.escrowContractId, DONATION_USDC),
  );
  const { json } = await call(`/api/programs/${program.id}/donations`, {
    body: { txHash, commitment: commitment.toString() },
  });
  const secret = `ijsecret-${program.id}-${note.secret.toString(16)}-${note.nullifier.toString(16)}`;
  donors.push({ account: kp.publicKey(), receiptCode: json.donation.receiptCode, leafIndex: json.donation.leafIndex, secret });
  console.log(`donor ${i + 1}: ${json.donation.receiptCode} (leaf ${json.donation.leafIndex})`);
}

writeFileSync(
  outFile,
  JSON.stringify(
    {
      warning: "Testnet-only demo keys. Do not reuse.",
      app: base,
      program: { id: program.id, url: `${base}/programs/${program.id}`, escrow: program.escrowContractId },
      stewards: stewards.map((k, i) => ({ steward: i + 1, publicKey: k.publicKey(), secret: k.secret() })),
      donors,
    },
    null,
    2,
  ),
);

step("Ready");
console.log(`Program: ${base}/programs/${program.id}`);
console.log(`Import steward secrets into Freighter (Testnet) from ${outFile}`);
console.log(`Donor secrets for objections and receipt codes for /lookup are in the same file.`);
