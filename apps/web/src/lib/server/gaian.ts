import "server-only";
import { createHmac, randomUUID } from "node:crypto";
import { Asset, Horizon, Keypair, Memo, Operation, TransactionBuilder } from "@stellar/stellar-sdk";
import { countryForCurrency, countryOf, type Currency } from "@/lib/asean";
import { publicConfig } from "@/lib/config";
import { optionalEnv, serverEnv } from "./env";
import { getFiatRate } from "./fx";

// USDC (Stellar) to local currency payout. `GaianClient` has two implementations:
// - HttpGaianClient: Gaian API v2 (HMAC-signed, chainId 148), for the countries Gaian pays out in (GAIAN_COUNTRIES).
//   The sandbox returned 500 on every call in spike 06, so it is not the default.
// - MockGaianClient: CLEARLY LABELLED MOCK. Quote and local currency settlement are simulated at the market rate
//   (getFiatRate) minus a fee; the USDC leg is real (the payout account sends testnet USDC to a stand-in deposit
//   account), so the chain shows the transfer.
// Select with GAIAN_MODE=live|mock (default mock). Countries Gaian does not serve always use the mock.

/** Gaian's QR payout corridors: QRIS (Indonesia) and VietQR (Vietnam), the two spike 06 targeted. */
export const GAIAN_COUNTRIES = ["ID", "VN"] as const;

export type GaianQuote = { quoteId: string; fiatAmount: number; fiatCurrency: string; settlementUsdc: number; exchangeRate: number; expiresAt: string };
export type GaianOrder = { orderId: string; encodedTransaction: string; depositAddress: string; settlementUsdc: number };
export type GaianStatus = { status: string; terminal: boolean; ok: boolean; fiatAmount?: number; fiatCurrency?: string; exchangeRate?: number };

export interface GaianClient {
  readonly mock: boolean;
  quote(input: { qrString: string; fiatAmount: number; country: string; fromAddress: string }): Promise<GaianQuote>;
  placeOrder(quoteId: string): Promise<GaianOrder>;
  verify(orderId: string, txHash: string): Promise<void>;
  status(orderId: string): Promise<GaianStatus>;
}

const TERMINAL_OK = ["completed", "success"];
const TERMINAL_FAIL = ["failed", "refunded", "expired", "cancelled"];
const classify = (status: string) => ({ terminal: [...TERMINAL_OK, ...TERMINAL_FAIL].includes(status), ok: TERMINAL_OK.includes(status) });

// --- Live: Gaian API v2 ---

/** Top-level keys sorted, compact. The gateway canonicalizes the same way before verifying. */
export const canonicalBody = (p?: Record<string, unknown>) =>
  p ? JSON.stringify(Object.fromEntries(Object.keys(p).sort().map((k) => [k, p[k]]))) : "";

/** base64url(HMAC_SHA256(secret, key+method+path+query+body+ts)) with the "=" padding kept. */
export function gaianSignature(secret: string, apiKey: string, method: string, path: string, query: string, body: string, ts: string) {
  return createHmac("sha256", secret).update(apiKey + method + path + query + body + ts).digest("base64").replace(/\+/g, "-").replace(/\//g, "_");
}

export class GaianError extends Error {}

export class HttpGaianClient implements GaianClient {
  readonly mock = false;
  constructor(
    private cfg = { url: serverEnv("GAIAN_API_URL"), key: serverEnv("GAIAN_API_KEY"), secret: serverEnv("GAIAN_API_SECRET"), userId: serverEnv("GAIAN_USER_ID") },
  ) {}

  private async call<T>(method: "GET" | "POST", path: string, body?: Record<string, unknown>, query = ""): Promise<T> {
    const ts = Math.floor(Date.now() / 1000).toString();
    const raw = canonicalBody(body);
    const res = await fetch(this.cfg.url + path + (query ? `?${query}` : ""), {
      method,
      headers: {
        "content-type": "application/json",
        "X-Gaian-Key": this.cfg.key,
        "X-Gaian-Signature": gaianSignature(this.cfg.secret, this.cfg.key, method, path, query, raw, ts),
        "X-Gaian-Timestamp": ts,
        // Required in practice although the docs call it optional (spike 06).
        "X-Request-ID": randomUUID(),
      },
      body: raw || undefined,
      cache: "no-store",
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok || json.success === false) throw new GaianError(`Gaian ${method} ${path} ${res.status}: ${JSON.stringify(json).slice(0, 300)}`);
    return json.data as T;
  }

  async quote(input: { qrString: string; fiatAmount: number; country: string; fromAddress: string }) {
    const d = await this.call<{ quoteId: string; fiatAmount: number; fiatCurrency: string; settlementAmount: string | number; exchangeRate?: string | number; expiresAt: string }>(
      "POST",
      "/api/v2/quote",
      { qrString: input.qrString, amount: input.fiatAmount, country: input.country, chainId: 148, settlementCurrency: "USDC", userId: this.cfg.userId, fromAddress: input.fromAddress },
    );
    const settlementUsdc = Number(d.settlementAmount);
    return { quoteId: d.quoteId, fiatAmount: d.fiatAmount, fiatCurrency: d.fiatCurrency, settlementUsdc, exchangeRate: Number(d.exchangeRate ?? d.fiatAmount / settlementUsdc), expiresAt: d.expiresAt };
  }

  async placeOrder(quoteId: string) {
    const d = await this.call<{ orderId: string; encodedTransaction: string; depositAddress: string; settlementAmount: string | number }>("POST", "/api/v2/orders", { quoteId });
    return { orderId: d.orderId, encodedTransaction: d.encodedTransaction, depositAddress: d.depositAddress, settlementUsdc: Number(d.settlementAmount) };
  }

  async verify(orderId: string, txHash: string) {
    await this.call("POST", `/api/v2/orders/${orderId}/verify`, { transactionHash: txHash });
  }

  async status(orderId: string) {
    const d = await this.call<{ statusLabel: string; fiatAmount?: number; fiatCurrency?: string; exchangeRate?: string }>("GET", `/api/v2/orders/${orderId}`);
    return { status: d.statusLabel, ...classify(d.statusLabel), fiatAmount: d.fiatAmount, fiatCurrency: d.fiatCurrency, exchangeRate: d.exchangeRate ? Number(d.exchangeRate) : undefined };
  }
}

// --- MOCK: labelled everywhere it surfaces ---

export const MOCK_FEE_BPS = 50; // 0.5%, close to Gaian's quoted protocol fee range
const MOCK_SETTLE_MS = 15_000;

/** Market rate, local currency per USDC. */
type RateOf = (currency: Currency) => Promise<number>;
const marketRate: RateOf = async (currency) => (await getFiatRate(currency)).perUsdc;

export class MockGaianClient implements GaianClient {
  readonly mock = true;
  constructor(
    private depositAddress: string,
    private rateOf: RateOf = marketRate,
    private now = () => Date.now(),
  ) {}

  /** Quotes in the country's currency (Indonesia, so rupiah, when none is given). */
  async quote(input: { fiatAmount: number; country?: string }) {
    const currency = (countryOf(input.country ?? "ID") ?? countryOf("ID")!).currency;
    const rate = (await this.rateOf(currency)) * (1 - MOCK_FEE_BPS / 10_000);
    const settlementUsdc = Math.ceil((input.fiatAmount / rate) * 100) / 100;
    return {
      quoteId: `mockq_${this.now()}_${input.fiatAmount}_${currency}`,
      fiatAmount: input.fiatAmount,
      fiatCurrency: currency,
      settlementUsdc,
      exchangeRate: rate,
      expiresAt: new Date(this.now() + 120_000).toISOString(),
    };
  }

  /** Builds a real testnet USDC payment from the payout account to the stand-in deposit account. */
  async placeOrder(quoteId: string, fromAddress = serverEnv("PAYOUT_ACCOUNT_PUBLIC_KEY")) {
    const [, , fiat, currency = "IDR"] = quoteId.split("_");
    const { settlementUsdc } = await this.quote({ fiatAmount: Number(fiat), country: countryForCurrency(currency)?.code });
    const orderId = `mock_${this.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const horizon = new Horizon.Server(publicConfig.horizonUrl);
    const tx = new TransactionBuilder(await horizon.loadAccount(fromAddress), { fee: "1000", networkPassphrase: publicConfig.networkPassphrase })
      .setTimeout(300)
      .addMemo(Memo.text(orderId.slice(0, 28)))
      .addOperation(
        Operation.payment({ destination: this.depositAddress, asset: new Asset("USDC", publicConfig.usdcIssuer), amount: settlementUsdc.toFixed(7) }),
      )
      .build();
    return { orderId, encodedTransaction: tx.toXdr(), depositAddress: this.depositAddress, settlementUsdc };
  }

  async verify() {}

  async status(orderId: string) {
    const created = Number(orderId.split("_")[1]);
    const status = this.now() - created < MOCK_SETTLE_MS ? "processing" : "completed";
    return { status, ...classify(status) };
  }
}

/** The live Gaian client for countries it serves when GAIAN_MODE=live; the labelled mock otherwise (or when asked). */
export function getGaianClient(country = "ID", mock = false): GaianClient {
  if (!mock && optionalEnv("GAIAN_MODE") === "live" && (GAIAN_COUNTRIES as readonly string[]).includes(country)) return new HttpGaianClient();
  const deposit = optionalEnv("GAIAN_MOCK_DEPOSIT_ADDRESS") ?? Keypair.fromSecret(serverEnv("DEMO_FAUCET_SECRET")).publicKey();
  return new MockGaianClient(deposit);
}
