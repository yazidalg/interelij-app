import { describe, expect, it } from "vitest";
import { usdcToUnits } from "./donate-call";

describe("usdcToUnits", () => {
  it("converts USDC to 7-decimal stroops exactly", () => {
    expect(usdcToUnits(1)).toBe(BigInt(10_000_000));
    expect(usdcToUnits(2.5)).toBe(BigInt(25_000_000));
    expect(usdcToUnits(0.1 + 0.2)).toBe(BigInt(3_000_000));
    expect(usdcToUnits(12.3456789)).toBe(BigInt(123_456_789));
  });
});
