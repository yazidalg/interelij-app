import { Address, Keypair, StrKey, hash, nativeToScVal, xdr } from "@stellar/stellar-sdk";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { PendingApproval, Program, StageState } from "@/lib/program";

// Version 2 approvals: stewards sign the steward account's auth entry; the account enforces the hold on chain.

const getEscrow = vi.fn();
const getStageObjections = vi.fn();
const setObjectionWindow = vi.fn();
const buildApproveAuthEntry = vi.fn();
const prepareApproval = vi.fn();
const submitApproval = vi.fn();

const stewards = [Keypair.random(), Keypair.random(), Keypair.random()];
const account = StrKey.encodeContract(Buffer.alloc(32, 7));
const escrow = StrKey.encodeContract(Buffer.alloc(32, 9));
const program = {
  id: "prog2",
  version: 2,
  registryContractId: StrKey.encodeContract(Buffer.alloc(32, 3)),
  escrowContractId: escrow,
  approverAccount: account,
  stewards: stewards.map((k) => k.publicKey()),
  approvalsTarget: 2,
  stages: [{ title: "Roof", amountFiat: 81_500, amountUsdc: 5 }],
} as unknown as Program;
let state: StageState | null;

vi.mock("@/lib/server/trustless-work", () => ({ buildApproveXdr: vi.fn(), getEscrow }));
vi.mock("@/lib/server/registry", () => ({ getStageObjections, setObjectionWindow }));
vi.mock("@/lib/server/files", () => ({}));
vi.mock("@/lib/server/steward-account", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/server/steward-account")>()),
  buildApproveAuthEntry,
  prepareApproval,
  submitApproval,
}));
vi.mock("@/lib/server/store", () => ({
  getStore: () => ({
    getProgram: async (id: string) => (id === program.id ? program : null),
    getStage: async () => state,
    saveStage: async (s: StageState) => {
      state = s;
    },
  }),
}));

process.env.RELEASE_SIGNER_SECRET ??= Keypair.random().secret();
const { POST: start } = await import("./route");
const { POST: sign } = await import("./sign/route");
const { sessionCookie } = await import("../../../../../../../../test/session");
const sa = await import("@/lib/server/steward-account");

/** What simulation returns: the account's ADDRESS_V2 entry for approve_milestone(0, account), unsigned. */
function unsignedEntry(validUntil = 1_000_000) {
  return new xdr.SorobanAuthorizationEntry({
    credentials: xdr.SorobanCredentials.sorobanCredentialsAddressV2(
      new xdr.SorobanAddressCredentials({
        address: new Address(account).toScAddress(),
        nonce: BigInt(42),
        signatureExpirationLedger: validUntil,
        signature: xdr.ScVal.scvVoid(),
      }),
    ),
    rootInvocation: new xdr.SorobanAuthorizedInvocation({
      function: xdr.SorobanAuthorizedFunction.sorobanAuthorizedFunctionTypeContractFn(
        new xdr.InvokeContractArgs({
          contractAddress: new Address(escrow).toScAddress(),
          functionName: "approve_milestone",
          args: [nativeToScVal(0, { type: "u32" }), new Address(account).toScVal()],
        }),
      ),
      subInvocations: [],
    }),
  }).toXdr("base64");
}

/** What Freighter's signAuthEntry does: SHA-256 of the preimage, signed with the account key, base64. */
const walletSign = (preimage: string, k: Keypair) => Buffer.from(k.sign(hash(Buffer.from(preimage, "base64")))).toString("base64");

const params = { params: Promise.resolve({ id: "prog2", stage: "0" }) };
const req = (body: unknown, as: Keypair) =>
  new Request("http://test", { method: "POST", body: JSON.stringify(body), headers: { cookie: sessionCookie(as.publicKey()) } });
async function getApproval(steward: Keypair) {
  const res = await start(req({}, steward), params);
  return { res, json: (await res.json()) as { approval: PendingApproval; error?: string } };
}
const submitSig = (steward: Keypair, signature: string) => sign(req({ signature }, steward), params);

beforeEach(() => {
  vi.clearAllMocks();
  state = { programId: "prog2", stage: 0, status: "requested", approval: null } as StageState;
  getEscrow.mockResolvedValue({ contractId: escrow, balance: 5, milestones: [] });
  getStageObjections.mockResolvedValue({ objections: 0, donors: 3, held: false, windowOpen: true });
  setObjectionWindow.mockResolvedValue("b".repeat(64));
  buildApproveAuthEntry.mockResolvedValue({ entryXdr: unsignedEntry(), expiresAt: new Date(Date.now() + 3_600_000).toISOString() });
  prepareApproval.mockResolvedValue({ prepared: true });
  submitApproval.mockResolvedValue("c".repeat(64));
});

describe("auth entry signatures", () => {
  it("the preimage binds the account address (CAP-71 ADDRESS_V2) and is stable while signatures are added", () => {
    const entry = unsignedEntry();
    const { preimage } = sa.authPreimage(entry);
    expect(xdr.HashIdPreimage.fromXdr(preimage, "base64").type).toBe("envelopeTypeSorobanAuthorizationWithAddress");
    const signed = sa.addAuthSignature(entry, stewards[0].publicKey(), walletSign(preimage, stewards[0]));
    expect(sa.authEntryId(signed)).toBe(sa.authEntryId(entry));
  });

  it("collects distinct stewards; signing twice replaces, not duplicates", () => {
    const entry = unsignedEntry();
    const { preimage } = sa.authPreimage(entry);
    let e = sa.addAuthSignature(entry, stewards[2].publicKey(), walletSign(preimage, stewards[2]));
    e = sa.addAuthSignature(e, stewards[2].publicKey(), walletSign(preimage, stewards[2]));
    e = sa.addAuthSignature(e, stewards[0].publicKey(), walletSign(preimage, stewards[0]));
    expect(sa.authSigners(e, program.stewards)).toEqual([stewards[0].publicKey(), stewards[2].publicKey()]);
  });

  it("refuses a signature over another payload or by another key", () => {
    const entry = unsignedEntry();
    const other = sa.authPreimage(unsignedEntry(5)).preimage;
    expect(() => sa.addAuthSignature(entry, stewards[0].publicKey(), walletSign(other, stewards[0]))).toThrow();
    const { preimage } = sa.authPreimage(entry);
    expect(() => sa.addAuthSignature(entry, stewards[0].publicKey(), walletSign(preimage, stewards[1]))).toThrow();
  });

  it("the constructor config is a map with sorted field names", () => {
    const v = sa.configScVal({ stewards: program.stewards, threshold: 2, admin: stewards[0].publicKey(), registry: escrow, program: "p" });
    expect((v.value as xdr.ScMapEntry[]).map((e) => String(e.key.value))).toEqual(["admin", "program", "registry", "stewards", "threshold"]);
  });
});

describe("version 2 approval flow", () => {
  it("hands stewards the preimage to sign, not a transaction", async () => {
    const { json } = await getApproval(stewards[0]);
    expect(json.approval.preimage).toBe(sa.authPreimage(unsignedEntry()).preimage);
    expect(buildApproveAuthEntry).toHaveBeenCalledWith(expect.objectContaining({ escrow, stage: 0, account }));
  });

  it("one signature waits; the second submits with both signatures in the entry", async () => {
    const { json } = await getApproval(stewards[0]);
    const pre = json.approval.preimage!;
    const first = await (await submitSig(stewards[0], walletSign(pre, stewards[0]))).json();
    expect(first.submitted).toBe(false);
    expect(state?.approval?.signers).toEqual([stewards[0].publicKey()]);
    expect(prepareApproval).not.toHaveBeenCalled();

    const res = await submitSig(stewards[1], walletSign(pre, stewards[1]));
    expect(prepareApproval).toHaveBeenCalledOnce();
    const sent = prepareApproval.mock.calls[0][0].entryXdr as string;
    expect(sa.authSigners(sent, program.stewards)).toEqual([stewards[0].publicKey(), stewards[1].publicKey()]);
    expect(state?.status).toBe("approved");
    expect(state?.approveTxHash).toBe("c".repeat(64));
    expect(setObjectionWindow).toHaveBeenCalledWith(program, 0, false);
    expect(res.status).not.toBe(500);
  });

  it("refuses a signature that is not the caller's", async () => {
    const { json } = await getApproval(stewards[0]);
    const res = await submitSig(stewards[0], walletSign(json.approval.preimage!, stewards[1]));
    expect(res.status).toBe(403);
  });

  it("when the chain refuses a held stage, says so with the failed tx", async () => {
    const { json } = await getApproval(stewards[0]);
    const pre = json.approval.preimage!;
    await submitSig(stewards[0], walletSign(pre, stewards[0]));
    submitApproval.mockRejectedValueOnce(Object.assign(new sa.AccountRefusedError(sa.StewardAccountError.StageHeld), { txHash: "d".repeat(64) }));
    const res = await submitSig(stewards[2], walletSign(pre, stewards[2]));
    expect(res.status).toBe(423);
    expect((await res.json()).error).toContain("d".repeat(64));
    expect(state?.status).toBe("requested");
  });

  it("a stale approval is dropped and rebuilt (410)", async () => {
    const { json } = await getApproval(stewards[0]);
    const pre = json.approval.preimage!;
    await submitSig(stewards[0], walletSign(pre, stewards[0]));
    prepareApproval.mockRejectedValueOnce(new sa.ApprovalStaleError("nonce used"));
    const res = await submitSig(stewards[1], walletSign(pre, stewards[1]));
    expect(res.status).toBe(410);
    expect(state?.approval).toBeNull();
  });

  it("the backend's early hold check still answers first", async () => {
    getStageObjections.mockResolvedValue({ objections: 1, donors: 3, held: true, windowOpen: true });
    const { res } = await getApproval(stewards[0]);
    expect(res.status).toBe(423);
    expect(buildApproveAuthEntry).not.toHaveBeenCalled();
  });
});
