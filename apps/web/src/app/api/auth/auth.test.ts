import { Keypair, Networks, TransactionBuilder } from "@stellar/stellar-sdk";
import { afterEach, describe, expect, it, vi } from "vitest";
import { POST as challenge } from "./challenge/route";
import { POST as logout } from "./logout/route";
import { GET as session } from "./session/route";
import { POST as verify } from "./verify/route";
import { CHALLENGE_TTL_SECONDS, SESSION_COOKIE, createSessionCookie, sessionAddress } from "@/lib/server/auth";

const json = (body: unknown, cookie?: string) =>
  new Request("http://test", { method: "POST", body: JSON.stringify(body), headers: cookie ? { cookie } : {} });

/** What Freighter does with the challenge: sign it with the steward's key. */
async function signIn(k: Keypair, signer: Keypair = k) {
  const { transaction } = await (await challenge(json({ address: k.publicKey() }))).json();
  const tx = TransactionBuilder.fromXdr(transaction, Networks.TESTNET);
  tx.sign(signer);
  return verify(json({ transaction: tx.toXdr() }));
}
const cookieFrom = (res: Response) => res.headers.get("set-cookie")!.split(";")[0];

afterEach(() => vi.useRealTimers());

describe("steward sign-in (SEP-10 style)", () => {
  it("signs in with a Freighter-signed challenge and sets an HttpOnly session cookie", async () => {
    const k = Keypair.random();
    const res = await signIn(k);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ address: k.publicKey() });
    const setCookie = res.headers.get("set-cookie")!;
    expect(setCookie).toMatch(new RegExp(`^${SESSION_COOKIE}=`));
    expect(setCookie).toContain("HttpOnly");
    expect(setCookie).toContain("SameSite=Lax");

    const me = await (await session(new Request("http://test", { headers: { cookie: cookieFrom(res) } }))).json();
    expect(me).toEqual({ address: k.publicKey() });
  });

  it("the challenge is a never-submittable tx: sequence 0, server-signed, short time bound", async () => {
    const k = Keypair.random();
    const { transaction } = await (await challenge(json({ address: k.publicKey() }))).json();
    const tx = TransactionBuilder.fromXdr(transaction, Networks.TESTNET);
    expect("sequence" in tx && tx.sequence).toBe("0");
    expect(tx.signatures).toHaveLength(1);
    const tb = "timeBounds" in tx ? tx.timeBounds! : { minTime: "0", maxTime: "0" };
    expect(Number(tb.maxTime) - Number(tb.minTime)).toBe(CHALLENGE_TTL_SECONDS);
  });

  it("rejects a challenge signed by a different key", async () => {
    const res = await signIn(Keypair.random(), Keypair.random());
    expect(res.status).toBe(403);
    expect(res.headers.get("set-cookie")).toBeNull();
  });

  it("rejects an expired challenge", async () => {
    const k = Keypair.random();
    const { transaction } = await (await challenge(json({ address: k.publicKey() }))).json();
    const tx = TransactionBuilder.fromXdr(transaction, Networks.TESTNET);
    tx.sign(k);
    // The SDK allows 5 minutes of clock skew past the time bound, so go past both.
    vi.useFakeTimers({ now: Date.now() + (CHALLENGE_TTL_SECONDS + 5 * 60 + 60) * 1000 });
    expect((await verify(json({ transaction: tx.toXdr() }))).status).toBe(403);
  });

  it("rejects a bad address and a missing transaction", async () => {
    expect((await challenge(json({ address: "nope" }))).status).toBe(400);
    expect((await verify(json({}))).status).toBe(400);
  });
});

describe("session cookie", () => {
  const address = Keypair.random().publicKey();
  const withCookie = (c: string) => new Request("http://test", { headers: { cookie: `other=1; ${c}` } });

  it("reads back the address among other cookies", () => {
    expect(sessionAddress(withCookie(createSessionCookie(address).split(";")[0]))).toBe(address);
  });

  it("rejects a tampered address or signature", () => {
    const [, value] = createSessionCookie(address).split(";")[0].split("=");
    const [, exp, mac] = value.split(".");
    const other = Keypair.random().publicKey();
    expect(sessionAddress(withCookie(`${SESSION_COOKIE}=${other}.${exp}.${mac}`))).toBeNull();
    expect(sessionAddress(withCookie(`${SESSION_COOKIE}=${address}.${exp}.${mac.slice(0, -2)}xx`))).toBeNull();
    expect(sessionAddress(withCookie(`${SESSION_COOKIE}=${address}.${Number(exp) + 999}.${mac}`))).toBeNull();
  });

  it("expires", () => {
    const c = createSessionCookie(address, Date.now() - 13 * 3600_000).split(";")[0];
    expect(sessionAddress(withCookie(c))).toBeNull();
  });

  it("logout clears it", async () => {
    const res = await logout();
    expect(res.headers.get("set-cookie")).toMatch(new RegExp(`^${SESSION_COOKIE}=; .*Max-Age=0`));
  });
});
