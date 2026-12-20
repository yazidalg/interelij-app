import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, rmSync } from "node:fs";
import path from "node:path";
import { Asset, BASE_FEE, Horizon, Keypair, Networks, Operation, TransactionBuilder, hash } from "@stellar/stellar-sdk";
import type { BrowserContext, Page, TestInfo } from "@playwright/test";

export const WEB_DIR = path.resolve(__dirname, "..");
export const SCREENSHOTS = path.join(WEB_DIR, "e2e", "screenshots");

export const env: Record<string, string> = Object.fromEntries(
  readFileSync(path.join(WEB_DIR, ".env.local"), "utf8")
    .split("\n")
    .map((l) => l.match(/^([A-Z0-9_]+)=(.*)$/))
    .filter((m): m is RegExpMatchArray => !!m)
    .map((m) => [m[1], m[2].replace(/^"|"$/g, "")]),
);

export type Seed = {
  app: string;
  program: { id: string; url: string; escrow: string };
  stewards: { steward: number; publicKey: string; secret: string }[];
  donors: { account: string; receiptCode: string; leafIndex: number; secret: string }[];
};

/** Seeds a fresh program through the app's own API (scripts/seed.mjs) and returns its keys and codes. */
export function seedProgram(baseURL: string, project: string, donors = 3): Seed {
  const out = `e2e-${project}.json`;
  execFileSync("node", ["scripts/seed.mjs", baseURL], {
    cwd: WEB_DIR,
    stdio: "inherit",
    env: { ...process.env, SEED_DONORS: String(donors), SEED_OUT: out, SEED_PROGRAM_NAME: `E2E ${project} ${new Date().toISOString().slice(0, 16)}` },
  });
  return JSON.parse(readFileSync(path.join(WEB_DIR, ".data", out), "utf8"));
}

/** Signs in as a steward over HTTP (SEP-10 challenge signed here) and returns the session cookie value. */
export async function apiSignIn(baseURL: string, secret: string): Promise<string> {
  const k = Keypair.fromSecret(secret);
  const ch = await (await fetch(`${baseURL}/api/auth/challenge`, { method: "POST", body: JSON.stringify({ address: k.publicKey() }) })).json();
  const tx = TransactionBuilder.fromXdr(ch.transaction, Networks.TESTNET);
  tx.sign(k);
  const res = await fetch(`${baseURL}/api/auth/verify`, { method: "POST", body: JSON.stringify({ transaction: tx.toXdr() }) });
  if (!res.ok) throw new Error(`sign-in failed: ${res.status}`);
  return res.headers.get("set-cookie")!.split(";")[0];
}

/** Live mode only: request stage 1 over the API, since the browser test signer never exists in production. */
export async function apiRequestStage(baseURL: string, seed: Seed, invoice: Buffer) {
  const cookie = await apiSignIn(baseURL, seed.stewards[0].secret);
  const form = new FormData();
  form.set("note", "E2E: roof materials");
  form.set("invoice", new File([new Uint8Array(invoice)], "invoice.pdf", { type: "application/pdf" }));
  const res = await fetch(`${baseURL}/api/programs/${seed.program.id}/stages/0/request`, { method: "POST", body: form, headers: { cookie } });
  if (!res.ok) throw new Error(`stage request failed: ${res.status} ${await res.text()}`);
}

/** Removes the e2e program's rows and invoices so test runs do not clutter the live database. */
export async function cleanupProgram(programId: string) {
  const url = env.NEXT_PUBLIC_SUPABASE_URL;
  const key = env.SUPABASE_SERVICE_ROLE_KEY;
  const headers = { apikey: key, Authorization: `Bearer ${key}`, "content-type": "application/json" };
  for (const table of ["objections", "payouts", "approvals", "stages", "donations"]) {
    await fetch(`${url}/rest/v1/${table}?program_id=eq.${programId}`, { method: "DELETE", headers });
  }
  await fetch(`${url}/rest/v1/programs?id=eq.${programId}`, { method: "DELETE", headers });
  const files = await (await fetch(`${url}/storage/v1/object/list/invoices`, { method: "POST", headers, body: JSON.stringify({ prefix: `${programId}/` }) })).json();
  if (Array.isArray(files) && files.length) {
    await fetch(`${url}/storage/v1/object/invoices`, {
      method: "DELETE",
      headers,
      body: JSON.stringify({ prefixes: files.map((f: { name: string }) => `${programId}/${f.name}`) }),
    });
  }
}

/** Deletes every program named "E2E ..." (only the e2e seed uses that prefix), e.g. left by a seed that failed
 *  halfway, before the test knew the program id. */
export async function cleanupE2EPrograms() {
  const url = env.NEXT_PUBLIC_SUPABASE_URL;
  const key = env.SUPABASE_SERVICE_ROLE_KEY;
  const rows = await (
    await fetch(`${url}/rest/v1/programs?select=id&name=like.E2E%20*`, { headers: { apikey: key, Authorization: `Bearer ${key}` } })
  ).json();
  for (const { id } of rows as { id: string }[]) await cleanupProgram(id);
}

/** e2e/screenshots/<project> for the local build, live-<project> for E2E_BASE_URL runs. */
export const screenshotFolder = (info: TestInfo) => `${process.env.E2E_BASE_URL ? "live-" : ""}${info.project.name}`;

/** Numbered full-page screenshot: e2e/screenshots/<project>/<NN>-<name>.png */
export function shooter(page: Page, info: TestInfo) {
  const dir = path.join(SCREENSHOTS, screenshotFolder(info));
  // Start clean so a run never mixes with an older one's files.
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  let n = 0;
  return async (name: string) => {
    n += 1;
    await page.screenshot({ path: path.join(dir, `${String(n).padStart(2, "0")}-${name}.png`), fullPage: true });
  };
}

/** Chrome DevTools virtual authenticator: a platform passkey that always verifies the user. */
export async function addVirtualAuthenticator(page: Page) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("WebAuthn.enable");
  await cdp.send("WebAuthn.addVirtualAuthenticator", {
    options: {
      protocol: "ctap2",
      transport: "internal",
      hasResidentKey: true,
      hasUserVerification: true,
      isUserVerified: true,
      automaticPresenceSimulation: true,
    },
  });
  return cdp;
}

/**
 * Steward bridge for the e2e test signer (stewardSigner in src/lib/steward-signer.ts): the page asks this Node process for the active
 * steward's address and signature, so secret keys never enter the browser. `active()` picks the steward.
 */
export async function installStewardBridge(context: BrowserContext, active: () => Keypair) {
  await context.exposeFunction("__e2eStewardAddress", async () => active().publicKey());
  await context.exposeFunction("__e2eStewardSign", async (xdr: string) => {
    const tx = TransactionBuilder.fromXdr(xdr, Networks.TESTNET);
    tx.sign(active());
    return tx.toXdr();
  });
  // Version 2 approvals: what Freighter's signAuthEntry does (sign the SHA-256 of the preimage), base64.
  await context.exposeFunction("__e2eStewardSignAuthEntry", async (preimage: string) =>
    Buffer.from(active().sign(hash(Buffer.from(preimage, "base64")))).toString("base64"),
  );
}

/**
 * Donor side of the e2e test signer (walletSigner in src/lib/steward-signer.ts): a separate bridge from the
 * stewards', so a donor test can never sign with a steward key.
 */
export async function installDonorBridge(context: BrowserContext, donor: Keypair) {
  await context.exposeFunction("__e2eDonorAddress", async () => donor.publicKey());
  await context.exposeFunction("__e2eDonorSign", async (xdr: string) => {
    const tx = TransactionBuilder.fromXdr(xdr, Networks.TESTNET);
    tx.sign(donor);
    return tx.toXdr();
  });
}

/**
 * A fresh testnet donor account as a Freighter user would have it: XLM from Friendbot and a USDC trustline
 * (the issuer from .env.local). It holds no USDC yet; the test gets it from the app's faucet button.
 */
export async function createTrustingDonor(): Promise<Keypair> {
  const donor = Keypair.random();
  const res = await fetch(`https://friendbot.stellar.org/?addr=${donor.publicKey()}`);
  if (!res.ok) throw new Error(`friendbot failed: ${res.status}`);
  const horizon = new Horizon.Server(env.NEXT_PUBLIC_STELLAR_HORIZON_URL ?? "https://horizon-testnet.stellar.org");
  const trust = new TransactionBuilder(await horizon.loadAccount(donor.publicKey()), { fee: BASE_FEE, networkPassphrase: Networks.TESTNET })
    .setTimeout(60)
    .addOperation(Operation.changeTrust({ asset: new Asset("USDC", env.NEXT_PUBLIC_USDC_ISSUER) }))
    .build();
  trust.sign(donor);
  await horizon.submitTransaction(trust);
  return donor;
}

/** A tiny but valid PDF used as the invoice. */
export const INVOICE_PDF = Buffer.from(
  "%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj 2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj " +
    "3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 300 200]>>endobj\ntrailer<</Root 1 0 R>>\n",
);
