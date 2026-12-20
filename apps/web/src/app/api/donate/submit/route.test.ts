import { beforeEach, describe, expect, it, vi } from "vitest";

const submitSignedXdr = vi.fn();
const parseDonationTx = vi.fn();
vi.mock("@/lib/server/stellar", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/server/stellar")>()),
  submitSignedXdr,
}));
vi.mock("../donation-tx", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../donation-tx")>()),
  parseDonationTx,
}));
vi.mock("@/lib/server/store", () => ({
  getStore: () => ({ getProgram: async (id: string) => (id === "prog1" ? { id, escrowContractId: "CESCROW1" } : null) }),
}));

const { POST } = await import("./route");
const { NotADonationError } = await import("../donation-tx");
const { TxRejectedError } = await import("@/lib/server/stellar");

let ip = 0;
const post = (body: unknown, client = `10.0.0.${++ip}`) =>
  POST(
    new Request("http://test/api/donate/submit", { method: "POST", body: JSON.stringify(body), headers: { "x-forwarded-for": client } }),
  );
const HASH = "e".repeat(64);

beforeEach(() => {
  vi.clearAllMocks();
  submitSignedXdr.mockResolvedValue(HASH);
  parseDonationTx.mockReturnValue({});
});

describe("POST /api/donate/submit", () => {
  it("checks the transfer goes to this program's escrow, submits it and returns the hash", async () => {
    const res = await post({ programId: "prog1", signedXdr: "AAAA-signed" });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ txHash: HASH });
    expect(parseDonationTx).toHaveBeenCalledWith("AAAA-signed", { id: "prog1", escrowContractId: "CESCROW1" });
    expect(submitSignedXdr).toHaveBeenCalledWith("AAAA-signed");
  });

  it("refuses anything that is not a USDC transfer into the escrow, without submitting", async () => {
    parseDonationTx.mockImplementation(() => {
      throw new NotADonationError("Only USDC transfers into a program escrow are accepted");
    });
    const res = await post({ programId: "prog1", signedXdr: "AAAA-other" });
    expect(res.status).toBe(400);
    expect(submitSignedXdr).not.toHaveBeenCalled();
  });

  it.each([[{}], [{ programId: "prog1" }], [{ signedXdr: "AAAA" }], [{ programId: "prog1", signedXdr: 5 }]])(
    "rejects bad body %j with 400",
    async (body) => {
      expect((await post(body)).status).toBe(400);
      expect(submitSignedXdr).not.toHaveBeenCalled();
    },
  );

  it("returns 404 for an unknown program", async () => {
    expect((await post({ programId: "nope", signedXdr: "AAAA" })).status).toBe(404);
  });

  it("explains known Stellar rejections", async () => {
    submitSignedXdr.mockRejectedValue(new TxRejectedError("txInsufficientBalance"));
    const res = await post({ programId: "prog1", signedXdr: "AAAA" });
    expect(res.status).toBe(422);
    expect((await res.json()).error).toMatch(/Not enough XLM/);
  });

  it("returns 422 with a generic message for other rejections", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    submitSignedXdr.mockRejectedValue(new TxRejectedError("txFailed (FAILED)"));
    expect((await post({ programId: "prog1", signedXdr: "AAAA" })).status).toBe(422);
  });

  it("returns 502 when Stellar cannot be reached", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    submitSignedXdr.mockRejectedValue(new Error("socket hang up"));
    expect((await post({ programId: "prog1", signedXdr: "AAAA" })).status).toBe(502);
  });

  it("rate-limits one client", async () => {
    for (let i = 0; i < 20; i++) expect((await post({ programId: "prog1", signedXdr: "AAAA" }, "9.9.9.9")).status).toBe(200);
    expect((await post({ programId: "prog1", signedXdr: "AAAA" }, "9.9.9.9")).status).toBe(429);
  });
});
