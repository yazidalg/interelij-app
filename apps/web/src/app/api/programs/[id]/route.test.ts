import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Donation, Program, StageState } from "@/lib/program";
import type { ProgramView } from "@/lib/server/program-view";

const getEscrow = vi.fn();
const getStageObjections = vi.fn();
const program = {
  id: "prog1",
  escrowContractId: "CESCROW1",
  stages: [
    { title: "Materials", amountFiat: 81_500, amountUsdc: 5 },
    { title: "Labor", amountFiat: 81_500, amountUsdc: 5 },
  ],
} as Program;
const donations: Donation[] = [
  {
    receiptCode: "IJ-7K3F",
    programId: "prog1",
    txHash: "e".repeat(64),
    amountUsdc: 3,
    createdAt: "2026-12-11T00:00:00Z",
    commitment: "123",
    leafIndex: 0,
    commitmentTxHash: "f".repeat(64),
  },
];
const stage0 = { programId: "prog1", stage: 0, status: "requested" } as StageState;

vi.mock("@/lib/server/trustless-work", () => ({ getEscrow }));
vi.mock("@/lib/server/registry", () => ({ getStageObjections }));
const report0 = {
  programId: "prog1",
  stage: 0,
  createdAt: "2026-12-12T00:00:00.000Z",
  createdBy: "GSTEWARD",
  note: "Roof done",
  receipts: [{ url: "https://storage.test/r.pdf", name: "r.pdf", contentType: "application/pdf", sha256: "x" }],
  photos: [{ url: "https://storage.test/p.jpg", name: "p.jpg", contentType: "image/jpeg", sha256: "y" }],
};
vi.mock("@/lib/server/store", () => ({
  getStore: () => ({
    getProgram: async (id: string) => (id === program.id ? program : null),
    listDonations: async () => donations,
    listStages: async () => [stage0],
    listReports: async () => [report0],
  }),
}));

const { GET } = await import("./route");
const get = (id: string) => GET(new Request(`http://test/api/programs/${id}`), { params: Promise.resolve({ id }) });

beforeEach(() => {
  vi.clearAllMocks();
  getStageObjections.mockImplementation(async (_p: string, stage: number) => ({ objections: stage, donors: 3, held: stage > 0, windowOpen: true }));
});

describe("GET /api/programs/[id]", () => {
  it("combines escrow, stage records and registry objections per stage", async () => {
    getEscrow.mockResolvedValue({
      contractId: "CESCROW1",
      balance: 7,
      roles: {},
      milestones: [
        { description: "Materials", amount: 5, receiver: "G", flags: { approved: true, released: true } },
        { description: "Labor", amount: 5, receiver: "G", flags: { approved: true, released: false } },
      ],
    });
    const res = await get("prog1");
    expect(res.status).toBe(200);
    const view = (await res.json()) as ProgramView;
    expect(getEscrow).toHaveBeenCalledWith("CESCROW1");
    expect(view.escrow).toEqual({ balanceUsdc: 7 });
    expect(view.stages).toEqual([
      { status: "released", state: stage0, objections: { objections: 0, donors: 3, held: false, windowOpen: true }, report: report0 },
      { status: "approved", state: null, objections: { objections: 1, donors: 3, held: true, windowOpen: true }, report: null },
    ]);
  });

  it("keeps receipt codes and commitments out of the public view", async () => {
    getEscrow.mockResolvedValue({ contractId: "CESCROW1", balance: 3, roles: {}, milestones: [] });
    const view = (await (await get("prog1")).json()) as ProgramView;
    expect(view.donations).toEqual([{ txHash: "e".repeat(64), amountUsdc: 3, createdAt: "2026-12-11T00:00:00Z" }]);
    expect(JSON.stringify(view)).not.toContain("IJ-7K3F");
    expect(view.stages.map((s) => s.status)).toEqual(["funding", "funding"]);
  });

  it("still returns the program when Trustless Work or the registry is down", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    getEscrow.mockRejectedValue(new Error("503"));
    getStageObjections.mockRejectedValue(new Error("rpc down"));
    const res = await get("prog1");
    expect(res.status).toBe(200);
    const view = (await res.json()) as ProgramView;
    expect(view.escrow).toBeNull();
    expect(view.stages.every((s) => s.objections === null)).toBe(true);
  });

  it("returns 404 for an unknown program", async () => {
    expect((await get("nope")).status).toBe(404);
    expect(getEscrow).not.toHaveBeenCalled();
  });
});
