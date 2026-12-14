import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const ok = (body: unknown) => new Response(JSON.stringify(body), { status: 200 });
const coingecko = (idr: unknown) => ok({ "usd-coin": { idr, last_updated_at: 1_797_190_836 } });
const erApi = (idr: unknown) => ok({ result: "success", rates: { IDR: idr }, time_last_update_unix: 1_797_120_152 });

describe("getFiatRate (rupiah)", () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    vi.resetModules();
    process.env.IJ_LIVE_RATE = "1";
    process.env.NEXT_PUBLIC_IDR_PER_USDC = "16300";
    fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    vi.spyOn(console, "error").mockImplementation(() => {});
  });
  afterEach(() => {
    delete process.env.IJ_LIVE_RATE;
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  const load = async () => {
    const { getFiatRate } = await import("./fx");
    return (now?: number) => getFiatRate("IDR", now);
  };

  it("uses CoinGecko's USDC/IDR when it answers", async () => {
    fetchMock.mockResolvedValueOnce(coingecko(18_401.96));
    const r = await (await load())();
    expect(r).toMatchObject({ perUsdc: 18_401.96, source: "coingecko" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("falls back to open.er-api's USD/IDR, then to the indicative rate", async () => {
    fetchMock.mockRejectedValueOnce(new Error("timeout")).mockResolvedValueOnce(erApi(18_408.23));
    expect(await (await load())()).toMatchObject({ perUsdc: 18_408.23, source: "er-api" });

    vi.resetModules();
    fetchMock.mockReset().mockResolvedValue(new Response("down", { status: 503 }));
    expect(await (await load())()).toMatchObject({ perUsdc: 16_300, source: "indicative" });
  });

  it("rejects implausible numbers instead of pricing a program with them", async () => {
    fetchMock.mockResolvedValueOnce(coingecko(0)).mockResolvedValueOnce(erApi("18408"));
    expect((await (await load())()).source).toBe("indicative");
  });

  it("caches a live reading for 5 minutes", async () => {
    fetchMock.mockImplementation(async () => coingecko(18_000));
    const getRupiahRate = await load();
    await getRupiahRate(0);
    await getRupiahRate(4 * 60_000);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await getRupiahRate(6 * 60_000);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});

describe("getFiatRate (ASEAN currencies)", () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    vi.resetModules();
    process.env.IJ_LIVE_RATE = "1";
    fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    vi.spyOn(console, "error").mockImplementation(() => {});
  });
  afterEach(() => {
    delete process.env.IJ_LIVE_RATE;
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  const load = async () => (await import("./fx")).getFiatRate;

  it("asks CoinGecko once for every currency it quotes, then serves the others from the cache", async () => {
    fetchMock.mockResolvedValueOnce(ok({ "usd-coin": { idr: 18_400, myr: 4.4, sgd: 1.33, last_updated_at: 1_797_190_836 } }));
    const getFiatRate = await load();
    expect(await getFiatRate("MYR", 0)).toMatchObject({ currency: "MYR", perUsdc: 4.4, source: "coingecko" });
    expect(await getFiatRate("SGD", 1000)).toMatchObject({ perUsdc: 1.33, source: "coingecko" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0][0])).toContain("vs_currencies=idr,myr,sgd,php,thb,vnd,mmk");
  });

  it("reads currencies CoinGecko does not quote (KHR) from open.er-api", async () => {
    fetchMock.mockResolvedValueOnce(ok({ "usd-coin": { idr: 18_400 } })).mockResolvedValueOnce(ok({ rates: { KHR: 4_010, LAK: 21_500 } }));
    const getFiatRate = await load();
    expect(await getFiatRate("KHR", 0)).toMatchObject({ perUsdc: 4_010, source: "er-api" });
    expect(await getFiatRate("LAK", 1000)).toMatchObject({ perUsdc: 21_500, source: "er-api" });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("checks each currency against its own range and falls back to its indicative rate", async () => {
    // 18,400 is a fine rupiah rate but not a ringgit one.
    fetchMock.mockResolvedValueOnce(ok({ "usd-coin": { myr: 18_400 } })).mockResolvedValueOnce(ok({ rates: { MYR: 0 } }));
    expect(await (await load())("MYR", 0)).toMatchObject({ perUsdc: 4.45, source: "indicative" });
  });
});
