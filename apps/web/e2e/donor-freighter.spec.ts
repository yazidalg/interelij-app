import { mkdirSync, rmSync } from "node:fs";
import path from "node:path";
import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import type { Keypair } from "@stellar/stellar-sdk";
import { SCREENSHOTS, cleanupProgram, createTrustingDonor, installDonorBridge, seedProgram, type Seed } from "./helpers";

// Donor option 2 on real testnet: a donor pays from their own Stellar account (Freighter) instead of a passkey
// wallet. The e2e build's test signer stands in for Freighter through the donor bridge, with a fresh donor key
// that has XLM (Friendbot) and a USDC trustline; it never sees a steward key. Local e2e build only: production
// has no test signer.

const LIVE = !!process.env.E2E_BASE_URL;
test.describe.configure({ mode: "serial" });
test.skip(LIVE, "The test signer is never available in production; the Freighter donor path runs against the local build.");

let context: BrowserContext;
let page: Page;
let seed: Seed;
let donor: Keypair;
let shot: (name: string) => Promise<void>;

test.beforeAll(async ({ browser }, info) => {
  const base = info.project.use.baseURL!;
  // No seeded donations needed: this spec only donates.
  seed = seedProgram(base, `${info.project.name}-freighter`, 0);
  donor = await createTrustingDonor();
  const u = info.project.use;
  context = await browser.newContext({
    baseURL: base,
    viewport: u.viewport,
    userAgent: u.userAgent,
    deviceScaleFactor: u.deviceScaleFactor,
    isMobile: u.isMobile,
    hasTouch: u.hasTouch,
  });
  await installDonorBridge(context, donor);
  page = await context.newPage();
  // Own folder (e2e/screenshots/<project>-freighter), so it never clears the demo flow's screenshots.
  const dir = path.join(SCREENSHOTS, `${info.project.name}-freighter`);
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  let n = 0;
  shot = async (name) => {
    n += 1;
    await page.screenshot({ path: path.join(dir, `${String(n).padStart(2, "0")}-${name}.png`), fullPage: true });
  };
});

test.afterAll(async () => {
  await context?.close();
  if (seed) await cleanupProgram(seed.program.id);
});

test("donor gives from a Stellar wallet: amount, connect Freighter, confirm, receipt", async () => {
  await page.goto(`/programs/${seed.program.id}`);
  await page.locator(".pcard").getByRole("button", { name: "Donate", exact: true }).click();
  const donate = page.locator("section#donate");
  // The fingerprint (passkey) wallet is the default; switch to paying from a Stellar account.
  await donate.getByRole("button", { name: "I already use a Stellar wallet (Freighter)" }).click();
  await donate.getByRole("button", { name: /20\.000/ }).click();
  await donate.getByRole("button", { name: /^Continue with/ }).click();
  await expect(donate.getByText("Small XLM fee from your account")).toBeVisible();
  await donate.getByRole("button", { name: "Connect Freighter" }).click();
  await donate.getByText("Other ways to add money").click();
  await expect(donate.getByTestId("wallet-address")).toHaveText(donor.publicKey());
  await shot("stellar-wallet-connected");

  // One button: test money is added when the account is short (it holds a USDC trustline), then the gift is sent.
  await donate.getByRole("button", { name: /^Give .*20\.000 with Freighter$/ }).click();
  await expect(page.getByTestId("receipt-code")).toBeVisible({ timeout: 240_000 });
  const receiptCode = (await page.getByTestId("receipt-code").textContent())!.trim();
  expect(receiptCode).toMatch(/^IJ-[23456789ABCDEFGHJKMNPQRSTVWXYZ]{4}$/);
  await expect(page.getByTestId("secret")).toHaveText(new RegExp(`^ijsecret-${seed.program.id}-`));
  await shot("receipt-and-secret");

  // The receipt route recorded it like any other donation.
  await page.goto("/lookup");
  await page.getByPlaceholder("IJ-7K3F").fill(receiptCode);
  await page.getByRole("button", { name: "Look up" }).click();
  await expect(page.getByText(receiptCode, { exact: true })).toBeVisible();
  await expect(page.getByText(/[\d.,]+ USDC on/)).toBeVisible();
});
