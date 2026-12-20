// pnpm --filter web demo:held
//
// Reproduces, on testnet, that the objection hold is enforced by Stellar and not by our backend:
//   1. deploys a steward account (STEWARD_ACCOUNT_WASM_HASH, 3 random stewards, threshold 2) for a fresh program in the
//      real registry, a Trustless Work multi-release escrow whose approver is that account, and binds them;
//   2. registers 3 donor commitments, opens stage 1's objection window and approves it with 2 stewards (succeeds);
//   3. opens stage 2, prepares and signs its approval while it is not held, then one donor objects anonymously with a
//      real Groth16 proof (1 of 3 donors: a third, so the stage is held);
//   4. submits the already signed approval anyway. Stellar applies it and it fails: the account's __check_auth reads
//      is_held from the registry and refuses with StageHeld (#6). The failed tx is on the ledger.
// Needs apps/web/.env.local: RELEASE_SIGNER_SECRET (registry admin, fee source), TRUSTLESS_WORK_API_URL/KEY,
// PAYOUT_ACCOUNT_PUBLIC_KEY, NEXT_PUBLIC_USDC_ISSUER, STEWARD_ACCOUNT_WASM_HASH and a registry
// (NEXT_PUBLIC_REGISTRY_V3_CONTRACT_ID, else NEXT_PUBLIC_REGISTRY_CONTRACT_ID).
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import {
  Address,
  BASE_FEE,
  Keypair,
  Networks,
  Operation,
  StrKey,
  TransactionBuilder,
  authorizeEntry,
  hash,
  nativeToScVal,
  rpc,
  scValToNative,
  xdr,
} from "@stellar/stellar-sdk";
import { poseidon2 } from "poseidon-lite";
import * as snarkjs from "snarkjs";

const webDir = fileURLToPath(new URL("../", import.meta.url));
const env = {
  ...Object.fromEntries(
    readFileSync(webDir + ".env.local", "utf8")
      .split("\n")
      .map((l) => l.match(/^([A-Z0-9_]+)=(.*)$/))
      .filter(Boolean)
      .map((m) => [m[1], m[2].replace(/^"|"$/g, "")]),
  ),
  ...process.env,
};
const need = (k) => env[k] || (console.error(`Missing ${k} in apps/web/.env.local`), process.exit(1));
const NET = env.NEXT_PUBLIC_STELLAR_NETWORK_PASSPHRASE || Networks.TESTNET;
const server = new rpc.Server(env.NEXT_PUBLIC_STELLAR_RPC_URL || "https://soroban-testnet.stellar.org");
const EXPERT = env.NEXT_PUBLIC_STELLAR_EXPERT_URL || "https://stellar.expert/explorer/testnet";
const admin = Keypair.fromSecret(need("RELEASE_SIGNER_SECRET"));
const registry = env.NEXT_PUBLIC_REGISTRY_V3_CONTRACT_ID || need("NEXT_PUBLIC_REGISTRY_CONTRACT_ID");
const wasmHash = need("STEWARD_ACCOUNT_WASM_HASH");
const log = (...a) => console.log(...a);
const link = (h) => `${EXPERT}/tx/${h}`;

// --- Soroban helpers -------------------------------------------------------------------------------------------
const sym = (s) => xdr.ScVal.scvSymbol(s);
const u32 = (n) => nativeToScVal(n, { type: "u32" });
const u256 = (v) => nativeToScVal(v, { type: "u256" });
const mapEntry = (k, v) => new xdr.ScMapEntry({ key: sym(k), val: v });

async function send(op, attempts = 4) {
  for (let i = 1; ; i++) {
    try {
      const tx = new TransactionBuilder(await server.getAccount(admin.publicKey()), { fee: BASE_FEE, networkPassphrase: NET })
        .setTimeout(60)
        .addOperation(op)
        .build();
      const prepared = await server.prepareTransaction(tx);
      prepared.sign(admin);
      const sent = await server.sendTransaction(prepared);
      if (sent.status === "ERROR") throw new Error("rejected (sequence race?)");
      const final = await server.pollTransaction(sent.hash, { attempts: 30 });
      if (final.status !== "SUCCESS") throw new Error(`tx ${final.status} ${sent.hash}`);
      return { hash: sent.hash, result: final.returnValue ? scValToNative(final.returnValue) : undefined };
    } catch (e) {
      // The release signer is shared with the app; retry a sequence race.
      if (i >= attempts || !/rejected/.test(String(e))) throw e;
      await new Promise((r) => setTimeout(r, 1500 * i));
    }
  }
}
const call = (contract, fn, ...args) => send(Operation.invokeContractFunction({ contract, function: fn, args }));

async function read(contract, fn, ...args) {
  const tx = new TransactionBuilder(await server.getAccount(admin.publicKey()), { fee: BASE_FEE, networkPassphrase: NET })
    .setTimeout(60)
    .addOperation(Operation.invokeContractFunction({ contract, function: fn, args }))
    .build();
  const sim = await server.simulateTransaction(tx);
  if (rpc.Api.isSimulationError(sim)) throw new Error(sim.error);
  return scValToNative(sim.result.retval);
}

async function tw(method, path, body) {
  const r = await fetch(need("TRUSTLESS_WORK_API_URL") + path, {
    method,
    headers: { "x-api-key": need("TRUSTLESS_WORK_API_KEY"), "content-type": "application/json" },
    body: body && JSON.stringify(body),
  });
  const j = await r.json();
  if (!r.ok) throw new Error(`${path} ${JSON.stringify(j)}`);
  return j;
}

// --- ZK (same as src/lib/zk.ts and src/lib/objection.ts) -------------------------------------------------------
const LEVELS = 10;
const H = (a, b) => poseidon2([a, b]);
const field = () => BigInt("0x" + randomBytes(31).toString("hex"));
const ZEROS = [0n];
for (let i = 0; i < LEVELS; i++) ZEROS.push(H(ZEROS[i], ZEROS[i]));
function merklePath(leaves, index) {
  let layer = leaves.slice();
  let idx = index;
  const pathElements = [];
  const pathIndices = [];
  for (let l = 0; l < LEVELS; l++) {
    pathElements.push(layer[idx ^ 1] ?? ZEROS[l]);
    pathIndices.push(idx & 1);
    const next = [];
    for (let i = 0; i < layer.length; i += 2) next.push(H(layer[i], layer[i + 1] ?? ZEROS[l]));
    layer = next;
    idx >>= 1;
  }
  return { root: layer[0], pathElements, pathIndices };
}
const fq = (s) => BigInt(s).toString(16).padStart(64, "0");
const bytes = (hex) => xdr.ScVal.scvBytes(Buffer.from(hex, "hex"));

// --- Steward approval (same as src/lib/server/steward-account.ts) ---------------------------------------------
const approveOp = (escrow, stage, account, auth = []) =>
  Operation.invokeContractFunction({ contract: escrow, function: "approve_milestone", args: [u32(stage), new Address(account).toScVal()], auth });
// Approvals get their own fee source, so the registry calls in between do not move its sequence number.
const feePayer = Keypair.random();
const approveTx = async (op) =>
  new TransactionBuilder(await server.getAccount(feePayer.publicKey()), { fee: BASE_FEE, networkPassphrase: NET }).setTimeout(300).addOperation(op).build();

async function signedApproval(escrow, stage, account, stewards) {
  const rec = await server.simulateTransaction(await approveTx(approveOp(escrow, stage, account)));
  if (rpc.Api.isSimulationError(rec)) throw new Error(rec.error);
  const validUntil = (await server.getLatestLedger()).sequence + 600;
  const entries = await Promise.all(
    rec.result.auth.map((e) =>
      authorizeEntry(
        e,
        async (_preimage, payload) => ({
          signatureScVal: xdr.ScVal.scvVec(
            stewards.map((k) =>
              xdr.ScVal.scvMap([
                mapEntry("public_key", xdr.ScVal.scvBytes(Buffer.from(k.rawPublicKey()))),
                mapEntry("signature", xdr.ScVal.scvBytes(Buffer.from(k.sign(Buffer.from(payload))))),
              ]),
            ),
          ),
        }),
        validUntil,
        NET,
      ),
    ),
  );
  // Enforcing simulation: runs __check_auth, so the registry reads land in the footprint.
  const tx = await approveTx(approveOp(escrow, stage, account, entries));
  const sim = await server.simulateTransaction(tx);
  if (rpc.Api.isSimulationError(sim)) return { refused: accountError(sim.events) ?? sim.error };
  return { prepared: rpc.assembleTransaction(tx, sim).build() };
}

const ERRORS = { 1: "NotEnoughSignatures", 2: "DuplicateSigner", 3: "UnknownSigner", 4: "ForbiddenCall", 5: "BadArgs", 6: "StageHeld", 7: "WindowNotOpen" };
function accountError(events = []) {
  for (const ev of events) {
    try {
      const d = scValToNative(ev.event.body.v0.data);
      if (Array.isArray(d) && String(d[0]).includes("failed account authentication") && d[2]?.type === "contract") return `#${d[2].code} ${ERRORS[d[2].code] ?? ""}`;
    } catch {
      // not decodable
    }
  }
  return null;
}

async function submit(prepared) {
  prepared.sign(feePayer);
  const sent = await server.sendTransaction(prepared);
  if (sent.status === "ERROR") throw new Error("approval rejected before it was applied");
  const final = await server.pollTransaction(sent.hash, { attempts: 30 });
  return { hash: sent.hash, status: final.status, error: final.status === "FAILED" ? accountError(final.diagnosticEventsXdr) : null };
}

// --- The demo ----------------------------------------------------------------------------------------------------
const program = `held${randomBytes(4).toString("hex")}`;
const stewards = [Keypair.random(), Keypair.random(), Keypair.random()];
log(`Program ${program}, registry ${registry}`);
await fetch(`https://friendbot.stellar.org?addr=${feePayer.publicKey()}`).then((r) => {
  if (!r.ok) throw new Error("friendbot could not fund the approval fee account");
});

const config = xdr.ScVal.scvMap([
  mapEntry("admin", new Address(admin.publicKey()).toScVal()),
  mapEntry("program", sym(program)),
  mapEntry("registry", new Address(registry).toScVal()),
  mapEntry("stewards", xdr.ScVal.scvVec(stewards.map((k) => xdr.ScVal.scvBytes(Buffer.from(StrKey.decodeEd25519PublicKey(k.publicKey())))))),
  mapEntry("threshold", u32(2)),
]);
const deployed = await send(
  Operation.createCustomContract({
    address: new Address(admin.publicKey()),
    wasmHash: Buffer.from(wasmHash, "hex"),
    salt: Buffer.from(hash(Buffer.from(`interelij-steward-account:${program}`))),
    constructorArgs: [config],
  }),
);
const account = String(deployed.result);
log(`1. Steward account ${account} (2 of 3): ${link(deployed.hash)}`);

const dep = await tw("POST", "/deployer/multi-release", {
  signer: admin.publicKey(),
  engagementId: `interelij-${program}`,
  title: "demo:held",
  description: "Objection hold enforced on chain",
  platformFee: 0,
  roles: { approver: account, serviceProvider: admin.publicKey(), platformAddress: admin.publicKey(), releaseSigner: admin.publicKey(), disputeResolver: admin.publicKey() },
  milestones: [
    { description: "Stage 1", amount: 1, receiver: need("PAYOUT_ACCOUNT_PUBLIC_KEY") },
    { description: "Stage 2", amount: 1, receiver: need("PAYOUT_ACCOUNT_PUBLIC_KEY") },
  ],
  trustline: { symbol: "USDC", address: need("NEXT_PUBLIC_USDC_ISSUER") },
});
const depTx = TransactionBuilder.fromXDR(dep.unsignedTransaction, NET);
depTx.sign(admin);
const escrow = (await tw("POST", "/helper/send-transaction", { signedXdr: depTx.toXDR() })).contractId;
const bound = await call(account, "bind_escrow", new Address(escrow).toScVal());
log(`   TW escrow ${escrow}, approver = the account; bound: ${link(bound.hash)}`);

const notes = [0, 1, 2].map(() => ({ secret: field(), nullifier: field() }));
const leaves = notes.map((n) => H(n.secret, n.nullifier));
for (const c of leaves) await call(registry, "register_commitment", sym(program), u256(c));
log(`2. Registered ${await read(registry, "donor_count", sym(program))} donor commitments`);

await call(registry, "set_objection_window", sym(program), u32(0), xdr.ScVal.scvBool(true));
const ok = await signedApproval(escrow, 0, account, [stewards[0], stewards[1]]);
if (!ok.prepared) throw new Error(`stage 1 approval refused: ${ok.refused}`);
const okRes = await submit(ok.prepared);
log(`   Stage 1 approved by 2 of 3 stewards: ${okRes.status} ${link(okRes.hash)}`);

await call(registry, "set_objection_window", sym(program), u32(1), xdr.ScVal.scvBool(true));
const pending = await signedApproval(escrow, 1, account, [stewards[1], stewards[2]]);
if (!pending.prepared) throw new Error(`stage 2 approval refused before the objection: ${pending.refused}`);
log("3. Stage 2 approval signed by 2 stewards and simulated while not held: accepted");

const { pathElements, pathIndices, root } = merklePath(leaves, 0);
const nullifierHash = H(notes[0].nullifier, 1n);
const { proof } = await snarkjs.groth16.fullProve(
  {
    root: root.toString(),
    nullifierHash: nullifierHash.toString(),
    stageId: "1",
    secret: notes[0].secret.toString(),
    nullifier: notes[0].nullifier.toString(),
    pathElements: pathElements.map(String),
    pathIndices: pathIndices.map(String),
  },
  webDir + "public/zk/objection.wasm",
  webDir + "public/zk/objection.zkey",
);
const proofVal = xdr.ScVal.scvMap([
  mapEntry("a", bytes(fq(proof.pi_a[0]) + fq(proof.pi_a[1]))),
  mapEntry("b", bytes(fq(proof.pi_b[0][1]) + fq(proof.pi_b[0][0]) + fq(proof.pi_b[1][1]) + fq(proof.pi_b[1][0]))),
  mapEntry("c", bytes(fq(proof.pi_c[0]) + fq(proof.pi_c[1]))),
]);
const objection = await call(registry, "submit_objection", sym(program), proofVal, u256(root), u256(nullifierHash), u32(1));
log(`   Anonymous objection (Groth16, 1 of 3 donors): ${link(objection.hash)}`);
log(`   Registry is_held(stage 2): ${await read(registry, "is_held", sym(program), u32(1))}`);

const held = await submit(pending.prepared);
log(`4. Submitting the signed stage 2 approval anyway: ${held.status} ${held.error ?? ""} ${link(held.hash)}`);
const escrowNow = await read(escrow, "get_escrow");
log(`   Milestones approved on chain: ${JSON.stringify(escrowNow.milestones.map((m) => m.flags.approved))}`);

const pass = okRes.status === "SUCCESS" && held.status === "FAILED" && /StageHeld/.test(held.error ?? "");
log(pass ? "PASS: the chain refused a held stage although 2 stewards signed." : "FAIL");
process.exit(pass ? 0 : 1);
