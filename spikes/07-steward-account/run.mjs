// Spike 07: Trustless Work escrow whose approver is a custom account contract (steward-account).
// Usage: node spikes/07-steward-account/run.mjs apps/web/.env.local   (after `stellar contract build` in this folder)
// Needs the `spike` key in the stellar CLI (funded testnet account) and the release signer from .env.local.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { Address, Keypair, Networks, Operation, TransactionBuilder, authorizeEntry, nativeToScVal, rpc, xdr } from "@stellar/stellar-sdk";

const dir = new URL(".", import.meta.url).pathname;
const env = Object.fromEntries(readFileSync(process.argv[2], "utf8").split("\n").map((l) => l.match(/^([A-Z0-9_]+)=(.*)$/)).filter(Boolean).map((m) => [m[1], m[2].replace(/^"|"$/g, "")]));
const NET = Networks.TESTNET;
const server = new rpc.Server(env.NEXT_PUBLIC_STELLAR_RPC_URL || "https://soroban-testnet.stellar.org");
const cli = (...a) => execFileSync("stellar", a, { encoding: "utf8" }).trim();
const tw = async (method, path, body) => { const r = await fetch(env.TRUSTLESS_WORK_API_URL + path, { method, headers: { "x-api-key": env.TRUSTLESS_WORK_API_KEY, "content-type": "application/json" }, body: body && JSON.stringify(body) }); const j = await r.json(); if (!r.ok) throw new Error(path + " " + JSON.stringify(j)); return j; };
const log = (...a) => console.log(...a);
const ERR = ["", "NotEnoughSignatures", "DuplicateSigner", "UnknownSigner", "ForbiddenCall", "BadArgs", "StageHeld", "WindowNotOpen"];
const refusal = (e) => { const c = String(e).match(/failed account authentication with error[\s\S]*?code[^0-9]+(\d+)/)?.[1]; return c ? `REFUSED #${c} ${ERR[c]}` : "REFUSED " + String(e).slice(0, 120); };

const funder = Keypair.fromSecret(cli("keys", "show", "spike"));
const rs = Keypair.fromSecret(env.RELEASE_SIGNER_SECRET); // fee source of the approve tx
const stewards = [Keypair.random(), Keypair.random(), Keypair.random()];
const program = "spike07";

// 1. Contracts
const deploy = (wasm, ...ctor) => cli("contract", "deploy", "--network", "testnet", "--source", "spike", "--wasm", `${dir}target/wasm32v1-none/release/${wasm}.wasm`, "--", ...ctor);
const registry = deploy("mock_registry");
log("mock registry:", registry);
const config = { stewards: stewards.map((k) => Buffer.from(k.rawPublicKey()).toString("hex")), threshold: 2, admin: funder.publicKey(), registry, program };
const account = deploy("steward_account", "--config", JSON.stringify(config));
log("steward account:", account);

// 2. TW escrow with the contract as approver
const dep = await tw("POST", "/deployer/multi-release", { signer: funder.publicKey(), engagementId: "spike07-" + Date.now(), title: "spike 07 steward account", description: "custom account approver", platformFee: 0,
  roles: { approver: account, serviceProvider: rs.publicKey(), platformAddress: rs.publicKey(), releaseSigner: rs.publicKey(), disputeResolver: rs.publicKey() },
  milestones: [{ description: "s1", amount: 1, receiver: env.PAYOUT_ACCOUNT_PUBLIC_KEY }, { description: "s2", amount: 1, receiver: env.PAYOUT_ACCOUNT_PUBLIC_KEY }],
  trustline: { symbol: "USDC", address: env.NEXT_PUBLIC_USDC_ISSUER } });
const dtx = TransactionBuilder.fromXDR(dep.unsignedTransaction, NET); dtx.sign(funder);
const escrow = (await tw("POST", "/helper/send-transaction", { signedXdr: dtx.toXDR() })).contractId;
log("escrow:", escrow);
cli("contract", "invoke", "--network", "testnet", "--source", "spike", "--id", account, "--", "bind_escrow", "--escrow", escrow);
const setStage = (stage, open, held) => cli("contract", "invoke", "--network", "testnet", "--source", "spike", "--id", registry, "--", "set", "--program", program, "--stage", String(stage), "--open", String(open), "--held", String(held));

// 3. Approve, built by hand (TW's API cannot: it uses the approver as tx source)
const approveOp = (index, auth) => Operation.invokeContractFunction({ contract: escrow, function: "approve_milestone", args: [nativeToScVal(index, { type: "u32" }), new Address(account).toScVal()], auth });
const txWith = async (op) => new TransactionBuilder(await server.getAccount(rs.publicKey()), { fee: "1000000", networkPassphrase: NET }).setTimeout(600).addOperation(op).build();

// Simulation returns ADDRESS_V2 credentials (CAP-71), whose payload is the WithAddress preimage; authorizeEntry
// builds it and lets us return the account's own signature value (Vec<StewardSig>).
let preimageType;
const signEntry = (entry, validUntil, kps) =>
  authorizeEntry(entry, async (preimage, payload) => {
    preimageType = `${entry.credentials.type} -> ${preimage.type}`;
    const sigs = kps.map((kp) => xdr.ScVal.scvMap([
      new xdr.ScMapEntry({ key: xdr.ScVal.scvSymbol("public_key"), val: xdr.ScVal.scvBytes(Buffer.from(kp.rawPublicKey())) }),
      new xdr.ScMapEntry({ key: xdr.ScVal.scvSymbol("signature"), val: xdr.ScVal.scvBytes(Buffer.from(kp.sign(Buffer.from(payload)))) }),
    ]));
    return { signatureScVal: xdr.ScVal.scvVec(sigs) };
  }, validUntil, NET);

/** Recording simulation for the auth entry, steward signatures, then an enforcing simulation (runs __check_auth). */
async function prepareApproval(index, signers) {
  const rec = await server.simulateTransaction(await txWith(approveOp(index, [])));
  if (rpc.Api.isSimulationError(rec)) throw new Error("record sim: " + rec.error);
  const entries = rec.result.auth;
  const validUntil = (await server.getLatestLedger()).sequence + 500;
  const signed = await Promise.all(entries.map((e) => signEntry(e, validUntil, signers)));
  const tx = await txWith(approveOp(index, signed));
  const sim = await server.simulateTransaction(tx);
  if (rpc.Api.isSimulationError(sim)) return { error: sim.error, entries: entries.length };
  const prepared = rpc.assembleTransaction(tx, sim).build();
  return { prepared, entries: entries.length, authKept: prepared.operations[0].auth.length === signed.length };
}

async function submit(tx) {
  tx.sign(rs);
  const sent = await server.sendTransaction(tx);
  if (sent.status === "ERROR") return { hash: sent.hash, status: "REJECTED", detail: JSON.stringify(sent.errorResult?.result().switch().name) };
  const final = await server.pollTransaction(sent.hash, { attempts: 30 });
  return { hash: sent.hash, status: final.status };
}

setStage(0, true, false);
const one = await prepareApproval(0, stewards.slice(0, 1));
log("stage 0, 1 signature:", one.error ? refusal(one.error) : "UNEXPECTED PASS");
const dup = await prepareApproval(0, [stewards[0], stewards[0]]);
log("stage 0, same steward twice:", dup.error ? refusal(dup.error) : "UNEXPECTED PASS");
const ok = await prepareApproval(0, stewards.slice(0, 2));
if (ok.error) throw new Error("2 signatures refused: " + ok.error);
log("stage 0, 2 signatures: auth entries", ok.entries, preimageType, "auth kept after assemble:", ok.authKept);
const okRes = await submit(ok.prepared);
log("approve stage 0:", okRes.status, `https://stellar.expert/explorer/testnet/tx/${okRes.hash}`);

// Held: simulate while not held (so the footprint covers the registry keys), then hold and submit anyway.
setStage(1, true, false);
const heldTx = await prepareApproval(1, stewards.slice(1, 3));
if (heldTx.error) throw new Error("stage 1 prep: " + heldTx.error);
setStage(1, true, true);
const heldSim = await server.simulateTransaction(heldTx.prepared);
log("stage 1 held, simulation:", rpc.Api.isSimulationError(heldSim) ? refusal(heldSim.error) : "UNEXPECTED PASS");
const heldRes = await submit(heldTx.prepared);
log("approve stage 1 while held, on chain:", heldRes.status, heldRes.detail ?? "", `https://stellar.expert/explorer/testnet/tx/${heldRes.hash}`);

const esc = await tw("GET", `/helper/get-escrow-by-contract-ids?contractIds[]=${escrow}`);
log("milestones:", JSON.stringify((esc[0] ?? esc).milestones?.map((m) => ({ d: m.description, approved: m.flags?.approved }))));
log(okRes.status === "SUCCESS" && heldRes.status === "FAILED" ? "PASS" : "FAIL");
