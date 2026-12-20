import type { xdr } from "@stellar/stellar-sdk";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { formatAge, formatPrice } from "@/lib/price-guard";

const readContract = vi.fn();
vi.mock("./stellar", () => ({ readContract }));
const { PRICE_GUARD_TESTNET, guardPauseReason, parseGuardResult, readPriceGuard, reflectorReading } = await import("./price-guard");

const REFLECTOR = "CCYOZJCOPG34LLQQ7N24YXBM7LL62R7ONMZ3G6WZAAYPB5OYKOMJRN63";
const REDSTONE = "CBIHT4HVRIT5OMVLSXZ44J2ZAXYBDDGOSCN3LTN2DOC6SWHDS5IP6BK3";

// `check("USDC")` on the testnet guard, Dec 20 2026 (spikes/09-price-guard/check.txt), after scValToNative.
const live = {
  checked_at: BigInt(1797787841), decimals: 14, fresh_count: 2, max_depeg_bps: 200, max_spread_bps: 100, median: BigInt(99985360842654),
  readings: [
    { age: BigInt(41), available: true, contract: REFLECTOR, fresh: true, kind: ["Sep40"], max_age: BigInt(900), price: BigInt(99987246685309), timestamp: BigInt(1797787800) },
    { age: BigInt(1201), available: true, contract: REDSTONE, fresh: true, kind: ["RedStone"], max_age: BigInt(46800), price: BigInt(99983475000000), timestamp: BigInt(1797786640) },
  ],
  verdict: ["Ok"],
};

beforeEach(() => {
  vi.clearAllMocks();
  delete process.env.PRICE_GUARD_CONTRACT_ID;
});

describe("price guard", () => {
  it("parses the contract result into integer strings, names and ISO times", () => {
    const g = parseGuardResult(live, "CGUARD");
    expect(g).toMatchObject({ contractId: "CGUARD", asset: "USDC", verdict: "ok", median: "99985360842654", decimals: 14, freshCount: 2 });
    expect(g.checkedAt).toBe("2026-12-20T17:30:41.000Z");
    expect(g.sources).toEqual([
      { name: "Reflector", contractId: REFLECTOR, available: true, price: "99987246685309", timestamp: "2026-12-20T17:30:00.000Z", ageSeconds: 41, maxAgeSeconds: 900, fresh: true },
      { name: "RedStone", contractId: REDSTONE, available: true, price: "99983475000000", timestamp: "2026-12-20T17:10:40.000Z", ageSeconds: 1201, maxAgeSeconds: 46800, fresh: true },
    ]);
    expect(JSON.parse(JSON.stringify(g))).toEqual(g);
  });

  it("maps every verdict and rejects an unknown one", () => {
    for (const [raw, v] of [["TooFewFresh", "too_few_fresh"], ["Disagree", "disagree"], ["OffPeg", "off_peg"]])
      expect(parseGuardResult({ ...live, verdict: [raw] }, "C").verdict).toBe(v);
    expect(() => parseGuardResult({ ...live, verdict: ["Maybe"] }, "C")).toThrow(/Unexpected/);
    expect(() => parseGuardResult(undefined, "C")).toThrow(/Unexpected/);
  });

  it("gives no timestamp for an unavailable source", () => {
    const g = parseGuardResult({ ...live, readings: [{ ...live.readings[1], available: false, fresh: false, price: BigInt(0), timestamp: BigInt(0) }] }, "C");
    expect(g.sources[0]).toMatchObject({ available: false, timestamp: null, price: "0" });
  });

  it("simulates check(\"USDC\") on the deployed guard", async () => {
    readContract.mockResolvedValue(live);
    const g = await readPriceGuard();
    const [id, method, [arg]] = readContract.mock.calls[0] as [string, string, xdr.ScVal[]];
    expect([id, method]).toEqual([PRICE_GUARD_TESTNET, "check"]);
    // ScVal String("USDC") (type 14), not a Symbol: the contract takes a soroban String.
    expect(arg.toXDR("base64")).toBe("AAAADgAAAARVU0RD");
    expect(g.contractId).toBe(PRICE_GUARD_TESTNET);
  });

  it("uses PRICE_GUARD_CONTRACT_ID when set", async () => {
    process.env.PRICE_GUARD_CONTRACT_ID = "COTHER";
    readContract.mockResolvedValue(live);
    expect((await readPriceGuard()).contractId).toBe("COTHER");
  });

  it("passes only an ok verdict; anything else, or no result, pauses with the reason", () => {
    const ok = parseGuardResult(live, "C");
    expect(guardPauseReason(ok)).toBeNull();
    expect(guardPauseReason(null)).toMatch(/could not be read/);
    const stale = parseGuardResult(
      { ...live, verdict: ["TooFewFresh"], fresh_count: 1, readings: [live.readings[0], { ...live.readings[1], fresh: false, max_age: BigInt(900) }] },
      "C",
    );
    expect(guardPauseReason(stale)).toBe(
      "Payout paused by the price guard: only 1 fresh oracle reading, 2 needed (Reflector 0.9998 (41 s old, fresh); RedStone 0.9998 (20 min old, stale, limit 15 min)).",
    );
    const gone = parseGuardResult({ ...live, verdict: ["TooFewFresh"], fresh_count: 0, readings: [{ ...live.readings[0], available: false }] }, "C");
    expect(guardPauseReason(gone)).toMatch(/only 0 fresh oracle readings, 2 needed \(Reflector unavailable\)/);
  });

  it("keeps Reflector's reading for the payout's original oracle fields", () => {
    expect(reflectorReading(parseGuardResult(live, "C"))).toEqual({
      usdcUsd: 0.99987246, timestamp: "2026-12-20T17:30:00.000Z", contractId: REFLECTOR, stale: false,
    });
    expect(reflectorReading(null)).toBeNull();
  });

  it("formats integer prices without floats, and ages", () => {
    expect(formatPrice("99985360842654", 14)).toBe("0.9998");
    expect(formatPrice("100000000000000", 14, 2)).toBe("1.00");
    expect(formatPrice("99983475", 8, 8)).toBe("0.99983475");
    expect(formatPrice("5", 0, 0)).toBe("5");
    expect(formatAge(41)).toBe("41 s");
    expect(formatAge(1201)).toBe("20 min");
    expect(formatAge(46_800)).toBe("13 h");
    expect(formatAge(50_000)).toBe("13.8 h");
  });
});
