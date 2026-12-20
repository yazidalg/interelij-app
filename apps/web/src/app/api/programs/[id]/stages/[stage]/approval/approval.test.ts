import { Keypair, Networks, TransactionBuilder, type Transaction } from "@stellar/stellar-sdk";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { PendingApproval, Program, StageState } from "@/lib/program";
import fixture from "@/lib/server/__fixtures__/tw-approve-xdr.json";

const buildApproveXdr = vi.fn();
const getEscrow = vi.fn();
const submitSignedXdr = vi.fn();
const getStageObjections = vi.fn();
const setObjectionWindow = vi.fn();

const stewards = [Keypair.random(), Keypair.random(), Keypair.random()];
const program = {
  id: "prog1",
  escrowContractId: "CESCROW1",
  approverAccount: "GAPPROVER",
  stewards: stewards.map((k) => k.publicKey()),
  approvalsTarget: 2,
  stages: [{ title: "Materials", amountFiat: 81_500, amountUsdc: 5 }],
} as unknown as Program;
let state: StageState | null;

vi.mock("@/lib/server/trustless-work", () => ({ buildApproveXdr, getEscrow }));
vi.mock("@/lib/server/stellar", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/server/stellar")>()),
  submitSignedXdr,
}));
vi.mock("@/lib/server/registry", () => ({ getStageObjections, setObjectionWindow }));
vi.mock("@/lib/server/files", () => ({}));
vi.mock("@/lib/server/store", () => ({
  getStore: () => ({
    getProgram: async (id: string) => (id === program.id ? program : null),
    getStage: async () => state,
    saveStage: async (s: StageState) => {
      state = s;
    },
  }),
}));

const { POST: start } = await import("./route");
const { sessionCookie } = await import("../../../../../../../../test/session");
const { POST: sign } = await import("./sign/route");
const { extendTimeBound, stewardSigners } = await import("@/lib/server/approvals");
const { TxRejectedError } = await import("@/lib/server/stellar");

const params = { params: Promise.resolve({ id: "prog1", stage: "0" }) };
const req = (body: unknown, as?: Keypair) =>
  new Request("http://test", { method: "POST", body: JSON.stringify(body), headers: as ? { cookie: sessionCookie(as.publicKey()) } : {} });
const parse = (x: string) => TransactionBuilder.fromXdr(x, Networks.TESTNET) as Transaction;

/** What Freighter does: sign the XDR we were given with the steward's key. */
function freighterSign(xdr: string, k: Keypair) {
  const tx = parse(xdr);
  tx.sign(k);
  return tx.toXdr();
}

async function getApproval(steward: Keypair, rebuild = false) {
  const res = await start(req({ rebuild }, steward), params);
  return { res, json: (await res.json()) as { approval: PendingApproval; error?: string } };
}
const submitSig = (steward: Keypair, signedXdr: string) => sign(req({ signedXdr }, steward), params);

beforeEach(() => {
  vi.clearAllMocks();
  state = { programId: "prog1", stage: 0, status: "requested", approval: null } as StageState;
  buildApproveXdr.mockResolvedValue(fixture.xdr);
  getEscrow.mockResolvedValue({ contractId: "CESCROW1", balance: 5, milestones: [] });
  submitSignedXdr.mockResolvedValue("a".repeat(64));
  getStageObjections.mockResolvedValue({ objections: 0, donors: 3, held: false, windowOpen: true });
  setObjectionWindow.mockResolvedValue("b".repeat(64));
});

describe("extendTimeBound", () => {
  it("keeps source, sequence, operation, Soroban data and fee; only the time bound moves", () => {
    const now = Date.UTC(2026, 11, 11);
    const { xdr, expiresAt } = extendTimeBound(fixture.xdr, 3600, now);
    const a = parse(fixture.xdr);
    const b = parse(xdr);
    expect(b.source).toBe(a.source);
    expect(b.sequence).toBe(a.sequence);
    expect(b.fee).toBe(a.fee);
    expect(b.operations[0]).toEqual(a.operations[0]);
    const ext = (t: Transaction) => JSON.stringify((t.toEnvelope() as { v1: { tx: { ext: unknown } } }).v1.tx.ext, (_, v) => (typeof v === "bigint" ? String(v) : v));
    expect(ext(b)).toBe(ext(a));
    expect(b.timeBounds?.maxTime).toBe(String(now / 1000 + 3600));
    expect(expiresAt).toBe(new Date(now + 3600_000).toISOString());
  });
});

describe("approval queue (2 of 3)", () => {
  it("collects two steward signatures, then submits, closes objections and marks the stage approved", async () => {
    const { json } = await getApproval(stewards[0]);
    expect(buildApproveXdr).toHaveBeenCalledWith("CESCROW1", 0, "GAPPROVER");

    const first = await submitSig(stewards[0], freighterSign(json.approval.xdr, stewards[0]));
    expect(await first.json()).toMatchObject({ submitted: false, stage: { approval: { signers: [stewards[0].publicKey()] } } });
    expect(submitSignedXdr).not.toHaveBeenCalled();

    // Steward 3 fetches the stored XDR (with steward 1's signature) and adds theirs.
    const { json: again } = await getApproval(stewards[2]);
    expect(buildApproveXdr).toHaveBeenCalledTimes(1);
    const second = await submitSig(stewards[2], freighterSign(again.approval.xdr, stewards[2]));
    const result = await second.json();
    expect(result.submitted).toBe(true);
    expect(result.stage).toMatchObject({ status: "approved", approveTxHash: "a".repeat(64), approval: null });

    const submitted = parse(submitSignedXdr.mock.calls[0][0]);
    expect(stewardSigners(submitted, program.stewards)).toEqual([stewards[0].publicKey(), stewards[2].publicKey()]);
    expect(setObjectionWindow).toHaveBeenCalledWith(expect.objectContaining({ id: "prog1" }), 0, false);
  });

  it("counts the same steward signing twice only once", async () => {
    const { json } = await getApproval(stewards[1]);
    await submitSig(stewards[1], freighterSign(json.approval.xdr, stewards[1]));
    const res = await submitSig(stewards[1], freighterSign(json.approval.xdr, stewards[1]));
    expect((await res.json()).submitted).toBe(false);
    expect(state?.approval?.signers).toEqual([stewards[1].publicKey()]);
    expect(submitSignedXdr).not.toHaveBeenCalled();
  });

  it("rejects a signature from someone who is not that steward", async () => {
    const { json } = await getApproval(stewards[0]);
    const res = await submitSig(stewards[0], freighterSign(json.approval.xdr, Keypair.random()));
    expect(res.status).toBe(403);
    expect(state?.approval?.signers).toEqual([]);
  });

  it("rejects a non-steward entirely", async () => {
    const outsider = Keypair.random();
    expect((await getApproval(outsider)).res.status).toBe(403);
  });

  it("rejects a signature over a different transaction", async () => {
    await getApproval(stewards[0]);
    const other = extendTimeBound(fixture.xdr, 999).xdr;
    const res = await submitSig(stewards[0], freighterSign(other, stewards[0]));
    expect(res.status).toBe(409);
  });

  it("blocks approval while the stage is on hold, both when starting and before submitting", async () => {
    getStageObjections.mockResolvedValue({ objections: 1, donors: 3, held: true, windowOpen: true });
    const blocked = await getApproval(stewards[0]);
    expect(blocked.res.status).toBe(423);
    expect(blocked.json.error).toMatch(/On hold: 1 of 3 donors objected/);

    getStageObjections.mockResolvedValue({ objections: 0, donors: 3, held: false, windowOpen: true });
    const { json } = await getApproval(stewards[0]);
    await submitSig(stewards[0], freighterSign(json.approval.xdr, stewards[0]));
    getStageObjections.mockResolvedValue({ objections: 1, donors: 3, held: true, windowOpen: true });
    const res = await submitSig(stewards[1], freighterSign(state!.approval!.xdr, stewards[1]));
    expect(res.status).toBe(423);
    expect(submitSignedXdr).not.toHaveBeenCalled();
  });

  it("an expired approval is dropped (410) and rebuilt with signatures reset", async () => {
    const { json } = await getApproval(stewards[0]);
    await submitSig(stewards[0], freighterSign(json.approval.xdr, stewards[0]));
    state = { ...state!, approval: { ...state!.approval!, expiresAt: new Date(Date.now() - 1000).toISOString() } };

    const res = await submitSig(stewards[1], freighterSign(state.approval!.xdr, stewards[1]));
    expect(res.status).toBe(410);
    expect(state.approval).toBeNull();

    const { json: rebuilt } = await getApproval(stewards[1]);
    expect(buildApproveXdr).toHaveBeenCalledTimes(2);
    expect(rebuilt.approval.signers).toEqual([]);
  });

  it("a stale sequence on submit also drops the approval for re-signing", async () => {
    submitSignedXdr.mockRejectedValue(new TxRejectedError("txBadSeq"));
    const { json } = await getApproval(stewards[0]);
    await submitSig(stewards[0], freighterSign(json.approval.xdr, stewards[0]));
    const res = await submitSig(stewards[1], freighterSign(state!.approval!.xdr, stewards[1]));
    expect(res.status).toBe(410);
    expect(state?.status).toBe("requested");
    expect(state?.approval).toBeNull();
  });

  it("refuses to collect signatures before the escrow can pay the stage", async () => {
    getEscrow.mockResolvedValue({ contractId: "CESCROW1", balance: 3, milestones: [] });
    const { res, json } = await getApproval(stewards[0]);
    expect(res.status).toBe(409);
    expect(json.error).toBe("The escrow holds 3 USDC but this stage needs 5. Wait for more donations.");
    expect(buildApproveXdr).not.toHaveBeenCalled();
  });

  it("needs a signed-in steward for both starting and signing", async () => {
    expect((await start(req({}), params)).status).toBe(401);
    expect((await sign(req({ signedXdr: fixture.xdr }), params)).status).toBe(401);
    expect(buildApproveXdr).not.toHaveBeenCalled();
  });

  it("only requested stages can be approved", async () => {
    state = null;
    expect((await getApproval(stewards[0])).res.status).toBe(409);
  });
});
