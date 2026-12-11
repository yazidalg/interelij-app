import "server-only";
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { Keypair, StrKey, WebAuth } from "@stellar/stellar-sdk";
import { publicConfig } from "@/lib/config";
import { isTestEnv, serverEnv } from "./env";
import { StageError } from "./stages";

// Steward sign-in, SEP-10 style: the server builds a challenge transaction (signed by its auth key, never
// submitted), the steward signs it in Freighter, and the server checks both signatures and the time bound.
// It then sets an HMAC-signed, HttpOnly session cookie holding the steward's address. Routes check that
// address against the program's stewards. Donors never sign in: they act through their passkey wallet.

export const SESSION_COOKIE = "ij_session";
export const CHALLENGE_TTL_SECONDS = 300;
const SESSION_TTL_SECONDS = 12 * 60 * 60;

/** Server auth key: signs challenges and (hashed) keys the session HMAC. Server-only, never funded. */
function authKeypair(): Keypair {
  if (!process.env.AUTH_SECRET && isTestEnv()) return Keypair.fromRawEd25519Seed(createHash("sha256").update("test-auth").digest());
  return Keypair.fromSecret(serverEnv("AUTH_SECRET"));
}
const hmacKey = () => createHash("sha256").update("ij-session:").update(authKeypair().rawSecretKey()).digest();
const domain = () => new URL(process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000").host;

export function buildChallenge(address: string): string {
  if (!StrKey.isValidEd25519PublicKey(address)) throw new StageError("Sign in with a Stellar G-address", 400);
  return WebAuth.buildChallengeTx(authKeypair(), address, domain(), CHALLENGE_TTL_SECONDS, publicConfig.networkPassphrase, domain());
}

/** Returns the address that signed a valid, unexpired challenge from this server. Throws otherwise. */
export function verifyChallenge(signedXdr: string): string {
  const server = authKeypair().publicKey();
  let clientAccountID: string;
  try {
    ({ clientAccountID } = WebAuth.readChallengeTx(signedXdr, server, publicConfig.networkPassphrase, domain(), domain()));
    const signers = WebAuth.verifyChallengeTxSigners(signedXdr, server, publicConfig.networkPassphrase, [clientAccountID], domain(), domain());
    if (!signers.includes(clientAccountID)) throw new Error("not signed by the account");
  } catch (e) {
    throw new StageError(`Sign-in failed: ${e instanceof Error ? e.message : "invalid challenge"}`, 403);
  }
  return clientAccountID;
}

const sign = (payload: string) => createHmac("sha256", hmacKey()).update(payload).digest("base64url");

export function createSessionCookie(address: string, now = Date.now()): string {
  const exp = Math.floor(now / 1000) + SESSION_TTL_SECONDS;
  const value = `${address}.${exp}.${sign(`${address}.${exp}`)}`;
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  return `${SESSION_COOKIE}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_TTL_SECONDS}${secure}`;
}

export const clearSessionCookie = () => `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`;

/** The signed-in steward's address from the request cookie, or null. */
export function sessionAddress(request: Request, now = Date.now()): string | null {
  const raw = request.headers
    .get("cookie")
    ?.split(";")
    .map((c) => c.trim())
    .find((c) => c.startsWith(`${SESSION_COOKIE}=`))
    ?.slice(SESSION_COOKIE.length + 1);
  const [address, exp, mac] = raw?.split(".") ?? [];
  if (!address || !exp || !mac) return null;
  const want = Buffer.from(sign(`${address}.${exp}`));
  const got = Buffer.from(mac);
  if (want.length !== got.length || !timingSafeEqual(want, got)) return null;
  if (Number(exp) * 1000 <= now || !StrKey.isValidEd25519PublicKey(address)) return null;
  return address;
}

/** 401 without a session. */
export function requireSession(request: Request): string {
  const address = sessionAddress(request);
  if (!address) throw new StageError("Sign in as a steward first", 401);
  return address;
}
