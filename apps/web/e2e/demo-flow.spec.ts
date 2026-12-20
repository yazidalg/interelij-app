import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { Keypair } from "@stellar/stellar-sdk";
import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import {
  INVOICE_PDF,
  WEB_DIR,
  addVirtualAuthenticator,
  apiRequestStage,
  cleanupE2EPrograms,
  cleanupProgram,
  installStewardBridge,
  screenshotFolder,
  seedProgram,
  shooter,
  type Seed,
} from "./helpers";

// The demo path end to end on real testnet: steward requests a stage, a passkey donor donates, objects
// anonymously (proof built in the page), is blocked the second time, looks up the receipt, then 2 of 3
// stewards approve and the stage is released and paid out (labelled mock). One program per project.

const LIVE = !!process.env.E2E_BASE_URL;
test.describe.configure({ mode: "serial" });

let context: BrowserContext;
let page: Page;
let seed: Seed;
let shot: (name: string) => Promise<void>;
let steward = 0;
let receiptCode = "";
const metrics: Record<string, unknown> = {};

test.beforeAll(async ({ browser }, info) => {
  const base = info.project.use.baseURL!;
  await cleanupE2EPrograms();
  seed = seedProgram(base, info.project.name);
  const u = info.project.use;
  context = await browser.newContext({
    baseURL: base,
    viewport: u.viewport,
    userAgent: u.userAgent,
    deviceScaleFactor: u.deviceScaleFactor,
    isMobile: u.isMobile,
    hasTouch: u.hasTouch,
  });
  if (!LIVE) await installStewardBridge(context, () => Keypair.fromSecret(seed.stewards[steward].secret));
  page = await context.newPage();
  await addVirtualAuthenticator(page);
  shot = shooter(page, info);
});

test.afterAll(async ({}, info) => {
  const dir = path.join(WEB_DIR, "e2e", "screenshots", screenshotFolder(info));
  mkdirSync(dir, { recursive: true });
  writeFileSync(path.join(dir, "metrics.json"), JSON.stringify({ project: info.project.name, live: LIVE, programId: seed?.program.id, ...metrics }, null, 2));
  await context?.close();
  if (seed) await cleanupProgram(seed.program.id);
  await cleanupE2EPrograms();
});

async function signInAsSteward(n: number) {
  steward = n;
  await page.goto("/login");
  const section = page.locator("section", { hasText: "Steward: Freighter" });
  const signIn = section.getByRole("button", { name: "Sign in with Freighter" });
  const logOut = section.getByRole("button", { name: "Log out" });
  await expect(signIn.or(logOut)).toBeVisible();
  if (await logOut.isVisible()) await logOut.click();
  await signIn.click();
  await expect(section.getByText(seed.stewards[n].publicKey)).toBeVisible();
}

test("steward 1 signs in and requests stage 1 with an invoice", async () => {
  if (LIVE) {
    // Production never has the test signer: request the stage over the API instead (still SEP-10 signed).
    await apiRequestStage(test.info().project.use.baseURL!, seed, INVOICE_PDF);
    await page.goto(`/programs/${seed.program.id}`);
    await expect(page.getByText("Requested by steward")).toBeVisible();
    await shot("stage-requested-via-api");
    return;
  }
  await signInAsSteward(0);
  await shot("steward-1-signed-in");
  await page.goto(`/programs/${seed.program.id}`);
  await shot("program-page");
  const form = page.locator("form", { hasText: "Request this stage" });
  await form.locator('input[name="invoice"]').setInputFiles({ name: "invoice-semen.pdf", mimeType: "application/pdf", buffer: INVOICE_PDF });
  await form.locator('textarea[name="note"]').fill("Cement and roof tiles");
  await form.getByRole("button", { name: "Review request" }).click();
  await expect(form.getByText("Review your request")).toBeVisible();
  await form.getByRole("button", { name: "Request stage" }).click();
  await expect(form.getByRole("button", { name: /Uploading and opening objections/ })).toBeVisible();
  await shot("request-stage-loading");
  await expect(page.getByText("Requested by steward")).toBeVisible();
  await expect(page.getByText(/0 verified objections from 3 donors/)).toBeVisible();
  await shot("stage-requested");
});

test("donor gives in rupiah with a passkey: amount, confirm, receipt and saved key", async () => {
  // Stewards stay signed in through a cookie; the donor flow does not need them signed out.
  await page.goto(`/programs/${seed.program.id}`);
  // Every Donate opens the same sheet; the program card's is the main one.
  await page.locator(".pcard").getByRole("button", { name: "Donate", exact: true }).click();
  const donate = page.locator("section#donate");
  await expect(donate).toBeVisible();

  // Step 1: amount first, in rupiah, USDC shown small.
  await donate.getByRole("button", { name: /20\.000/ }).click();
  await expect(donate.getByTestId("usdc-equivalent")).toHaveText(/≈ [\d.,]+ USDC on Stellar/);
  await shot("amount");

  // More than the demo's test money is refused before anything is sent (the wallet is made on the way).
  await donate.getByLabel("Other amount (Rp)").fill("5000000");
  await donate.getByRole("button", { name: /^Continue with/ }).click();
  await expect(donate.getByText("Review your gift")).toBeVisible();
  await donate.getByRole("button", { name: /with fingerprint or face$/ }).click();
  await expect(donate.getByRole("alert")).toHaveText(/more than the 10 USDC of test money/, { timeout: 180_000 });
  await shot("too-much");

  // The folded funding box shows the full smart-wallet address and its QR code on request.
  await donate.getByText("Other ways to add money").click();
  await expect(donate.getByTestId("wallet-address")).toHaveText(/^C[A-Z2-7]{55}$/);
  await donate.getByRole("button", { name: "Show QR code" }).click();
  await expect(donate.getByTestId("wallet-qr")).toBeVisible();
  await shot("fund-wallet-qr");

  // Step 2: back to a chip, confirm with one button: test money is added when short, then the gift is sent.
  await donate.getByRole("button", { name: "Change the amount" }).click();
  await donate.getByLabel("Other amount (Rp)").fill("");
  await donate.getByRole("button", { name: /20\.000/ }).click();
  await donate.getByRole("button", { name: /^Continue with/ }).click();
  await donate.getByRole("button", { name: /^Give .*20\.000 with fingerprint or face$/ }).click();
  await shot("giving");

  // Step 3: receipt; Done waits until the key is saved.
  await expect(page.getByTestId("receipt-code")).toBeVisible({ timeout: 240_000 });
  receiptCode = (await page.getByTestId("receipt-code").textContent())!.trim();
  expect(receiptCode).toMatch(/^IJ-[23456789ABCDEFGHJKMNPQRSTVWXYZ]{4}$/);
  await expect(page.getByTestId("secret")).toHaveText(new RegExp(`^ijsecret-${seed.program.id}-`));
  await expect(donate.getByRole("button", { name: "Save your key to finish" })).toBeDisabled();
  const saving = page.waitForEvent("download");
  await donate.getByRole("button", { name: "Save my key" }).click();
  await saving;
  await expect(donate.getByRole("button", { name: "Done" })).toBeEnabled();
  metrics.receiptCode = receiptCode;
  await shot("receipt-and-secret");
});

test("donor objects anonymously with an in-page proof; a second objection is blocked", async () => {
  await page.goto(`/programs/${seed.program.id}`);
  await expect(page.getByText(/0 verified objections from 4 donors/)).toBeVisible();
  await page.getByRole("button", { name: "Object anonymously" }).click();
  await page.getByRole("button", { name: "Use saved donation 1" }).click();
  await shot("objection-secret-loaded");
  await page.getByRole("button", { name: "Prove and object" }).click();
  await expect(page.getByText("Objection verified on Stellar.")).toBeVisible();
  const proofText = await page.getByTestId("proof-time").first().textContent();
  const seconds = Number(proofText!.match(/in ([\d.]+) s/)![1]);
  metrics.proofSeconds = seconds;
  test.info().annotations.push({ type: "proof time (browser)", description: `${seconds} s` });
  expect(seconds).toBeLessThan(30);
  await shot("objection-verified");

  await page.reload();
  await expect(page.getByText(/1 verified objection from 4 donors/)).toBeVisible();
  await page.getByRole("button", { name: "Object anonymously" }).click();
  await page.getByRole("button", { name: "Use saved donation 1" }).click();
  await page.getByRole("button", { name: "Prove and object" }).click();
  // Next.js keeps its own (empty) role="alert" route announcer on the page, so match ours by text.
  await expect(page.getByRole("alert").filter({ hasText: "You already objected" })).toHaveText(
    "You already objected to this stage. Each donation can object once per stage.",
  );
  await shot("second-objection-blocked");
});

test("/lookup finds the donation by receipt code", async () => {
  await page.goto("/lookup");
  await page.getByPlaceholder("IJ-7K3F").fill(receiptCode.toLowerCase().replace("-", " "));
  await page.getByRole("button", { name: "Look up" }).click();
  await expect(page.getByText(receiptCode, { exact: true })).toBeVisible();
  await expect(page.getByText(/[\d.,]+ USDC on/)).toBeVisible();
  await expect(page.getByText(/Objections open/)).toBeVisible();
  await shot("lookup");
});

test("2 of 3 stewards approve; the stage is released and paid out (mock) with the oracle reading", async () => {
  test.skip(LIVE, "The test signer is never available in production; steward UI steps run against the local build.");
  for (const n of [1, 2]) {
    await signInAsSteward(n);
    await page.goto(`/programs/${seed.program.id}`);
    await page.getByRole("button", { name: "Review and approve" }).click();
    const sign = page.getByRole("button", { name: "Sign approval with Freighter" });
    await expect(sign).toBeDisabled();
    await page.getByLabel(/I checked the/).check();
    await page.getByLabel("Type APPROVE to continue").fill("APPROVE");
    await expect(sign).toBeEnabled();
    await shot(`steward-${n + 1}-confirm-screen`);
    await sign.click();
    if (n === 1) {
      await expect(page.getByText("Your signature is recorded. One more steward needs to sign.")).toBeVisible();
      await shot("one-of-two-signed");
    } else {
      await expect(page.getByText(/Recording your signature; at 2 of 3/)).toBeVisible();
      await shot("approval-submitting");
      // Exact: the demo badge ("Demo: rupiah payout simulated") also contains the words.
      await expect(page.getByText("Rupiah payout", { exact: true })).toBeVisible({ timeout: 180_000 });
    }
  }
  // Donors see a plain demo badge; the mock and oracle details sit under "Technical details".
  await expect(page.getByText("Demo: rupiah payout simulated")).toBeVisible();
  await page.getByText("Technical details").click();
  await expect(page.getByText(/MOCK: Gaian sandbox unavailable/)).toBeVisible();
  await expect(page.getByText(/USDC\/USD oracle: \d\.\d{4}/)).toBeVisible();
  // The on-chain price guard passed (2 fresh oracles) before the payout, and its readings are shown.
  const priceGuard = page.getByTestId("price-guard");
  await expect(priceGuard).toContainText("Passed");
  await expect(priceGuard).toContainText(/Reflector: \d\.\d{4} USD/);
  await expect(priceGuard).toContainText(/RedStone: \d\.\d{4} USD/);
  await expect(priceGuard).toContainText(/Median: \d\.\d{4} USD/);
  await shot("released-payout-processing");
  await expect(page.getByText(/Status: completed/)).toBeVisible({ timeout: 90_000 });
  // The status badge (a transaction link on the card also reads "Released").
  await expect(page.locator("span.pill", { hasText: /^Released$/ })).toBeVisible();
  await shot("payout-completed");
});
