import "server-only";
import {
  Address,
  BASE_FEE,
  Keypair,
  Operation,
  StrKey,
  TransactionBuilder,
  buildAuthorizationEntryPreimage,
  hash,
  nativeToScVal,
  rpc,
  scValToNative,
  xdr,
} from "@stellar/stellar-sdk";
import { publicConfig } from "@/lib/config";

// Version 2 programs: the escrow's approver is the steward-account contract (contracts/contracts/steward-account).
// Stewards do not sign a transaction; they sign the Soroban authorization entry of TW's
// approve_milestone(stage, account). The account's __check_auth needs approvalsTarget distinct steward signatures and
// refuses a stage the registry reports as held or never requested, so Stellar itself enforces the objection hold.
// The release signer is only the fee source of the approve tx; it cannot authorize anything for the account.

const server = () => new rpc.Server(publicConfig.rpcUrl);
const passphrase = () => publicConfig.networkPassphrase;
/** Testnet closes a ledger about every 5 s. */
const LEDGER_SECONDS = 5;

/** The account contract's Error enum (contracts/contracts/steward-account/src/lib.rs). */
export const StewardAccountError = {
  NotEnoughSignatures: 1,
  DuplicateSigner: 2,
  UnknownSigner: 3,
  ForbiddenCall: 4,
  BadArgs: 5,
  StageHeld: 6,
  WindowNotOpen: 7,
  EscrowAlreadyBound: 8,
  BadConfig: 9,
} as const;

/** The account refused an authorization; `code` is a StewardAccountError value (null if the reason is unknown). */
export class AccountRefusedError extends Error {
  constructor(readonly code: number | null) {
    super(code === null ? "The steward account refused the approval" : `The steward account refused the approval (#${code})`);
  }
}

/** Stellar rejected the approve tx before applying it (stale sequence, expired auth); rebuilding fixes it. */
export class ApprovalStaleError extends Error {}

const sym = (s: string) => xdr.ScVal.scvSymbol(s);
const entry = (key: string, val: xdr.ScVal) => new xdr.ScMapEntry({ key: sym(key), val });
const rawKey = (g: string) => Buffer.from(StrKey.decodeEd25519PublicKey(g));

/** The constructor's `Config` struct; a contracttype struct is a map with its fields' names in order. */
export function configScVal(c: { stewards: string[]; threshold: number; admin: string; registry: string; program: string }) {
  return xdr.ScVal.scvMap([
    entry("admin", new Address(c.admin).toScVal()),
    entry("program", sym(c.program)),
    entry("registry", new Address(c.registry).toScVal()),
    entry("stewards", xdr.ScVal.scvVec(c.stewards.map((s) => xdr.ScVal.scvBytes(rawKey(s))))),
    entry("threshold", nativeToScVal(c.threshold, { type: "u32" })),
  ]);
}

/** Simulates, signs with `signer` and submits one Soroban operation; returns the hash and native return value. */
async function sendOperation(signer: Keypair, op: xdr.Operation) {
  const s = server();
  const account = await s.getAccount(signer.publicKey());
  const tx = new TransactionBuilder(account, { fee: BASE_FEE, networkPassphrase: passphrase() }).setTimeout(60).addOperation(op).build();
  const prepared = await s.prepareTransaction(tx);
  prepared.sign(signer);
  const sent = await s.sendTransaction(prepared);
  if (sent.status === "ERROR") throw new Error("Stellar rejected the transaction");
  const final = await s.pollTransaction(sent.hash, { attempts: 30 });
  if (final.status !== rpc.Api.GetTransactionStatus.SUCCESS) throw new Error(`Transaction ${final.status}`);
  return { hash: sent.hash, result: final.returnValue ? scValToNative(final.returnValue) : undefined };
}

/** Deploys a steward account for `program` from the uploaded wasm (STEWARD_ACCOUNT_WASM_HASH). */
export async function deployStewardAccount(opts: {
  wasmHash: string;
  stewards: string[];
  threshold: number;
  registry: string;
  program: string;
  admin: Keypair;
}) {
  const op = Operation.createCustomContract({
    address: new Address(opts.admin.publicKey()),
    wasmHash: Buffer.from(opts.wasmHash, "hex"),
    salt: Buffer.from(hash(Buffer.from(`interelij-steward-account:${opts.program}`))),
    constructorArgs: [
      configScVal({
        stewards: opts.stewards,
        threshold: opts.threshold,
        admin: opts.admin.publicKey(),
        registry: opts.registry,
        program: opts.program,
      }),
    ],
  });
  const { hash: txHash, result } = await sendOperation(opts.admin, op);
  return { contractId: String(result), txHash };
}

/** Binds the escrow to the account (once; the escrow names the account as approver, so it is deployed after it). */
export async function bindEscrow(admin: Keypair, account: string, escrow: string) {
  const op = Operation.invokeContractFunction({ contract: account, function: "bind_escrow", args: [new Address(escrow).toScVal()] });
  return (await sendOperation(admin, op)).hash;
}

const approveOp = (escrow: string, stage: number, account: string, auth: xdr.SorobanAuthorizationEntry[] = []) =>
  Operation.invokeContractFunction({
    contract: escrow,
    function: "approve_milestone",
    args: [nativeToScVal(stage, { type: "u32" }), new Address(account).toScVal()],
    auth,
  });

const approveTx = async (feeSource: string, op: xdr.Operation) =>
  new TransactionBuilder(await server().getAccount(feeSource), { fee: BASE_FEE, networkPassphrase: passphrase() })
    .setTimeout(120)
    .addOperation(op)
    .build();

/** The address credentials of an entry, for each credential type (legacy, CAP-71 V2, with delegates). */
function getAddressCredentials(c: xdr.SorobanCredentials): xdr.SorobanAddressCredentials | null {
  switch (c.type) {
    case "sorobanCredentialsAddress":
      return c.address;
    case "sorobanCredentialsAddressV2":
      return c.addressV2;
    case "sorobanCredentialsAddressWithDelegates":
      return c.addressWithDelegates.addressCredentials;
    default:
      return null;
  }
}

/** A copy of the entry with its address credentials changed (XDR values are immutable). */
function withCredentials(e: xdr.SorobanAuthorizationEntry, patch: Partial<{ signatureExpirationLedger: number; signature: xdr.ScVal }>) {
  const c = credentialsOf(e);
  const next = new xdr.SorobanAddressCredentials({
    address: c.address,
    nonce: c.nonce,
    signatureExpirationLedger: patch.signatureExpirationLedger ?? c.signatureExpirationLedger,
    signature: patch.signature ?? c.signature,
  });
  let credentials: xdr.SorobanCredentials;
  if (e.credentials.type === "sorobanCredentialsAddress") credentials = xdr.SorobanCredentials.sorobanCredentialsAddress(next);
  else if (e.credentials.type === "sorobanCredentialsAddressV2") credentials = xdr.SorobanCredentials.sorobanCredentialsAddressV2(next);
  else throw new Error(`Unsupported credentials ${e.credentials.type}`);
  return new xdr.SorobanAuthorizationEntry({ credentials, rootInvocation: e.rootInvocation });
}

const parseEntry = (entryXdr: string) => xdr.SorobanAuthorizationEntry.fromXdr(entryXdr, "base64");
const credentialsOf = (e: xdr.SorobanAuthorizationEntry) => {
  const c = getAddressCredentials(e.credentials);
  if (!c) throw new Error("The approval has no account credentials");
  return c;
};

/**
 * The account's unsigned authorization entry for approve_milestone(stage), valid for about `ttlSeconds`.
 * Simulation records it (recording mode does not run __check_auth, so the hold is not checked yet).
 */
export async function buildApproveAuthEntry(opts: { escrow: string; stage: number; account: string; feeSource: string; ttlSeconds: number }) {
  const s = server();
  const sim = await s.simulateTransaction(await approveTx(opts.feeSource, approveOp(opts.escrow, opts.stage, opts.account)));
  if (rpc.Api.isSimulationError(sim)) throw new Error(`Could not build the approval: ${sim.error}`);
  const accountEntry = (sim.result?.auth ?? []).find((e) => {
    const c = getAddressCredentials(e.credentials);
    return c && Address.fromScAddress(c.address).toString() === opts.account;
  });
  if (!accountEntry) throw new Error("The escrow did not ask the steward account to authorize this approval");
  const latest = (await s.getLatestLedger()).sequence;
  const validUntil = latest + Math.floor(opts.ttlSeconds / LEDGER_SECONDS);
  return {
    entryXdr: withCredentials(accountEntry, { signatureExpirationLedger: validUntil }).toXdr("base64"),
    expiresAt: new Date(Date.now() + opts.ttlSeconds * 1000).toISOString(),
  };
}

/** What a wallet signs (Freighter/Varial `signAuthEntry` takes this preimage, hashes it and signs the hash). */
export function authPreimage(entryXdr: string) {
  const e = parseEntry(entryXdr);
  const preimage = buildAuthorizationEntryPreimage(e, credentialsOf(e).signatureExpirationLedger, passphrase());
  const bytes = Buffer.from(preimage.toXdr());
  return { preimage: bytes.toString("base64"), payload: Buffer.from(hash(bytes)) };
}

/** Stable id of an approval attempt (signatures do not change it). */
export const authEntryId = (entryXdr: string) => authPreimage(entryXdr).payload.toString("hex");

type StewardSig = { publicKey: Buffer; signature: Buffer };

function readSignatures(e: xdr.SorobanAuthorizationEntry): StewardSig[] {
  const sig = credentialsOf(e).signature;
  if (sig.type !== "scvVec" || !sig.value) return [];
  return sig.value.map((item: xdr.ScVal) => {
    const m = scValToNative(item) as { public_key: Uint8Array; signature: Uint8Array };
    return { publicKey: Buffer.from(m.public_key), signature: Buffer.from(m.signature) };
  });
}

const sigScVal = (s: StewardSig) =>
  xdr.ScVal.scvMap([entry("public_key", xdr.ScVal.scvBytes(s.publicKey)), entry("signature", xdr.ScVal.scvBytes(s.signature))]);

/** Stewards whose signature on the entry verifies (each counted once, in `stewards` order). */
export function authSigners(entryXdr: string, stewards: string[]): string[] {
  const e = parseEntry(entryXdr);
  const { payload } = authPreimage(entryXdr);
  const ok = new Set(
    readSignatures(e)
      .filter((s) => {
        try {
          return Keypair.fromPublicKey(StrKey.encodeEd25519PublicKey(s.publicKey)).verify(payload, s.signature);
        } catch {
          return false;
        }
      })
      .map((s) => StrKey.encodeEd25519PublicKey(s.publicKey)),
  );
  return stewards.filter((s) => ok.has(s));
}

/** Adds `steward`'s signature (base64, 64 bytes) to the entry after checking it. Throws if it does not verify. */
export function addAuthSignature(entryXdr: string, steward: string, signatureB64: string): string {
  const signature = Buffer.from(signatureB64, "base64");
  const { payload } = authPreimage(entryXdr);
  if (signature.length !== 64 || !Keypair.fromPublicKey(steward).verify(payload, signature)) {
    throw new Error("The signature does not match this approval and steward");
  }
  const e = parseEntry(entryXdr);
  const sigs = readSignatures(e).filter((s) => !s.publicKey.equals(rawKey(steward)));
  sigs.push({ publicKey: rawKey(steward), signature });
  return withCredentials(e, { signature: xdr.ScVal.scvVec(sigs.map(sigScVal)) }).toXdr("base64");
}

/** The account's own error code from a failed auth, read from diagnostic events ("failed account authentication"). */
export function accountErrorCode(events: xdr.DiagnosticEvent[] | undefined): number | null {
  for (const ev of events ?? []) {
    try {
      const data = scValToNative(ev.event.body.v0.data);
      if (Array.isArray(data) && typeof data[0] === "string" && data[0].includes("failed account authentication")) {
        const err = data[2] as { type?: string; code?: number } | undefined;
        if (err?.type === "contract" && typeof err.code === "number") return err.code;
      }
    } catch {
      // not a decodable event
    }
  }
  return null;
}

/** Simulates the approve tx with the signed entry (enforcing mode: runs __check_auth and records its registry reads). */
export async function prepareApproval(opts: { entryXdr: string; escrow: string; stage: number; account: string; feeSource: string }) {
  const tx = await approveTx(opts.feeSource, approveOp(opts.escrow, opts.stage, opts.account, [parseEntry(opts.entryXdr)]));
  const sim = await server().simulateTransaction(tx);
  if (rpc.Api.isSimulationError(sim)) {
    const code = accountErrorCode(sim.events);
    if (code !== null) throw new AccountRefusedError(code);
    throw new ApprovalStaleError(sim.error);
  }
  return rpc.assembleTransaction(tx, sim).build();
}

/** Signs the prepared approve tx as fee source and submits it. Returns the tx hash; throws AccountRefusedError on chain. */
export async function submitApproval(prepared: ReturnType<TransactionBuilder["build"]>, feeSigner: Keypair) {
  const s = server();
  prepared.sign(feeSigner);
  const sent = await s.sendTransaction(prepared);
  if (sent.status === "ERROR") throw new ApprovalStaleError("Stellar rejected the approval");
  const final = await s.pollTransaction(sent.hash, { attempts: 30 });
  if (final.status === rpc.Api.GetTransactionStatus.SUCCESS) return sent.hash;
  const failed = final.status === rpc.Api.GetTransactionStatus.FAILED ? final : null;
  throw Object.assign(new AccountRefusedError(accountErrorCode(failed?.diagnosticEventsXdr)), { txHash: sent.hash });
}
