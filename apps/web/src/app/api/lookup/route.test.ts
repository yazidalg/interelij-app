import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Donation, Program } from "@/lib/program";
import { normalizeReceiptCode } from "@/lib/receipt";
import type { ProgramView } from "@/lib/server/program-view";

const donation: Donation = {
  receiptCode: "IJ-7K3F",
  programId: "prog1",
  txHash: "a".repeat(64),
  amountUsdc: 2.5,
  createdAt: "2026-12-11T00:00:00Z",
  commitment: "123456789",
  leafIndex: 3,
  commitmentTxHash: "b".repeat(64),
};
const view = {
  program: {
    id: "prog1",
    name: "Masjid Al-Ikhlas roof",
    worshipType: "mosque",
    country: "ID",
    currency: "IDR",
    city: "Bandung",
    escrowContractId: "CESCROW1",
    stewards: ["GSECRET_STEWARD"],
    stages: [
      { title: "Materials", amountFiat: 81_500, amountUsdc: 5 },
      { title: "Labor", amountFiat: 81_500, amountUsdc: 5 },
    ],
  } as unknown as Program,
  escrow: { balanceUsdc: 5 },
  stages: [
    {
      status: "released",
      state: { status: "released", releaseTxHash: "c".repeat(64), payout: { fiatAmount: 80_768, fiatCurrency: "IDR", status: "completed", mock: true, orderId: "mock_1" } },
      objections: { objections: 1, donors: 4, held: false, windowOpen: false },
    },
    { status: "funding", state: null, objections: { objections: 0, donors: 4, held: false, windowOpen: false } },
  ],
  donations: [],
} as unknown as ProgramView;

vi.mock("@/lib/server/store", () => ({
  getStore: () => ({ getDonationByCode: async (c: string) => (c === donation.receiptCode ? donation : null) }),
}));
vi.mock("@/lib/server/program-view", () => ({ getProgramView: async (id: string) => (id === "prog1" ? view : null) }));

const { GET } = await import("./route");

let ip = 0;
const lookup = (code: string, client = `10.0.0.${++ip}`) =>
  GET(new NextRequest(`http://test/api/lookup?code=${encodeURIComponent(code)}`, { headers: { "x-forwarded-for": client } }));

beforeEach(() => vi.clearAllMocks());

describe("normalizeReceiptCode", () => {
  it.each([
    ["IJ-7K3F", "IJ-7K3F"],
    ["ij-7k3f", "IJ-7K3F"],
    ["  IJ 7K3F ", "IJ-7K3F"],
    ["IJ7K3F", "IJ-7K3F"],
    ["7k3f", "IJ-7K3F"],
  ])("%j -> %s", (input, out) => expect(normalizeReceiptCode(input)).toBe(out));

  it.each([["IJ-7K3"], ["IJ-0O1I"], ["hello"], [""], ["IJ-7K3FF"]])("rejects %j", (input) => {
    expect(normalizeReceiptCode(input)).toBeNull();
  });
});

describe("GET /api/lookup", () => {
  it("finds a donation by code and shows its program's progress", async () => {
    const res = await lookup("ij 7k3f");
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.donation).toEqual({
      receiptCode: "IJ-7K3F",
      amountUsdc: 2.5,
      createdAt: "2026-12-11T00:00:00Z",
      txHash: "a".repeat(64),
      commitmentTxHash: "b".repeat(64),
    });
    expect(body.program).toEqual({
      id: "prog1", name: "Masjid Al-Ikhlas roof", worshipType: "mosque", country: "ID", currency: "IDR", city: "Bandung",
      escrowContractId: "CESCROW1",
    });
    expect(body.stages).toEqual([
      {
        title: "Materials",
        amountFiat: 81_500,
        amountUsdc: 5,
        status: "released",
        objections: { objections: 1, donors: 4, held: false },
        releaseTxHash: "c".repeat(64),
        payout: { fiatAmount: 80_768, fiatCurrency: "IDR", status: "completed", mock: true },
      },
      { title: "Labor", amountFiat: 81_500, amountUsdc: 5, status: "waiting", objections: { objections: 0, donors: 4, held: false }, releaseTxHash: null, payout: null },
    ]);
  });

  it("never reveals the commitment, its leaf, or internal ids", async () => {
    const text = JSON.stringify(await (await lookup("IJ-7K3F")).json());
    expect(text).not.toContain("123456789");
    expect(text).not.toContain("leafIndex");
    expect(text).not.toContain("GSECRET_STEWARD");
    expect(text).not.toContain("mock_1");
  });

  it("returns 404 for an unknown code and 400 for something that is not a code", async () => {
    expect((await lookup("IJ-2222")).status).toBe(404);
    expect((await lookup("hello")).status).toBe(400);
  });

  it("rate-limits repeated guesses from one client", async () => {
    const statuses = [];
    for (let i = 0; i < 21; i++) statuses.push((await lookup("IJ-2222", "192.0.2.1")).status);
    expect(statuses.slice(0, 20).every((s) => s === 404)).toBe(true);
    expect(statuses[20]).toBe(429);
  });
});
