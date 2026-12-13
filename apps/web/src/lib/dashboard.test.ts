import { describe, expect, it } from "vitest";
import type { Program, StageState } from "@/lib/program";
import type { ProgramView, StageView } from "@/lib/server/program-view";
import { buildDashboard } from "./dashboard";

const program = (id: string, name: string): Program => ({
  id, name, createdAt: "2026-12-11T00:00:00.000Z", worshipType: "mosque", city: "Bandung", description: "Roof",
  targetIdr: 326_000, idrPerUsdc: 16_300,
  stages: [{ title: "Roof", amountIdr: 163_000, amountUsdc: 10 }, { title: "Paint", amountIdr: 163_000, amountUsdc: 10 }],
  preset: "collective-2-of-3", stewards: ["GA", "GB", "GC"], approvalsTarget: 2, creator: "GA", approverAccount: "GAPPROVER",
  approverTxHash: "a", escrowContractId: `C${id}`, deployTxHash: "b", payoutAccount: "GPAYOUT",
});
const state = (over: Partial<StageState>): StageState =>
  ({ status: "requested", invoice: { url: "https://x/i.pdf" }, approval: null, releaseTxHash: null, releasedAt: null, payout: null, ...over }) as StageState;
const stage = (status: StageView["status"], st: StageState | null, objections = 0, donors = 5, held = false): StageView => ({
  status, state: st, objections: { objections, donors, held, windowOpen: !!st }, report: null,
});

const released: ProgramView = {
  program: program("p1", "Masjid A"),
  escrow: { balanceUsdc: 10 },
  donations: Array.from({ length: 5 }, (_, i) => ({ txHash: `t${i}`, amountUsdc: 4, createdAt: "2026-12-11T00:00:00.000Z" })),
  stages: [
    stage("released", state({
      status: "released", releaseTxHash: "rel1", releasedAt: "2026-12-11T10:00:00.000Z",
      payout: { mock: true, orderId: "m1", status: "completed", fiatAmount: 161_536, fiatCurrency: "IDR", settlementUsdc: 9.96,
        exchangeRate: 16_218.5, depositTxHash: "dep1", updatedAt: "2026-12-11T10:01:00.000Z",
        oracle: { usdcUsd: 1.0003, timestamp: "x", contractId: "CR", stale: false } },
    }), 1),
    stage("funding", state({ approval: { xdr: "x", signers: ["GA"], createdAt: "c", expiresAt: "e" } })),
  ],
};
const onHold: ProgramView = {
  program: program("p2", "Gereja B"),
  escrow: null,
  donations: [],
  stages: [stage("funding", state({}), 1, 3, true), stage("funding", null, 0, 3)],
};

describe("buildDashboard", () => {
  const d = buildDashboard([released, onHold]);

  it("computes the totals the README defines", () => {
    expect(d.totals).toEqual({
      programs: 2,
      heldUsdc: 10, // a failed escrow read (null) counts as nothing, never as a guess
      releasedUsdc: 10,
      rupiahPaid: 161_536,
      deposits: 8,
      objections: 2,
      stagesOnHold: 1,
    });
  });

  it("maps each stage to one public status", () => {
    expect(d.programs[0].stages.map((s) => s.status)).toEqual(["released", "objections"]);
    expect(d.programs[1].stages.map((s) => s.status)).toEqual(["held", "waiting"]);
    expect(d.programs[0].stages[1].signers).toBe(1);
  });

  it("counts released USDC towards what was raised", () => {
    expect(d.programs[0]).toMatchObject({ raisedUsdc: 20, totalUsdc: 20, donations: 5 });
    expect(d.programs[1].raisedUsdc).toBe(0);
  });

  it("lists payouts newest first with their mock flag and oracle reading", () => {
    expect(d.payouts).toEqual([
      {
        programId: "p1", programName: "Masjid A", stageTitle: "Roof", date: "2026-12-11T10:00:00.000Z",
        fiatAmount: 161_536, settlementUsdc: 9.96, status: "completed", mock: true, usdcUsd: 1.0003,
        payoutAccount: "GPAYOUT", releaseTxHash: "rel1", depositTxHash: "dep1",
      },
    ]);
  });

  it("only counts completed payouts as rupiah paid", () => {
    const processing = structuredClone(released);
    processing.stages[0].state!.payout!.status = "processing";
    expect(buildDashboard([processing]).totals.rupiahPaid).toBe(0);
  });
});
