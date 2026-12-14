import { Keypair } from "@stellar/stellar-sdk";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { countryOf } from "@/lib/asean";
import { MemoryOnRampStore } from "./onramp-store";
import {
  MAX_USDC,
  MIN_USDC,
  MOCK_FEE_BPS,
  MockOnRampProvider,
  OnRampError,
  QUOTE_TTL_MS,
  getOnRampProvider,
  limitsAt,
  placeOrder,
  priceAt,
  readQuote,
  sealQuote,
} from "./onramp";
import { ContractError } from "./stellar";

const faucet = Keypair.random();
const wallet = "CBQSS4YPUN4ILCETRPYTMNT2DVQDZFRKPGJNO24L5VI2M765QL5QVF2U";
const T0 = Date.parse("2026-12-15T10:00:00Z");

function setup(over: Partial<ConstructorParameters<typeof MockOnRampProvider>[0]> = {}) {
  const store = new MemoryOnRampStore();
  const send = vi.fn().mockResolvedValue("a".repeat(64));
  const checkDestination = vi.fn().mockResolvedValue(undefined);
  const provider = new MockOnRampProvider({
    faucet: () => faucet,
    rate: async (currency) => ({ currency, perUsdc: currency === "MYR" ? 4.5 : 16000, source: "coingecko", at: new Date(T0).toISOString() }),
    send,
    checkDestination,
    store: () => store,
    now: () => T0,
    ...over,
  });
  return { provider, store, send, checkDestination };
}

const err = async (p: Promise<unknown>) => {
  const e = await p.then(() => null, (x: unknown) => x);
  expect(e).toBeInstanceOf(OnRampError);
  return e as OnRampError;
};

beforeEach(() => {
  process.env.DEMO_FAUCET_SECRET = faucet.secret();
  delete process.env.AUTH_SECRET;
  delete process.env.ONRAMP_MODE;
});

describe("pricing", () => {
  it("takes the 1% fee off the market rate and rounds the USDC down to cents", () => {
    expect(MOCK_FEE_BPS).toBe(100);
    expect(priceAt(80_000, 16_000, MOCK_FEE_BPS)).toEqual({ usdcAmount: 4.95, feeUsdc: 0.05 });
    expect(priceAt(22.5, 4.5, MOCK_FEE_BPS)).toEqual({ usdcAmount: 4.95, feeUsdc: 0.05 });
  });

  it("states the limits in local currency, rounded to what that currency uses", () => {
    const l = limitsAt(countryOf("ID")!, 16_000, MOCK_FEE_BPS);
    expect(l).toEqual({ minUsdc: MIN_USDC, maxUsdc: MAX_USDC, minFiat: 16_162, maxFiat: 161_616 });
    expect(priceAt(l.minFiat, 16_000, MOCK_FEE_BPS).usdcAmount).toBeGreaterThanOrEqual(MIN_USDC);
    expect(priceAt(l.maxFiat, 16_000, MOCK_FEE_BPS).usdcAmount).toBeLessThanOrEqual(MAX_USDC);
    expect(limitsAt(countryOf("MY")!, 4.5, MOCK_FEE_BPS)).toMatchObject({ minFiat: 4.55, maxFiat: 45.45 });
  });
});

describe("MockOnRampProvider.quote", () => {
  it("quotes at the live rate minus the fee and expires", async () => {
    const { provider } = setup();
    const q = await provider.quote({ country: "MY", fiatAmount: 22.5, destination: wallet });
    expect(q).toMatchObject({
      provider: "mock", mock: true, country: "MY", currency: "MYR", fiatAmount: 22.5, rate: 4.5, rateSource: "coingecko",
      feeBps: 100, feeUsdc: 0.05, usdcAmount: 4.95, destination: wallet,
    });
    expect(Date.parse(q.expiresAt) - T0).toBe(QUOTE_TTL_MS);
  });

  it("enforces the per-order limits", async () => {
    const { provider } = setup();
    expect((await err(provider.quote({ country: "ID", fiatAmount: 10_000, destination: wallet }))).code).toBe("below_min");
    const big = await err(provider.quote({ country: "ID", fiatAmount: 1_000_000, destination: wallet }));
    expect(big.code).toBe("above_max");
    expect(big.extra.limits?.maxFiat).toBe(161_616);
  });

  it("rejects a currency that is not the country's", async () => {
    const { provider } = setup();
    expect((await err(provider.quote({ country: "ID", currency: "MYR", fiatAmount: 80_000, destination: wallet }))).code).toBe("unsupported_country");
  });

  it("is not configured without the faucet key", async () => {
    delete process.env.DEMO_FAUCET_SECRET;
    const e = await err(new MockOnRampProvider().quote({ country: "ID", fiatAmount: 80_000, destination: wallet }));
    expect(e.code).toBe("not_configured");
    expect(e.status).toBe(503);
  });
});

describe("MockOnRampProvider.createOrder", () => {
  it("simulates the payment, sends testnet USDC from the faucet and completes the order", async () => {
    const { provider, store, send } = setup();
    const q = sealQuote(await provider.quote({ country: "ID", fiatAmount: 80_000, destination: wallet }));
    const order = await provider.createOrder(q);
    expect(send).toHaveBeenCalledWith(faucet, wallet, 4.95);
    expect(order).toMatchObject({ status: "completed", txHash: "a".repeat(64), usdcAmount: 4.95, fee: 0.05, fiatAmount: 80_000, currency: "IDR" });
    expect(await provider.getOrder(order.id)).toEqual(order);
    expect((await store.get(order.id))?.status).toBe("completed");
  });

  it("fails clearly for a G-address without a USDC trustline, and stores the failure", async () => {
    const g = Keypair.random().publicKey();
    const { provider, store, send } = setup({
      checkDestination: async () => {
        throw new OnRampError("no_trustline", "This Stellar account has no USDC trustline yet.");
      },
    });
    const q = sealQuote(await provider.quote({ country: "ID", fiatAmount: 80_000, destination: g }));
    const e = await err(provider.createOrder(q));
    expect(e.code).toBe("no_trustline");
    expect(e.status).toBe(422);
    expect(send).not.toHaveBeenCalled();
    expect(await store.get(e.extra.order!.id)).toMatchObject({ status: "failed", error: e.message });
  });

  it.each([
    [10, "faucet_empty", 503],
    [13, "no_trustline", 422],
  ])("maps USDC contract error #%i to %s", async (code, want, status) => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { provider } = setup({ send: vi.fn().mockRejectedValue(new ContractError(code, `Contract error #${code}`)) });
    const q = sealQuote(await provider.quote({ country: "ID", fiatAmount: 80_000, destination: wallet }));
    const e = await err(provider.createOrder(q));
    expect([e.code, e.status, e.extra.order?.status]).toEqual([want, status, "failed"]);
  });
});

describe("quote seal and placeOrder", () => {
  it("round-trips a sealed quote and rejects a tampered one", async () => {
    const { provider } = setup();
    const q = sealQuote(await provider.quote({ country: "ID", fiatAmount: 80_000, destination: wallet }));
    expect(readQuote(q.id)).toEqual(q);
    const [v, body, sig] = q.id.split(".");
    const forged = Buffer.from(JSON.stringify({ ...readQuote(q.id), id: undefined, usdcAmount: 9999 })).toString("base64url");
    expect(() => readQuote(`${v}.${forged}.${sig}`)).toThrow(/not valid/);
    expect(() => readQuote(`${v}.${body}`)).toThrow(/not valid/);
  });

  it("refuses an expired quote", async () => {
    const { provider } = setup();
    const q = sealQuote(await provider.quote({ country: "ID", fiatAmount: 80_000, destination: wallet }));
    expect((await err(placeOrder(q.id, T0 + QUOTE_TTL_MS + 1))).code).toBe("quote_expired");
  });
});

describe("ONRAMP_MODE", () => {
  it("defaults to the labelled mock", () => {
    expect(getOnRampProvider("TH").mock).toBe(true);
  });

  it("fails clearly as not configured in live mode until an anchor is added", () => {
    process.env.ONRAMP_MODE = "live";
    expect(() => getOnRampProvider("ID")).toThrow(/not configured for Indonesia/);
  });
});
