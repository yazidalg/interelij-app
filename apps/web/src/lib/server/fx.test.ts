import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const ok = (body: unknown) => new Response(JSON.stringify(body), { status: 200 });
const coingecko = (idr: unknown) => ok({ "usd-coin": { idr, last_updated_at: 1_797_190_836 } });
const erApi = (idr: unknown) => ok({ result: "success", rates: { IDR: idr }, time_last_update_unix: 1_797_120_152 });

describe("getIdrRate", () => {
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

  const load = async () => (await import("./fx")).getIdrRate;

  it("uses CoinGecko's USDC/IDR when it answers", async () => {
    fetchMock.mockResolvedValueOnce(coingecko(18_401.96));
    const r = await (await load())();
    expect(r).toMatchObject({ idrPerUsdc: 18_401.96, source: "coingecko" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("falls back to open.er-api's USD/IDR, then to the indicative rate", async () => {
    fetchMock.mockRejectedValueOnce(new Error("timeout")).mockResolvedValueOnce(erApi(18_408.23));
    expect(await (await load())()).toMatchObject({ idrPerUsdc: 18_408.23, source: "er-api" });

    vi.resetModules();
    fetchMock.mockReset().mockResolvedValue(new Response("down", { status: 503 }));
    expect(await (await load())()).toMatchObject({ idrPerUsdc: 16_300, source: "indicative" });
  });

  it("rejects implausible numbers instead of pricing a program with them", async () => {
    fetchMock.mockResolvedValueOnce(coingecko(0)).mockResolvedValueOnce(erApi("18408"));
    expect((await (await load())()).source).toBe("indicative");
  });

  it("caches a live reading for 5 minutes", async () => {
    fetchMock.mockImplementation(async () => coingecko(18_000));
    const getIdrRate = await load();
    await getIdrRate(0);
    await getIdrRate(4 * 60_000);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await getIdrRate(6 * 60_000);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
