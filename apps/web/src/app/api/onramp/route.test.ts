import { Keypair, StrKey } from "@stellar/stellar-sdk";
import { beforeEach, describe, expect, it, vi } from "vitest";

// Covers POST /api/onramp/quote, POST /api/onramp/orders and GET /api/onramp/orders/[id] together, with the
// rate, the USDC transfer and the destination check mocked. The store is the in-memory one (tests).

const sendUsdc = vi.fn();
vi.mock("@/lib/server/stellar", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/server/stellar")>()),
  sendUsdc,
}));
vi.mock("@/lib/server/fx", () => ({
  getFiatRate: async (currency: string) => ({ currency, perUsdc: currency === "IDR" ? 16_000 : 4.5, source: "coingecko", at: "2026-12-15T00:00:00.000Z" }),
}));

const quoteRoute = await import("./quote/route");
const ordersRoute = await import("./orders/route");
const orderRoute = await import("./orders/[id]/route");
const { ContractError } = await import("@/lib/server/stellar");

const faucet = Keypair.random();
const json = (body: unknown) => ({ method: "POST", body: JSON.stringify(body) });
const quote = (body: unknown) => quoteRoute.POST(new Request("http://test/api/onramp/quote", json(body)));
const order = (quoteId: string) => ordersRoute.POST(new Request("http://test/api/onramp/orders", json({ quoteId })));
const getOrder = (id: string) => orderRoute.GET(new Request(`http://test/api/onramp/orders/${id}`), { params: Promise.resolve({ id }) });
/** Distinct contract address per test, so the per-wallet cooldown never leaks across tests. */
const wallet = () => StrKey.encodeContract(Buffer.from(Keypair.random().rawPublicKey()));

async function quoteId(destination: string, fiatAmount = 80_000) {
  const res = await quote({ country: "ID", fiatAmount, destination });
  expect(res.status).toBe(200);
  return (await res.json()).quote.id as string;
}

beforeEach(() => {
  vi.clearAllMocks();
  process.env.DEMO_FAUCET_SECRET = faucet.secret();
  delete process.env.ONRAMP_MODE;
  sendUsdc.mockResolvedValue("b".repeat(64));
});

describe("POST /api/onramp/quote", () => {
  it("returns a labelled mock quote with limits", async () => {
    const destination = wallet();
    const res = await quote({ country: "ID", currency: "IDR", fiatAmount: 80_000, destination });
    const { quote: q } = await res.json();
    expect(q).toMatchObject({ mock: true, provider: "mock", currency: "IDR", usdcAmount: 4.95, feeUsdc: 0.05, rateSource: "coingecko", destination });
    expect(q.limits).toEqual({ minUsdc: 1, maxUsdc: 10, minFiat: 16_162, maxFiat: 161_616 });
  });

  it.each([
    [{ country: "US", fiatAmount: 1, destination: "C" }],
    [{ country: "ID", fiatAmount: -5, destination: "C" }],
    [{ country: "ID", fiatAmount: 80_000 }],
  ])("rejects %j with 400", async (body) => {
    expect((await quote(body)).status).toBe(400);
  });

  it("rejects a destination that is not a Stellar address", async () => {
    const res = await quote({ country: "ID", fiatAmount: 80_000, destination: "hello" });
    expect(res.status).toBe(400);
    expect((await res.json()).code).toBe("bad_destination");
  });

  it("returns the limits when the amount is too large", async () => {
    const res = await quote({ country: "ID", fiatAmount: 5_000_000, destination: wallet() });
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ code: "above_max", limits: { maxFiat: 161_616 } });
  });

  it("returns 503 when the faucet is not configured", async () => {
    delete process.env.DEMO_FAUCET_SECRET;
    expect((await quote({ country: "ID", fiatAmount: 80_000, destination: wallet() })).status).toBe(503);
  });

  it("returns 503 in live mode with no anchor for the country", async () => {
    process.env.ONRAMP_MODE = "live";
    const res = await quote({ country: "MY", fiatAmount: 22.5, destination: wallet() });
    expect(res.status).toBe(503);
    expect((await res.json()).code).toBe("not_configured");
  });
});

describe("POST /api/onramp/orders + GET /api/onramp/orders/[id]", () => {
  it("sends the quoted testnet USDC from the faucet and the order reads back completed", async () => {
    const destination = wallet();
    const res = await order(await quoteId(destination));
    expect(res.status).toBe(200);
    const { order: o } = await res.json();
    expect(o).toMatchObject({ status: "completed", txHash: "b".repeat(64), usdcAmount: 4.95, destination, mock: true });
    expect(sendUsdc.mock.calls[0][0].publicKey()).toBe(faucet.publicKey());
    expect(sendUsdc.mock.calls[0].slice(1)).toEqual([destination, 4.95]);

    const read = await getOrder(o.id);
    expect(read.status).toBe(200);
    expect((await read.json()).order).toEqual(o);
  });

  it("rate-limits repeat orders for the same wallet", async () => {
    const destination = wallet();
    expect((await order(await quoteId(destination))).status).toBe(200);
    const again = await order(await quoteId(destination));
    expect(again.status).toBe(429);
    expect(sendUsdc).toHaveBeenCalledTimes(1);
  });

  it("says plainly when the faucet is empty, and lets the wallet retry", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const destination = wallet();
    sendUsdc.mockRejectedValueOnce(new ContractError(10, "Contract error #10"));
    const res = await order(await quoteId(destination));
    expect(res.status).toBe(503);
    const body = await res.json();
    expect(body).toMatchObject({ code: "faucet_empty", order: { status: "failed" } });
    expect((await (await getOrder(body.order.id)).json()).order.status).toBe("failed");
    expect((await order(await quoteId(destination))).status).toBe(200);
  });

  it("rejects a forged quote", async () => {
    const id = await quoteId(wallet());
    const [v, , sig] = id.split(".");
    const forged = Buffer.from(JSON.stringify({ usdcAmount: 10_000 })).toString("base64url");
    const res = await order(`${v}.${forged}.${sig}`);
    expect(res.status).toBe(400);
    expect(sendUsdc).not.toHaveBeenCalled();
  });

  it("404s an unknown order", async () => {
    expect((await getOrder("onr_0123456789abcdef")).status).toBe(404);
    expect((await getOrder("nope")).status).toBe(404);
  });
});
