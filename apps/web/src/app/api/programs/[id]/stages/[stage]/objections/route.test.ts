import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Program, StageState } from "@/lib/program";

const submitObjection = vi.fn();
const insertObjection = vi.fn();
let stageState: Partial<StageState> | null = { status: "requested" };
const program = { id: "prog1", stewards: [], stages: [{ title: "A", amountFiat: 1, amountUsdc: 1 }] } as unknown as Program;

vi.mock("@/lib/server/registry", async () => {
  const { ContractError } = await vi.importActual<typeof import("@/lib/server/stellar")>("@/lib/server/stellar");
  return { ContractError, RegistryErrorCode: { NotInField: 1, UnknownRoot: 4, NullifierUsed: 5, InvalidProof: 6, WindowClosed: 7 }, submitObjection };
});
vi.mock("@/lib/server/store", () => ({
  getStore: () => ({
    getProgram: async (id: string) => (id === program.id ? program : null),
    getStage: async () => stageState,
    insertObjection,
  }),
}));

const { POST } = await import("./route");
const { ContractError } = await import("@/lib/server/stellar");

const body = () => ({ proof: { a: "1".repeat(128), b: "2".repeat(256), c: "3".repeat(128) }, root: "123", nullifierHash: "456" });
const post = (b: unknown, stage = "0") =>
  POST(new Request("http://test", { method: "POST", body: JSON.stringify(b) }), { params: Promise.resolve({ id: "prog1", stage }) });

beforeEach(() => {
  vi.clearAllMocks();
  stageState = { status: "requested" };
  submitObjection.mockResolvedValue({ txHash: "9".repeat(64), count: 1 });
  insertObjection.mockResolvedValue(undefined);
});

describe("POST /api/programs/[id]/stages/[stage]/objections", () => {
  it("relays a proof to the registry and returns the new count", async () => {
    const res = await post(body());
    expect(res.status).toBe(201);
    expect(await res.json()).toEqual({ txHash: "9".repeat(64), count: 1 });
    expect(submitObjection).toHaveBeenCalledWith(program, 0, body().proof, BigInt(123), BigInt(456));
    expect(insertObjection).toHaveBeenCalledWith(expect.objectContaining({ programId: "prog1", stage: 0, nullifierHash: "456", txHash: "9".repeat(64), countAfter: 1 }));
  });

  it("still succeeds when the database mirror write fails (the chain is authoritative)", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    insertObjection.mockRejectedValue(new Error("db down"));
    expect((await post(body())).status).toBe(201);
  });

  it("turns a reused nullifier into a clear 409", async () => {
    submitObjection.mockRejectedValue(new ContractError(5, "Contract error #5"));
    const res = await post(body());
    expect(res.status).toBe(409);
    expect((await res.json()).error).toBe("You already objected to this stage. Each donation can object once per stage.");
  });

  it.each([
    [7, 409],
    [4, 409],
    [6, 422],
    [1, 422],
  ])("maps contract error #%i to %i", async (code, status) => {
    submitObjection.mockRejectedValue(new ContractError(code, `Contract error #${code}`));
    expect((await post(body())).status).toBe(status);
  });

  it("only accepts objections while the stage is requested", async () => {
    stageState = null;
    expect((await post(body())).status).toBe(409);
    stageState = { status: "approved" };
    expect((await post(body())).status).toBe(409);
    expect(submitObjection).not.toHaveBeenCalled();
  });

  it.each([
    [{ ...body(), root: "0x12" }],
    [{ ...body(), nullifierHash: "21888242871839275222587234524573291614570464050221857808624297500437430657281" }],
    [{ ...body(), proof: { a: "zz", b: "2".repeat(256), c: "3".repeat(128) } }],
    [{}],
  ])("rejects malformed input %# with 400", async (b) => {
    expect((await post(b)).status).toBe(400);
    expect(submitObjection).not.toHaveBeenCalled();
  });

  it("returns 404 for an unknown stage", async () => {
    expect((await post(body(), "3")).status).toBe(404);
  });

  it("returns 502 on unexpected Stellar errors", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    submitObjection.mockRejectedValue(new Error("timeout"));
    expect((await post(body())).status).toBe(502);
  });
});
