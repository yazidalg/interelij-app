import { Keypair } from "@stellar/stellar-sdk";
import { beforeEach, describe, expect, it, vi } from "vitest";

const sendUsdc = vi.fn();
vi.mock("@/lib/server/stellar", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/server/stellar")>()),
  sendUsdc,
}));

const { POST } = await import("./route");
const { DEMO_FAUCET_USDC } = await import("@/lib/config");

const faucet = Keypair.random();
const post = (body: unknown) => POST(new Request("http://test/api/faucet", { method: "POST", body: JSON.stringify(body) }));
const contractAddress = "CBQSS4YPUN4ILCETRPYTMNT2DVQDZFRKPGJNO24L5VI2M765QL5QVF2U";

beforeEach(() => {
  vi.clearAllMocks();
  process.env.DEMO_FAUCET_SECRET = faucet.secret();
  sendUsdc.mockResolvedValue("d".repeat(64));
});

describe("POST /api/faucet", () => {
  it("sends demo USDC to a smart wallet C-address", async () => {
    const res = await post({ address: contractAddress });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ txHash: "d".repeat(64), amountUsdc: DEMO_FAUCET_USDC });
    expect(sendUsdc.mock.calls[0][0].publicKey()).toBe(faucet.publicKey());
    expect(sendUsdc.mock.calls[0].slice(1)).toEqual([contractAddress, DEMO_FAUCET_USDC]);
  });

  it("rate-limits repeat requests for the same wallet", async () => {
    const address = Keypair.random().publicKey();
    expect((await post({ address })).status).toBe(200);
    expect((await post({ address })).status).toBe(429);
    expect(sendUsdc).toHaveBeenCalledTimes(1);
  });

  it("lets a wallet retry after a failed transfer", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const address = Keypair.random().publicKey();
    sendUsdc.mockRejectedValueOnce(new Error("op_no_trust"));
    expect((await post({ address })).status).toBe(502);
    expect((await post({ address })).status).toBe(200);
  });

  it.each([[{}], [{ address: "hello" }], [{ address: 42 }]])("rejects %j with 400", async (body) => {
    expect((await post(body)).status).toBe(400);
    expect(sendUsdc).not.toHaveBeenCalled();
  });

  it("says plainly when the faucet itself has run out of USDC", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { ContractError } = await import("@/lib/server/stellar");
    sendUsdc.mockRejectedValueOnce(new ContractError(10, "Contract error #10"));
    const res = await post({ address: Keypair.random().publicKey() });
    expect(res.status).toBe(503);
    expect((await res.json()).error).toBe("The demo faucet is out of test USDC right now. Please try again later.");
  });

  it("returns 503 when the faucet is not configured", async () => {
    delete process.env.DEMO_FAUCET_SECRET;
    expect((await post({ address: contractAddress })).status).toBe(503);
  });
});
