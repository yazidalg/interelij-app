import { beforeEach, describe, expect, it, vi } from "vitest";

const readContract = vi.fn();
vi.mock("./stellar", () => ({ readContract }));
const { REFLECTOR_CRYPTO_TESTNET, STALE_AFTER_SECONDS, parsePriceData, readUsdcUsd } = await import("./reflector");

// lastprice(Other("USDC")) as read from testnet on Dec 11 2026: 14 decimals, unix seconds.
const sample = { price: BigInt("100030612183839"), timestamp: BigInt(1796978700) };

beforeEach(() => {
  vi.clearAllMocks();
  delete process.env.NEXT_PUBLIC_REFLECTOR_CONTRACT_ID;
});

describe("Reflector USDC/USD", () => {
  it("scales the 14-decimal price and keeps the oracle timestamp", () => {
    const now = 1796978796 * 1000;
    expect(parsePriceData(sample, now)).toEqual({ usdcUsd: 1.00030612183839, timestamp: "2026-12-11T08:45:00.000Z", stale: false });
  });

  it("flags a reading older than three resolution periods as stale", () => {
    const now = (1796978700 + STALE_AFTER_SECONDS + 1) * 1000;
    expect(parsePriceData(sample, now)?.stale).toBe(true);
  });

  it("returns null when the oracle has no price (Option::None)", () => {
    expect(parsePriceData(undefined)).toBeNull();
  });

  it("asks the CEX/DEX testnet oracle for Other(USDC)", async () => {
    readContract.mockResolvedValue(sample);
    const r = await readUsdcUsd(1796978796 * 1000);
    expect(r).toMatchObject({ usdcUsd: 1.00030612183839, contractId: REFLECTOR_CRYPTO_TESTNET });
    const [id, method, [asset]] = readContract.mock.calls[0];
    expect([id, method]).toEqual([REFLECTOR_CRYPTO_TESTNET, "lastprice"]);
    expect(asset.toXDR("base64")).toBe("AAAAEAAAAAEAAAACAAAADwAAAAVPdGhlcgAAAAAAAA8AAAAEVVNEQw==");
  });
});
