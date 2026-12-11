import { createHmac } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { HttpGaianClient, MOCK_FEE_BPS, MockGaianClient, canonicalBody, gaianSignature } from "./gaian";

describe("Gaian v2 request signing", () => {
  it("sorts top-level keys and serializes compactly", () => {
    expect(canonicalBody({ userId: "u", amount: 250000, chainId: 148, nested: { b: 1, a: 2 } })).toBe(
      '{"amount":250000,"chainId":148,"nested":{"b":1,"a":2},"userId":"u"}',
    );
    expect(canonicalBody()).toBe("");
  });

  it("is base64url HMAC-SHA256 over key+method+path+query+body+ts, keeping '=' padding", () => {
    const sig = gaianSignature("secret", "gaian_pub", "GET", "/api/v2/exchange-rate", "country=ID", "", "1796970000");
    const expected = createHmac("sha256", "secret").update("gaian_pubGET/api/v2/exchange-ratecountry=ID1796970000").digest("base64");
    expect(sig).toBe(expected.replace(/\+/g, "-").replace(/\//g, "_"));
    expect(sig.endsWith("=")).toBe(true); // 32-byte digest always pads
    expect(sig).not.toMatch(/[+/]/);
  });
});

describe("HttpGaianClient", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("sends signed headers incl. X-Request-ID and the same canonical body it signed", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ success: true, data: { quoteId: "qt_1", fiatAmount: 81500, fiatCurrency: "IDR", settlementAmount: "5.03", expiresAt: "x" } })),
    );
    vi.stubGlobal("fetch", fetchMock);
    const client = new HttpGaianClient({ url: "https://sandbox.gaian.network", key: "gaian_pub", secret: "s3cret", userId: "usr_1" });
    const q = await client.quote({ qrString: "QR", fiatAmount: 81500, country: "ID", fromAddress: "GPAYOUT" });
    expect(q).toMatchObject({ quoteId: "qt_1", settlementUsdc: 5.03, fiatCurrency: "IDR" });

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://sandbox.gaian.network/api/v2/quote");
    const body = init.body as string;
    expect(JSON.parse(body)).toMatchObject({ chainId: 148, settlementCurrency: "USDC", userId: "usr_1", fromAddress: "GPAYOUT", amount: 81500 });
    expect(Object.keys(JSON.parse(body))).toEqual([...Object.keys(JSON.parse(body))].sort());
    const h = init.headers as Record<string, string>;
    expect(h["X-Request-ID"]).toMatch(/^[0-9a-f-]{36}$/);
    expect(h["X-Gaian-Signature"]).toBe(gaianSignature("s3cret", "gaian_pub", "POST", "/api/v2/quote", "", body, h["X-Gaian-Timestamp"]));
  });

  it("raises on the sandbox's 500s instead of returning garbage", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ message: "code=500" }), { status: 500 })));
    const client = new HttpGaianClient({ url: "https://x", key: "k", secret: "s", userId: "u" });
    await expect(client.status("ord_1")).rejects.toThrow(/500/);
  });
});

describe("MockGaianClient (labelled mock)", () => {
  it("quotes at the indicative rate minus its fee and marks itself as a mock", async () => {
    const m = new MockGaianClient("GDEPOSIT", 16300, () => 1_000);
    expect(m.mock).toBe(true);
    const q = await m.quote({ fiatAmount: 81_500 });
    expect(q.exchangeRate).toBeCloseTo(16300 * (1 - MOCK_FEE_BPS / 10_000));
    expect(q.settlementUsdc).toBe(5.03);
    expect(q.fiatCurrency).toBe("IDR");
  });

  it("settles a processing order after a short delay", async () => {
    let now = 1_000;
    const m = new MockGaianClient("GDEPOSIT", 16300, () => now);
    expect(await m.status("mock_1000_abc")).toMatchObject({ status: "processing", terminal: false });
    now += 20_000;
    expect(await m.status("mock_1000_abc")).toMatchObject({ status: "completed", terminal: true, ok: true });
  });
});
