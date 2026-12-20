import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Donation, Program } from "@/lib/program";
import { RECEIPT_RE } from "@/lib/receipt";
import { FIELD_P } from "@/lib/zk";

const verifyUsdcDeposit = vi.fn();
const registerCommitment = vi.fn();
const verifyAtomicDonation = vi.fn();
const donations: Donation[] = [];
const programs: Partial<Program>[] = [
  { id: "prog1", escrowContractId: "CESCROW1" },
  { id: "prog2", escrowContractId: "CESCROW2" },
  { id: "prog3", escrowContractId: "CESCROW3", version: 2, registryContractId: "CREGISTRYV3" },
];

vi.mock("@/lib/server/stellar", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/server/stellar")>()),
  verifyUsdcDeposit,
}));
vi.mock("@/lib/server/registry", async () => {
  const { ContractError } = await vi.importActual<typeof import("@/lib/server/stellar")>("@/lib/server/stellar");
  return { ContractError, RegistryErrorCode: { DuplicateCommitment: 2 }, registerCommitment, verifyAtomicDonation };
});
vi.mock("@/lib/server/store", () => ({
  getStore: () => ({
    getProgram: async (id: string) => programs.find((p) => p.id === id) ?? null,
    getDonationByTx: async (tx: string) => donations.find((d) => d.txHash === tx) ?? null,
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
const { ContractError } = await import("@/lib/server/stellar");

const HASH = "c".repeat(64);
const COMMITMENT = "12345678901234567890";
const post = (id: string, body: unknown) =>
  POST(new Request(`http://test/api/programs/${id}/donations`, { method: "POST", body: JSON.stringify(body) }), {
    params: Promise.resolve({ id }),
  });

beforeEach(() => {
  vi.clearAllMocks();
  donations.length = 0;
  verifyUsdcDeposit.mockResolvedValue({ amountUsdc: 2.5, from: "CDONOR" });
  registerCommitment.mockResolvedValue({ txHash: "f".repeat(64), leafIndex: 4 });
  verifyAtomicDonation.mockResolvedValue({ amountUsdc: 3, leafIndex: 7 });
});

describe("POST /api/programs/[id]/donations", () => {
  it("verifies the deposit, registers the commitment and returns a receipt code", async () => {
    const res = await post("prog1", { txHash: HASH.toUpperCase(), commitment: COMMITMENT });
    expect(res.status).toBe(201);
    const { donation } = (await res.json()) as { donation: Donation };
    expect(verifyUsdcDeposit).toHaveBeenCalledWith(HASH, "CESCROW1");
    expect(registerCommitment).toHaveBeenCalledWith(expect.objectContaining({ id: "prog1" }), BigInt(COMMITMENT));
    expect(verifyAtomicDonation).not.toHaveBeenCalled();
    expect(donation.receiptCode).toMatch(RECEIPT_RE);
    expect(donation).toMatchObject({
      programId: "prog1",
      txHash: HASH,
      amountUsdc: 2.5,
      commitment: COMMITMENT,
      leafIndex: 4,
      commitmentTxHash: "f".repeat(64),
    });
    expect(JSON.stringify(donation)).not.toContain("CDONOR");
  });

  it("verifies the deposit before registering anything", async () => {
    verifyUsdcDeposit.mockRejectedValue(new (await import("@/lib/server/stellar")).DonationVerifyError("nope"));
    expect((await post("prog1", { txHash: HASH, commitment: COMMITMENT })).status).toBe(422);
    expect(registerCommitment).not.toHaveBeenCalled();
    expect(donations).toHaveLength(0);
  });

  it("is idempotent per transaction and never registers a second commitment for it", async () => {
    const first = await (await post("prog1", { txHash: HASH, commitment: COMMITMENT })).json();
    const again = await post("prog1", { txHash: HASH, commitment: "999" });
    expect(again.status).toBe(200);
    expect((await again.json()).donation.receiptCode).toBe(first.donation.receiptCode);
    expect(registerCommitment).toHaveBeenCalledTimes(1);
    expect(verifyUsdcDeposit).toHaveBeenCalledTimes(1);
  });

  it("refuses to re-use a transaction already recorded for another program", async () => {
    await post("prog1", { txHash: HASH, commitment: COMMITMENT });
    const res = await post("prog2", { txHash: HASH, commitment: "77" });
    expect(res.status).toBe(409);
    expect(registerCommitment).toHaveBeenCalledTimes(1);
  });

  it("returns 409 when the contract reports a duplicate commitment, saving nothing", async () => {
    registerCommitment.mockRejectedValue(new ContractError(2, "Contract error #2"));
    const res = await post("prog1", { txHash: HASH, commitment: COMMITMENT });
    expect(res.status).toBe(409);
    expect(donations).toHaveLength(0);
  });

  it("returns 502 and saves nothing when registration fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    registerCommitment.mockRejectedValue(new Error("timeout"));
    const res = await post("prog1", { txHash: HASH, commitment: COMMITMENT });
    expect(res.status).toBe(502);
    expect(donations).toHaveLength(0);
  });

  it("returns 502 when Stellar RPC fails during verification", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    verifyUsdcDeposit.mockRejectedValue(new Error("socket hang up"));
    expect((await post("prog1", { txHash: HASH, commitment: COMMITMENT })).status).toBe(502);
  });

  it("keeps the donor's country when shared, and refuses a country outside the list", async () => {
    const res = await post("prog1", { txHash: HASH, commitment: COMMITMENT, country: "HK" });
    expect(res.status).toBe(201);
    expect(donations[0].donorCountry).toBe("HK");
    expect((await post("prog1", { txHash: "d".repeat(64), commitment: COMMITMENT, country: "US" })).status).toBe(400);
  });

  it("returns 404 for an unknown program", async () => {
    expect((await post("nope", { txHash: HASH, commitment: COMMITMENT })).status).toBe(404);
    expect(verifyUsdcDeposit).not.toHaveBeenCalled();
  });

  it.each([
    [{ commitment: COMMITMENT }],
    [{ txHash: "abc", commitment: COMMITMENT }],
    [{ txHash: HASH }],
    [{ txHash: HASH, commitment: "0x12" }],
    [{ txHash: HASH, commitment: FIELD_P.toString() }],
  ])("rejects bad body %j with 400", async (body) => {
    expect((await post("prog1", body)).status).toBe(400);
    expect(verifyUsdcDeposit).not.toHaveBeenCalled();
  });
});

describe("POST /api/programs/[id]/donations, version 2 program (atomic donate)", () => {
  it("reads the leaf from the donate tx's event and never registers a commitment", async () => {
    const res = await post("prog3", { txHash: HASH, commitment: COMMITMENT });
    expect(res.status).toBe(201);
    expect(verifyAtomicDonation).toHaveBeenCalledWith(HASH, expect.objectContaining({ id: "prog3" }), BigInt(COMMITMENT));
    expect(registerCommitment).not.toHaveBeenCalled();
    expect(verifyUsdcDeposit).not.toHaveBeenCalled();
    const { donation } = (await res.json()) as { donation: Donation };
    expect(donation).toMatchObject({ programId: "prog3", txHash: HASH, amountUsdc: 3, leafIndex: 7, commitmentTxHash: HASH });
  });

  it("refuses a tx whose donate event does not match, saving nothing", async () => {
    const { DonationVerifyError } = await import("@/lib/server/stellar");
    verifyAtomicDonation.mockRejectedValue(new DonationVerifyError("This donation registered a different commitment"));
    const res = await post("prog3", { txHash: HASH, commitment: "999" });
    expect(res.status).toBe(422);
    expect((await res.json()).error).toMatch(/different commitment/);
    expect(registerCommitment).not.toHaveBeenCalled();
    expect(donations).toHaveLength(0);
  });

  it("returns 502 when Stellar RPC fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    verifyAtomicDonation.mockRejectedValue(new Error("socket hang up"));
    expect((await post("prog3", { txHash: HASH, commitment: COMMITMENT })).status).toBe(502);
    expect(donations).toHaveLength(0);
  });
});

describe("GET /api/programs/[id]/donations", () => {
  it("lists only that program's donations", async () => {
    await post("prog1", { txHash: HASH, commitment: COMMITMENT });
    const res = await GET(new Request("http://test"), { params: Promise.resolve({ id: "prog2" }) });
    expect((await res.json()).donations).toEqual([]);
  });

  it("never lists a donor's country per donation", async () => {
    await post("prog1", { txHash: HASH, commitment: COMMITMENT, country: "MY" });
    const res = await GET(new Request("http://test"), { params: Promise.resolve({ id: "prog1" }) });
    const text = await res.text();
    expect(text).toContain(HASH);
    // Quoted, so a random receipt code such as IJ-MYRZ does not trip it.
    expect(text).not.toContain(`"MY"`);
    expect(text).not.toContain("donorCountry");
  });
});
