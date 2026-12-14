import { describe, expect, it } from "vitest";
import { COUNTRIES, countryForCurrency, countryOf, fiatToUsdc, formatFiat } from "./asean";

describe("asean", () => {
  it("covers the ten ASEAN countries, each with its own currency", () => {
    expect(COUNTRIES.map((c) => c.code).sort()).toEqual(["BN", "ID", "KH", "LA", "MM", "MY", "PH", "SG", "TH", "VN"]);
    expect(new Set(COUNTRIES.map((c) => c.currency)).size).toBe(10);
    expect(countryOf("MY")?.currency).toBe("MYR");
    expect(countryForCurrency("VND")?.code).toBe("VN");
    expect(countryOf("US")).toBeNull();
  });

  it("formats money with Latin digits and the currency's usual decimals", () => {
    expect(formatFiat(16300, "IDR")).toBe("Rp 16.300");
    expect(formatFiat(4.5, "MYR")).toMatch(/^RM\s?4\.50$/);
    expect(formatFiat(25400.4, "VND")).toMatch(/25\.400/);
    // Myanmar and Cambodia would default to their own digits; the app always shows 0-9.
    for (const c of ["MMK", "KHR", "LAK", "THB"] as const) expect(formatFiat(1234, c)).toMatch(/1.?234/);
  });

  it("converts local currency to USDC in cents", () => {
    expect(fiatToUsdc(16300, 16300)).toBe(1);
    expect(fiatToUsdc(10, 4.45)).toBe(2.25);
  });
});
