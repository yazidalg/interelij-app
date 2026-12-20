import "server-only";
import { Keypair, TransactionBuilder, type Transaction } from "@stellar/stellar-sdk";
import { publicConfig } from "@/lib/config";
import type { PendingApproval, Program, StageState } from "@/lib/program";
import { getStageObjections, setObjectionWindow } from "./registry";
import { StageError, assertSteward, loadProgramStage } from "./stages";
import { getStore } from "./store";
import { TxRejectedError, submitSignedXdr } from "./stellar";
import { buildApproveXdr, getEscrow } from "./trustless-work";
import { serverEnv } from "./env";
import {
  AccountRefusedError,
  ApprovalStaleError,
  StewardAccountError,
  addAuthSignature,
  authPreimage,
  authSigners,
  buildApproveAuthEntry,
  prepareApproval,
  submitApproval,
} from "./steward-account";

// 2-of-3 approval queue. The approve-milestone tx's source is the stewards' multisig approver account, so
// it needs signatures from approvalsTarget stewards. The first steward signs and we store the XDR; the
// next adds a signature; at the target we submit. TW's XDR expires in ~100 s, so we keep its operation,
// auth and resource data but extend the time bound. It can still go stale (time bound passed, or the
// approver's sequence moved); then it is rebuilt and every steward signs again.
//
// Version 2 programs: the approver is the steward-account contract. The pending approval's `xdr` is the account's
// Soroban auth entry for approve_milestone; each steward signs its preimage (Freighter signAuthEntry) and the signatures
// collect inside the entry. At the target the release signer submits the tx as fee source, and the account checks the
// signatures and the registry's hold on chain. assertNotHeld stays as an early, friendlier message.

export const APPROVAL_TTL_SECONDS = 24 * 60 * 60;

const parse = (x: string) => TransactionBuilder.fromXdr(x, publicConfig.networkPassphrase) as Transaction;
const hashHex = (tx: Transaction) => Buffer.from(tx.hash()).toString("hex");

/** Same tx (source, sequence, operation, Soroban data, total fee) with a later max time. */
export function extendTimeBound(unsignedXdr: string, ttlSeconds: number, now = Date.now()) {
  const tx = parse(unsignedXdr);
  const env = tx.toEnvelope();
  const ext = "v1" in env ? env.v1.tx.ext : undefined;
  const sorobanData = ext && "sorobanData" in ext ? ext.sorobanData : undefined;
  // cloneFrom adds the resource fee back on top, so pass only the inclusion part.
  const inclusionFee = sorobanData ? String(Number(tx.fee) - Number(sorobanData.resourceFee)) : tx.fee;
  const maxTime = Math.floor(now / 1000) + ttlSeconds;
  const out = TransactionBuilder.cloneFrom(tx, { fee: inclusionFee, timebounds: { minTime: 0, maxTime }, sorobanData }).build();
  return { xdr: out.toXdr(), expiresAt: new Date(maxTime * 1000).toISOString() };
}

/** Stewards with a valid signature on `tx` (each counted once). */
export function stewardSigners(tx: Transaction, stewards: string[]): string[] {
  const hash = tx.hash();
  const signed = new Set<string>();
  for (const sig of tx.signatures) {
    const hint = Buffer.from(sig.hint.toXdrObject());
    const bytes = Buffer.from(sig.signature.toXdrObject());
    for (const s of stewards) {
      const kp = Keypair.fromPublicKey(s);
      if (Buffer.from(kp.signatureHint()).equals(hint) && kp.verify(Buffer.from(hash), bytes)) signed.add(s);
    }
  }
  return stewards.filter((s) => signed.has(s));
}

async function assertNotHeld(program: Program, stage: number) {
  const o = await getStageObjections(program.id, stage);
  if (o.held) {
    throw new StageError(
      `On hold: ${o.objections} of ${o.donors} donors objected (a third or more), so this stage cannot be approved.`,
      423,
    );
  }
}

/** TW only releases a milestone the escrow can cover, so do not collect signatures before it can. */
async function assertFunded(program: Program, stage: number) {
  const { balance } = await getEscrow(program.escrowContractId);
  const need = program.stages[stage].amountUsdc;
  if (balance < need) {
    throw new StageError(`The escrow holds ${balance} USDC but this stage needs ${need}. Wait for more donations.`, 409);
  }
}

async function requireRequested(programId: string, stage: number, steward: string) {
  const { program, state } = await loadProgramStage(programId, stage);
  assertSteward(program, steward);
  if (!state || state.status !== "requested") throw new StageError("Only a requested stage can be approved");
  return { program, state };
}

const releaseSigner = () => Keypair.fromSecret(serverEnv("RELEASE_SIGNER_SECRET"));

/** What a version 2 approval needs to be signed: the preimage wallets sign. Not stored; derived from the entry. */
const withPreimage = (program: Program, state: StageState): StageState =>
  program.version === 2 && state.approval ? { ...state, approval: { ...state.approval, preimage: authPreimage(state.approval.xdr).preimage } } : state;

async function freshApproval(program: Program, state: StageState): Promise<StageState> {
  if (program.version === 2) {
    const { entryXdr, expiresAt } = await buildApproveAuthEntry({
      escrow: program.escrowContractId,
      stage: state.stage,
      account: program.approverAccount,
      feeSource: releaseSigner().publicKey(),
      ttlSeconds: APPROVAL_TTL_SECONDS,
    });
    const next = { ...state, approval: { xdr: entryXdr, signers: [], createdAt: new Date().toISOString(), expiresAt } };
    await getStore().saveStage(next);
    return next;
  }
  const unsigned = await buildApproveXdr(program.escrowContractId, state.stage, program.approverAccount);
  const { xdr, expiresAt } = extendTimeBound(unsigned, APPROVAL_TTL_SECONDS);
  const approval: PendingApproval = { xdr, signers: [], createdAt: new Date().toISOString(), expiresAt };
  const next = { ...state, approval };
  await getStore().saveStage(next);
  return next;
}

const isExpired = (a: PendingApproval, now = Date.now()) => new Date(a.expiresAt).getTime() <= now + 30_000;

/** Returns the pending approval to sign, creating it if missing or expired (signatures then reset). */
export async function getOrStartApproval(programId: string, stage: number, steward: string, opts: { rebuild?: boolean } = {}) {
  const { program, state } = await requireRequested(programId, stage, steward);
  await assertNotHeld(program, stage);
  await assertFunded(program, stage);
  if (state.approval && !opts.rebuild && !isExpired(state.approval)) return withPreimage(program, state);
  return withPreimage(program, await freshApproval(program, state));
}

/** Why the steward account refused, for stewards. */
function refusal(e: AccountRefusedError, txHash?: string): StageError {
  const onChain = txHash ? ` (refused on Stellar: ${txHash})` : "";
  switch (e.code) {
    case StewardAccountError.StageHeld:
      return new StageError(`On hold: a third or more of donors objected, and the stewards' account on Stellar refuses this approval${onChain}.`, 423);
    case StewardAccountError.WindowNotOpen:
      return new StageError(`Stellar refuses this approval: the stage was not requested on chain${onChain}.`, 409);
    default:
      return new StageError(`The stewards' account on Stellar refused this approval${e.code ? ` (code ${e.code})` : ""}${onChain}.`, 409);
  }
}

async function addAccountSignature(program: Program, state: StageState, pending: PendingApproval, steward: string, signature: string) {
  const store = getStore();
  let xdr: string;
  try {
    xdr = addAuthSignature(pending.xdr, steward, signature);
  } catch {
    throw new StageError("The signature is not from your steward account for this approval. Reload and sign again.", 403);
  }
  const signers = authSigners(xdr, program.stewards);
  let next: StageState = { ...state, approval: { ...pending, xdr, signers } };
  await store.saveStage(next);
  if (signers.length < program.approvalsTarget) return { stage: withPreimage(program, next), submitted: false };

  await assertNotHeld(program, state.stage);
  const target = { entryXdr: xdr, escrow: program.escrowContractId, stage: state.stage, account: program.approverAccount };
  let approveTxHash: string;
  try {
    const prepared = await prepareApproval({ ...target, feeSource: releaseSigner().publicKey() });
    approveTxHash = await submitApproval(prepared, releaseSigner());
  } catch (e) {
    if (e instanceof AccountRefusedError) throw refusal(e, (e as AccountRefusedError & { txHash?: string }).txHash);
    if (e instanceof ApprovalStaleError) {
      await store.saveStage({ ...next, approval: null });
      throw new StageError("This approval went stale on Stellar. It will be rebuilt; every steward needs to sign again.", 410);
    }
    throw e;
  }
  next = { ...next, status: "approved", approval: null, approveTxHash, approvedAt: new Date().toISOString() };
  await store.saveStage(next);
  await setObjectionWindow(program.id, state.stage, false).catch((e) => console.error("closing objection window failed", e));
  return { stage: next, submitted: true };
}

/**
 * Adds a steward's signature (from Freighter) to the pending approval. At approvalsTarget valid steward
 * signatures it re-checks the hold and submits. Returns the updated stage and whether it was submitted.
 */
export async function addApprovalSignature(programId: string, stage: number, steward: string, signedXdr: string) {
  const { program, state } = await requireRequested(programId, stage, steward);
  const pending = state.approval;
  if (!pending) throw new StageError("There is no approval to sign. Start one first.");
  const store = getStore();
  if (isExpired(pending)) {
    await store.saveStage({ ...state, approval: null });
    throw new StageError("This approval expired. It will be rebuilt; every steward needs to sign again.", 410);
  }
  if (program.version === 2) return addAccountSignature(program, state, pending, steward, signedXdr);

  const stored = parse(pending.xdr);
  let incoming: Transaction;
  try {
    incoming = parse(signedXdr);
  } catch {
    throw new StageError("Could not read the signed transaction", 400);
  }
  if (hashHex(incoming) !== hashHex(stored)) {
    throw new StageError("You signed a different version of this approval. Reload and sign again.", 409);
  }
  if (!stewardSigners(incoming, [steward]).length) {
    throw new StageError("The signature is not from your steward account", 403);
  }
  for (const sig of incoming.signatures) {
    const have = stored.signatures.some((s) => Buffer.from(s.signature.toXdrObject()).equals(Buffer.from(sig.signature.toXdrObject())));
    if (!have) stored.addDecoratedSignature(sig);
  }
  const signers = stewardSigners(stored, program.stewards);
  let next: StageState = { ...state, approval: { ...pending, xdr: stored.toXdr(), signers } };
  await store.saveStage(next);
  if (signers.length < program.approvalsTarget) return { stage: next, submitted: false };

  await assertNotHeld(program, stage);
  let approveTxHash: string;
  try {
    // Straight to Stellar RPC: TW's send endpoint rejects XDRs whose time bound we extended.
    approveTxHash = await submitSignedXdr(stored.toXdr());
  } catch (e) {
    if (e instanceof TxRejectedError && /txBadSeq|txTooLate|txBadAuth/.test(e.code)) {
      await store.saveStage({ ...next, approval: null });
      throw new StageError("This approval went stale on Stellar. It will be rebuilt; every steward needs to sign again.", 410);
    }
    throw e;
  }
  next = { ...next, status: "approved", approval: null, approveTxHash, approvedAt: new Date().toISOString() };
  await store.saveStage(next);
  // Objections end once the stage is approved. Best effort: the approval already stands on chain.
  await setObjectionWindow(program.id, stage, false).catch((e) => console.error("closing objection window failed", e));
  return { stage: next, submitted: true };
}
