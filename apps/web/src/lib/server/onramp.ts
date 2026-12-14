import "server-only";
import { createHash, createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { Horizon, Keypair, StrKey } from "@stellar/stellar-sdk";
import { countryOf, formatFiat, type Country, type CountryCode, type Currency } from "@/lib/asean";
import { publicConfig } from "@/lib/config";
import { optionalEnv } from "./env";
import { getFiatRate, type FiatRate, type RateSource } from "./fx";
import { getOnRampStore, type OnRampOrder, type OnRampStore } from "./onramp-store";
import { ContractError, sendUsdc } from "./stellar";

export type { OnRampOrder, OnRampStatus } from "./onramp-store";

// Donor top-up in local currency (on-ramp): pay in rupiah, ringgit, baht... and receive USDC in the donor wallet.
// `OnRampProvider` has one implementation today:
// - MockOnRampProvider: CLEARLY LABELLED MOCK. The local-currency payment is simulated (no real money moves); the
//   USDC leg is real testnet USDC sent from the demo faucet account (DEMO_FAUCET_SECRET), so the chain shows it.
// Real Stellar anchors (SEP-38 quotes + SEP-24 interactive deposit) plug in per country through LIVE_PROVIDERS.
// Select with ONRAMP_MODE=mock|live (default mock). Live mode with no anchor for a country fails as "not configured".
//
// Quotes are sealed with an HMAC by this server, so the order route can trust a quote without a quote table and
// without trusting the browser's numbers.

export const MOCK_PROVIDER = "mock";
/** Mock fee: 1% of the USDC amount, in the range real anchors quote for small card or bank deposits. */
export const MOCK_FEE_BPS = 100;
/** Per order, in USDC. Capped low (the same 10 USDC as the faucet) so testnet top-ups cannot drain the faucet account. */
export const MIN_USDC = 1;
export const MAX_USDC = 10;
/** A quote holds its rate this long; then the donor asks for a new one. */
export const QUOTE_TTL_MS = 2 * 60_000;

export type QuoteInput = { country: CountryCode; currency?: Currency; fiatAmount: number; destination: string };

export type OnRampLimits = { minUsdc: number; maxUsdc: number; minFiat: number; maxFiat: number };

export type OnRampQuote = {
  /** Sealed quote token; send it back to POST /api/onramp/orders. */
  id: string;
  provider: string;
  mock: boolean;
  country: CountryCode;
  currency: Currency;
  fiatAmount: number;
  /** Market local currency per USDC, before the fee. */
  rate: number;
  rateSource: RateSource;
  feeBps: number;
  feeUsdc: number;
  /** What arrives in the wallet, fee already taken out. */
  usdcAmount: number;
  destination: string;
  createdAt: string;
  expiresAt: string;
  limits: OnRampLimits;
};

export type UnsealedQuote = Omit<OnRampQuote, "id">;

export interface OnRampProvider {
  readonly name: string;
  readonly mock: boolean;
  quote(input: QuoteInput): Promise<UnsealedQuote>;
  /** Takes a quote this server issued (already unsealed and checked), takes the payment, delivers the USDC. */
  createOrder(quote: OnRampQuote): Promise<OnRampOrder>;
  getOrder(id: string): Promise<OnRampOrder | null>;
}

export type OnRampErrorCode =
  | "not_configured"
  | "unsupported_country"
  | "bad_destination"
  | "below_min"
  | "above_max"
  | "invalid_quote"
  | "quote_expired"
  | "no_account"
  | "no_trustline"
  | "faucet_empty"
  | "transfer_failed";

const STATUS: Record<OnRampErrorCode, number> = {
  not_configured: 503,
  unsupported_country: 400,
  bad_destination: 400,
  below_min: 400,
  above_max: 400,
  invalid_quote: 400,
  quote_expired: 410,
  no_account: 422,
  no_trustline: 422,
  faucet_empty: 503,
  transfer_failed: 502,
};

export class OnRampError extends Error {
  constructor(
    readonly code: OnRampErrorCode,
    message: string,
    readonly extra: { limits?: OnRampLimits; order?: OnRampOrder } = {},
  ) {
    super(message);
  }
  get status() {
    return STATUS[this.code];
  }
}

/** JSON error response for the onramp routes: `{error, code, limits?, order?}`. */
export function onRampErrorResponse(e: unknown) {
  if (e instanceof OnRampError) return Response.json({ error: e.message, code: e.code, ...e.extra }, { status: e.status });
  console.error("onramp failed", e);
  return Response.json({ error: "Top-up failed. Please try again.", code: "transfer_failed" }, { status: 502 });
}

const cents = (n: number) => Math.round(n * 100) / 100;
const roundFiat = (n: number, c: Country, dir: "up" | "down") => {
  const f = 10 ** c.fiatDecimals;
  return (dir === "up" ? Math.ceil(n * f - 1e-9) : Math.floor(n * f + 1e-9)) / f;
};

/** Local-currency bounds matching MIN_USDC..MAX_USDC delivered, at this rate and fee. */
export function limitsAt(country: Country, rate: number, feeBps: number): OnRampLimits {
  const perDelivered = rate / (1 - feeBps / 10_000);
  return {
    minUsdc: MIN_USDC,
    maxUsdc: MAX_USDC,
    minFiat: roundFiat(MIN_USDC * perDelivered, country, "up"),
    maxFiat: roundFiat(MAX_USDC * perDelivered, country, "down"),
  };
}

/** USDC delivered for a local amount: market rate, minus the fee, rounded down to cents. */
export function priceAt(fiatAmount: number, rate: number, feeBps: number) {
  const gross = fiatAmount / rate;
  const feeUsdc = cents((gross * feeBps) / 10_000);
  const usdcAmount = Math.floor((gross * (1 - feeBps / 10_000)) * 100 + 1e-9) / 100;
  return { usdcAmount, feeUsdc };
}

function countryFor(input: { country: string; currency?: string }): Country {
  const c = countryOf(input.country);
  if (!c) throw new OnRampError("unsupported_country", "Choose one of the ten ASEAN countries");
  if (input.currency && input.currency !== c.currency) {
    throw new OnRampError("unsupported_country", `${c.name.en} pays in ${c.currency}, not ${input.currency}`);
  }
  return c;
}

// --- Quote seal ---

function sealKey(): Buffer {
  const base = optionalEnv("AUTH_SECRET") ?? optionalEnv("DEMO_FAUCET_SECRET");
  if (!base) throw new OnRampError("not_configured", "Local-currency top-up is not configured on this server");
  return createHash("sha256").update(`ij-onramp-quote|${base}`).digest();
}

const b64 = (b: Buffer | string) => Buffer.from(b).toString("base64url");

export function sealQuote(q: UnsealedQuote): OnRampQuote {
  const body = b64(JSON.stringify(q));
  const sig = b64(createHmac("sha256", sealKey()).update(body).digest());
  return { ...q, id: `q1.${body}.${sig}` };
}

/** Opens a quote token this server issued; throws invalid_quote for anything else. Does not check expiry. */
export function readQuote(id: string): OnRampQuote {
  const [v, body, sig] = id.split(".");
  const bad = () => new OnRampError("invalid_quote", "This quote is not valid. Ask for a new one.");
  if (v !== "q1" || !body || !sig) throw bad();
  const want = createHmac("sha256", sealKey()).update(body).digest();
  const got = Buffer.from(sig, "base64url");
  if (got.length !== want.length || !timingSafeEqual(got, want)) throw bad();
  try {
    return { ...(JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as UnsealedQuote), id };
  } catch {
    throw bad();
  }
}

// --- MOCK: labelled everywhere it surfaces ---

export type DestinationCheck = (address: string) => Promise<void>;

/** A G-address must exist on testnet and hold a USDC trustline; a C-address (smart wallet) needs neither. */
export const checkDestinationOnHorizon: DestinationCheck = async (address) => {
  if (!address.startsWith("G")) return;
  let balances: Horizon.HorizonApi.BalanceLine[];
  try {
    ({ balances } = await new Horizon.Server(publicConfig.horizonUrl).loadAccount(address));
  } catch (e) {
    if ((e as { response?: { status?: number } })?.response?.status === 404) {
      throw new OnRampError("no_account", "This Stellar account does not exist on testnet yet. Fund it with Friendbot first.");
    }
    throw e;
  }
  const trusted = balances.some((b) => "asset_code" in b && b.asset_code === "USDC" && b.asset_issuer === publicConfig.usdcIssuer);
  if (!trusted) {
    throw new OnRampError("no_trustline", "This Stellar account has no USDC trustline yet. Add USDC (Circle testnet) in your wallet, then try again.");
  }
};

type MockDeps = {
  faucet: () => Keypair;
  rate: (currency: Currency) => Promise<FiatRate>;
  send: (from: Keypair, to: string, amount: number) => Promise<string>;
  checkDestination: DestinationCheck;
  store: () => OnRampStore;
  now: () => number;
};

const defaultMockDeps = (): MockDeps => ({
  faucet: () => {
    const secret = optionalEnv("DEMO_FAUCET_SECRET");
    if (!secret) throw new OnRampError("not_configured", "Local-currency top-up is not configured on this server");
    return Keypair.fromSecret(secret);
  },
  rate: (c) => getFiatRate(c),
  send: sendUsdc,
  checkDestination: checkDestinationOnHorizon,
  store: getOnRampStore,
  now: () => Date.now(),
});

export class MockOnRampProvider implements OnRampProvider {
  readonly name = MOCK_PROVIDER;
  readonly mock = true;
  private deps: MockDeps;
  constructor(deps: Partial<MockDeps> = {}) {
    this.deps = { ...defaultMockDeps(), ...deps };
  }

  async quote(input: QuoteInput): Promise<UnsealedQuote> {
    const country = countryFor(input);
    this.deps.faucet(); // fail early, before the donor fills in an amount, if the faucet is missing
    const fx = await this.deps.rate(country.currency);
    const limits = limitsAt(country, fx.perUsdc, MOCK_FEE_BPS);
    const fiatAmount = roundFiat(input.fiatAmount, country, "down");
    const { usdcAmount, feeUsdc } = priceAt(fiatAmount, fx.perUsdc, MOCK_FEE_BPS);
    if (usdcAmount < MIN_USDC) {
      throw new OnRampError("below_min", `The smallest top-up is ${formatFiat(limits.minFiat, country.currency)} (${MIN_USDC} USDC)`, { limits });
    }
    if (usdcAmount > MAX_USDC) {
      throw new OnRampError("above_max", `The largest test top-up is ${formatFiat(limits.maxFiat, country.currency)} (${MAX_USDC} USDC)`, { limits });
    }
    const now = this.deps.now();
    return {
      provider: this.name,
      mock: true,
      country: country.code,
      currency: country.currency,
      fiatAmount,
      rate: fx.perUsdc,
      rateSource: fx.source,
      feeBps: MOCK_FEE_BPS,
      feeUsdc,
      usdcAmount,
      destination: input.destination,
      createdAt: new Date(now).toISOString(),
      expiresAt: new Date(now + QUOTE_TTL_MS).toISOString(),
      limits,
    };
  }

  /** Simulates "payment confirmed", then sends the quoted testnet USDC from the faucet account to the wallet. */
  async createOrder(q: OnRampQuote): Promise<OnRampOrder> {
    const faucet = this.deps.faucet();
    const store = this.deps.store();
    const at = new Date(this.deps.now()).toISOString();
    const order: OnRampOrder = {
      id: `onr_${randomUUID().replace(/-/g, "").slice(0, 16)}`,
      provider: this.name,
      mock: true,
      country: q.country,
      currency: q.currency,
      fiatAmount: q.fiatAmount,
      usdcAmount: q.usdcAmount,
      rate: q.rate,
      rateSource: q.rateSource,
      fee: q.feeUsdc,
      destination: q.destination,
      status: "pending",
      txHash: null,
      error: null,
      createdAt: at,
      updatedAt: at,
    };
    await store.insert(order);
    try {
      await this.deps.checkDestination(q.destination);
      const txHash = await this.deps.send(faucet, q.destination, q.usdcAmount);
      return (await store.update(order.id, { status: "completed", txHash })) ?? { ...order, status: "completed", txHash };
    } catch (e) {
      const err = toOnRampError(e);
      const failed = (await store.update(order.id, { status: "failed", error: err.message }).catch(() => null)) ?? {
        ...order,
        status: "failed" as const,
        error: err.message,
      };
      throw new OnRampError(err.code, err.message, { order: failed });
    }
  }

  getOrder(id: string) {
    return this.deps.store().get(id);
  }
}

function toOnRampError(e: unknown): OnRampError {
  if (e instanceof OnRampError) return e;
  // USDC Stellar Asset Contract errors: #10 balance too low (the faucet), #13 trustline missing, #6 no account.
  if (e instanceof ContractError && e.code === 10) {
    console.error("onramp mock: the demo faucet is out of USDC: run pnpm --filter web faucet:refill");
    return new OnRampError("faucet_empty", "The test USDC pool is empty right now. Please try again later.");
  }
  if (e instanceof ContractError && e.code === 13) {
    return new OnRampError("no_trustline", "This Stellar account has no USDC trustline yet. Add USDC (Circle testnet) in your wallet, then try again.");
  }
  if (e instanceof ContractError && e.code === 6) {
    return new OnRampError("no_account", "This Stellar account does not exist on testnet yet. Fund it with Friendbot first.");
  }
  console.error("onramp mock transfer failed", e);
  return new OnRampError("transfer_failed", "Sending test USDC failed. Please try again.");
}

// --- Provider selection ---

/**
 * Live anchors by country, added one by one as they are integrated (SEP-10 auth, SEP-38 quote, SEP-24 interactive
 * deposit, then polling the SEP-24 transaction). Empty today: no ASEAN anchor is wired up yet.
 */
export const LIVE_PROVIDERS: Partial<Record<CountryCode, () => OnRampProvider>> = {};

export const onRampMode = (): "mock" | "live" => (optionalEnv("ONRAMP_MODE") === "live" ? "live" : "mock");

export function getOnRampProvider(country: CountryCode): OnRampProvider {
  const c = countryFor({ country });
  if (onRampMode() === "mock") return new MockOnRampProvider();
  const make = LIVE_PROVIDERS[c.code];
  if (!make) throw new OnRampError("not_configured", `Local-currency top-up is not configured for ${c.name.en} yet (ONRAMP_MODE=live, no anchor)`);
  return make();
}

const providerByName = (name: string, country: CountryCode): OnRampProvider | null => {
  if (name === MOCK_PROVIDER) return new MockOnRampProvider();
  const p = LIVE_PROVIDERS[country]?.();
  return p && p.name === name ? p : null;
};

// --- What the routes call ---

export async function getQuote(input: QuoteInput): Promise<OnRampQuote> {
  if (!StrKey.isValidContract(input.destination) && !StrKey.isValidEd25519PublicKey(input.destination)) {
    throw new OnRampError("bad_destination", "Send a Stellar G- or C-address");
  }
  return sealQuote(await getOnRampProvider(input.country).quote(input));
}

/** Unseals the quote, checks it has not expired, and places the order with the provider that quoted it. */
export async function placeOrder(quoteId: string, now = Date.now()): Promise<OnRampOrder> {
  const q = readQuote(quoteId);
  if (Date.parse(q.expiresAt) <= now) throw new OnRampError("quote_expired", "This quote has expired. Ask for a new one.");
  const provider = providerByName(q.provider, q.country);
  if (!provider) throw new OnRampError("not_configured", "The provider for this quote is no longer configured");
  return provider.createOrder(q);
}

export async function getOrder(id: string): Promise<OnRampOrder | null> {
  const stored = await getOnRampStore().get(id);
  if (!stored || stored.status !== "pending" || stored.mock) return stored;
  // A live anchor's deposit settles later: ask it for the latest state.
  return (await providerByName(stored.provider, stored.country)?.getOrder(id)) ?? stored;
}
