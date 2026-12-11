import "server-only";
import { nativeToScVal, xdr } from "@stellar/stellar-sdk";
import { optionalEnv } from "./env";
import { readContract } from "./stellar";

// Reflector (SEP-40) on testnet. The fiat FX oracle has no IDR feed (spike 05), so the only oracle number
// we show is USDC/USD from Reflector's external CEX/DEX oracle (base USD, 14 decimals, 5 min resolution).
// Never present a rupiah rate as an oracle rate.

export const REFLECTOR_CRYPTO_TESTNET = "CCYOZJCOPG34LLQQ7N24YXBM7LL62R7ONMZ3G6WZAAYPB5OYKOMJRN63";
const DECIMALS = 14;
/** Older than 3 resolution periods counts as stale (shown, but flagged). */
export const STALE_AFTER_SECONDS = 15 * 60;

export type OracleReading = { usdcUsd: number; timestamp: string; contractId: string; stale: boolean };

const contractId = () => optionalEnv("NEXT_PUBLIC_REFLECTOR_CONTRACT_ID") ?? REFLECTOR_CRYPTO_TESTNET;

/** `Asset::Other(Symbol)` as the contract expects it. */
const otherAsset = (symbol: string) => xdr.ScVal.scvVec([nativeToScVal("Other", { type: "symbol" }), nativeToScVal(symbol, { type: "symbol" })]);

export function parsePriceData(raw: unknown, now = Date.now()) {
  if (!raw || typeof raw !== "object") return null;
  const { price, timestamp } = raw as { price: bigint; timestamp: bigint };
  const usdcUsd = Number(price) / 10 ** DECIMALS;
  const ts = Number(timestamp);
  return { usdcUsd, timestamp: new Date(ts * 1000).toISOString(), stale: now / 1000 - ts > STALE_AFTER_SECONDS };
}

/** Latest USDC/USD from Reflector, or null when the oracle has no price. */
export async function readUsdcUsd(now = Date.now()): Promise<OracleReading | null> {
  const id = contractId();
  const parsed = parsePriceData(await readContract(id, "lastprice", [otherAsset("USDC")]), now);
  return parsed && { ...parsed, contractId: id };
}
