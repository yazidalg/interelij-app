import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Donation, Program } from "@/lib/program";
import { RECEIPT_RE } from "@/lib/receipt";

const verifyUsdcDeposit = vi.fn();
const donations: Donation[] = [];
const programs: Partial<Program>[] = [
  { id: "prog1", escrowContractId: "CESCROW1" },
  { id: "prog2", escrowContractId: "CESCROW2" },
];

vi.mock("@/lib/server/stellar", async (importOriginal) => ({
  DonationVerifyError: (await importOriginal<typeof import("@/lib/server/stellar")>()).DonationVerifyError,
  verifyUsdcDeposit,
}));
vi.mock("@/lib/server/store", () => ({
  getStore: () => ({
    getProgram: async (id: string) => programs.find((p) => p.id === id) ?? null,
    insertDonation: async (d: Donation) => {
      const existing = donations.find((x) => x.txHash === d.txHash);
      if (existing) return existing;
      donations.push(d);
      return d;
    },
    listDonations: async (id: string) => donations.filter((d) => d.programId === id),
  }),
}));

const { GET, POST } = await import("./route");
const { DonationVerifyError } = await import("@/lib/server/stellar");

const HASH = "c".repeat(64);
const post = (id: string, body: unknown) =>
  POST(new Request(`http://test/api/programs/${id}/donations`, { method: "POST", body: JSON.stringify(body) }), {
    params: Promise.resolve({ id }),
  });

beforeEach(() => {
  vi.clearAllMocks();
  donations.length = 0;
  verifyUsdcDeposit.mockResolvedValue({ amountUsdc: 2.5, from: "CDONOR" });
});

describe("POST /api/programs/[id]/donations", () => {
  it("verifies the deposit against the program escrow and returns a receipt code", async () => {
    const res = await post("prog1", { txHash: HASH.toUpperCase() });
    expect(res.status).toBe(201);
    const { donation } = (await res.json()) as { donation: Donation };
    expect(verifyUsdcDeposit).toHaveBeenCalledWith(HASH, "CESCROW1");
    expect(donation.receiptCode).toMatch(RECEIPT_RE);
    expect(donation).toMatchObject({ programId: "prog1", txHash: HASH, amountUsdc: 2.5, commitment: null });
    expect(JSON.stringify(donation)).not.toContain("CDONOR");
  });

  it("is idempotent per transaction: the same tx returns the same receipt", async () => {
    const first = await (await post("prog1", { txHash: HASH })).json();
    const again = await post("prog1", { txHash: HASH });
    expect(again.status).toBe(200);
    expect((await again.json()).donation.receiptCode).toBe(first.donation.receiptCode);
    expect(donations).toHaveLength(1);
  });

  it("refuses to re-use a transaction already recorded for another program", async () => {
    await post("prog1", { txHash: HASH });
    const res = await post("prog2", { txHash: HASH });
    expect(res.status).toBe(409);
  });

  it("returns 422 when the tx did not pay this escrow", async () => {
    verifyUsdcDeposit.mockRejectedValue(new DonationVerifyError("Transaction did not send USDC to this program's escrow"));
    const res = await post("prog1", { txHash: HASH });
    expect(res.status).toBe(422);
    expect(donations).toHaveLength(0);
  });

  it("returns 502 when Stellar RPC fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    verifyUsdcDeposit.mockRejectedValue(new Error("socket hang up"));
    const res = await post("prog1", { txHash: HASH });
    expect(res.status).toBe(502);
  });

  it("returns 404 for an unknown program", async () => {
    const res = await post("nope", { txHash: HASH });
    expect(res.status).toBe(404);
    expect(verifyUsdcDeposit).not.toHaveBeenCalled();
  });

  it.each([[{}], [{ txHash: "abc" }], [{ txHash: "z".repeat(64) }]])("rejects bad body %j with 400", async (body) => {
    const res = await post("prog1", body);
    expect(res.status).toBe(400);
    expect(verifyUsdcDeposit).not.toHaveBeenCalled();
  });
});

describe("GET /api/programs/[id]/donations", () => {
  it("lists only that program's donations", async () => {
    await post("prog1", { txHash: HASH });
    const res = await GET(new Request("http://test"), { params: Promise.resolve({ id: "prog2" }) });
    expect((await res.json()).donations).toEqual([]);
  });
});
