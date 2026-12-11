import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { Keypair, Networks, TransactionBuilder } from "@stellar/stellar-sdk";
const env = Object.fromEntries(readFileSync(process.argv[2], "utf8").split("\n").map((l) => l.match(/^([A-Z0-9_]+)=(.*)$/)).filter(Boolean).map((m) => [m[1], m[2].replace(/^"|"$/g, "")]));
const tw = async (method, path, body) => { const r = await fetch(env.TRUSTLESS_WORK_API_URL + path, { method, headers: { "x-api-key": env.TRUSTLESS_WORK_API_KEY, "content-type": "application/json" }, body: body && JSON.stringify(body) }); const j = await r.json(); if (!r.ok) throw new Error(path + " " + JSON.stringify(j)); return j; };
const funder = Keypair.fromSecret(execFileSync("stellar", ["keys", "show", "spike"], { encoding: "utf8" }).trim());
const rs = Keypair.fromSecret(env.RELEASE_SIGNER_SECRET);
const C = process.argv[3];
const dep = await tw("POST", "/deployer/multi-release", { signer: funder.publicKey(), engagementId: "probe-c-" + Date.now(), title: "probe C approver", description: "p", platformFee: 0,
  roles: { approver: C, serviceProvider: rs.publicKey(), platformAddress: rs.publicKey(), releaseSigner: rs.publicKey(), disputeResolver: rs.publicKey() },
  milestones: [{ description: "s1", amount: 1, receiver: env.PAYOUT_ACCOUNT_PUBLIC_KEY }], trustline: { symbol: "USDC", address: env.NEXT_PUBLIC_USDC_ISSUER } });
const tx = TransactionBuilder.fromXDR(dep.unsignedTransaction, Networks.TESTNET); tx.sign(funder);
const sent = await tw("POST", "/helper/send-transaction", { signedXdr: tx.toXDR() });
console.log("deployed with C approver:", sent.contractId);
const ap = await tw("POST", "/escrow/multi-release/approve-milestone", { contractId: sent.contractId, milestoneIndex: "0", approver: C }).catch((e) => ({ err: e.message }));
if (ap.err) { console.log("approve XDR error:", ap.err); process.exit(); }
const atx = TransactionBuilder.fromXDR(ap.unsignedTransaction, Networks.TESTNET);
console.log("approve tx source:", atx.source);
const op = atx.operations[0]; console.log("op:", op.type, "auth entries:", op.auth?.length);
for (const a of op.auth ?? []) console.log(" cred:", a.credentials().switch().name, a.credentials().switch().name === "sorobanCredentialsAddress" ? a.credentials().address().address().switch().name : "");
