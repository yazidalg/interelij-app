import { Keypair } from "@stellar/stellar-sdk";
import { beforeEach, describe, expect, it, vi } from "vitest";

const buildDonationTx = vi.fn();
vi.mock("../donation-tx", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../donation-tx")>()),
  buildDonationTx,
}));
vi.mock("@/lib/server/store", () => ({
  getStore: () => ({ getProgram: async (id: string) => (id === "prog1" ? { id, escrowContractId: "CESCROW1" } : null) }),
}));

const { POST } = await import("./route");
const { DonorAccountError } = await import("../donation-tx");

const donor = Keypair.random().publicKey();
const post = (body: unknown) => POST(new Request("http://test/api/donate/build", { method: "POST", body: JSON.stringify(body) }));

beforeEach(() => {
  vi.clearAllMocks();
  buildDonationTx.mockResolvedValue("AAAA-unsigned");
});

describe("POST /api/donate/build", () => {
  it("returns the unsigned transfer into the program's escrow", async () => {
    const res = await post({ from: donor, programId: "prog1", amountUsdc: 2 });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ xdr: "AAAA-unsigned" });
    expect(buildDonationTx).toHaveBeenCalledWith(donor, "CESCROW1", 2);
  });

  it("returns 404 for an unknown program", async () => {
    expect((await post({ from: donor, programId: "nope", amountUsdc: 2 })).status).toBe(404);
    expect(buildDonationTx).not.toHaveBeenCalled();
  });

  it.each([
    [{ programId: "prog1", amountUsdc: 1 }],
    [{ from: "CBQSS4YPUN4ILCETRPYTMNT2DVQDZFRKPGJNO24L5VI2M765QL5QVF2U", programId: "prog1", amountUsdc: 1 }],
    [{ from: donor, amountUsdc: 1 }],
    [{ from: donor, programId: "prog1", amountUsdc: 0 }],
    [{ from: donor, programId: "prog1", amountUsdc: "1" }],
  ])("rejects bad body %j with 400", async (body) => {
    expect((await post(body)).status).toBe(400);
    expect(buildDonationTx).not.toHaveBeenCalled();
  });

  it("passes account problems through as 422 with the readable message", async () => {
    buildDonationTx.mockRejectedValue(new DonorAccountError("This account has no USDC trustline."));
    const res = await post({ from: donor, programId: "prog1", amountUsdc: 1 });
    expect(res.status).toBe(422);
    expect((await res.json()).error).toBe("This account has no USDC trustline.");
  });

  it("returns 502 when Stellar fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    buildDonationTx.mockRejectedValue(new Error("socket hang up"));
    expect((await post({ from: donor, programId: "prog1", amountUsdc: 1 })).status).toBe(502);
  });
});
