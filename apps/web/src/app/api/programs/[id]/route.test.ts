import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Donation, Program } from "@/lib/program";
import type { ProgramView } from "@/lib/server/program-view";

const getEscrow = vi.fn();
const program = {
  id: "prog1",
  escrowContractId: "CESCROW1",
  stages: [
    { title: "Materials", amountIdr: 81_500, amountUsdc: 5 },
    { title: "Labor", amountIdr: 81_500, amountUsdc: 5 },
  ],
} as Program;
const donations: Donation[] = [
  { receiptCode: "IJ-7K3F", programId: "prog1", txHash: "e".repeat(64), amountUsdc: 3, createdAt: "2026-12-11T00:00:00Z", commitment: null, leafIndex: null, commitmentTxHash: null },
];

vi.mock("@/lib/server/trustless-work", () => ({ getEscrow }));
vi.mock("@/lib/server/store", () => ({
  getStore: () => ({
    getProgram: async (id: string) => (id === program.id ? program : null),
    listDonations: async () => donations,
  }),
}));

const { GET } = await import("./route");
const get = (id: string) => GET(new Request(`http://test/api/programs/${id}`), { params: Promise.resolve({ id }) });

beforeEach(() => vi.clearAllMocks());

describe("GET /api/programs/[id]", () => {
  it("returns the program with live escrow balance and per-stage status", async () => {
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
    expect(view.escrow).toEqual({ balanceUsdc: 7, stages: [{ status: "released" }, { status: "approved" }] });
    expect(view.program.id).toBe("prog1");
  });

  it("keeps receipt codes out of the public view", async () => {
    getEscrow.mockResolvedValue({ contractId: "CESCROW1", balance: 3, roles: {}, milestones: [] });
    const view = (await (await get("prog1")).json()) as ProgramView;
    expect(view.donations).toEqual([{ txHash: "e".repeat(64), amountUsdc: 3, createdAt: "2026-12-11T00:00:00Z" }]);
    expect(JSON.stringify(view)).not.toContain("IJ-7K3F");
    expect(view.escrow?.stages).toEqual([{ status: "funding" }, { status: "funding" }]);
  });

  it("still returns the program when Trustless Work is down", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    getEscrow.mockRejectedValue(new Error("503"));
    const res = await get("prog1");
    expect(res.status).toBe(200);
    expect(((await res.json()) as ProgramView).escrow).toBeNull();
  });

  it("returns 404 for an unknown program", async () => {
    expect((await get("nope")).status).toBe(404);
    expect(getEscrow).not.toHaveBeenCalled();
  });
});
