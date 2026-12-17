import { existsSync, mkdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { Keypair } from "@stellar/stellar-sdk";
import { expect, test } from "@playwright/test";
import { WEB_DIR, installStewardBridge, screenshotFolder } from "./helpers";

// Visual pass over the themed pages (no chain writes): start page, donor app (home, explore), a program page,
// steward board sign-in, login, lookup with a real receipt, new program (onboarding, then the form after signing
// in with a throwaway steward key).
const LIVE = !!process.env.E2E_BASE_URL;
const seedFile = path.join(WEB_DIR, ".data", "seed.json");
const demoCode: string | undefined = existsSync(seedFile) ? JSON.parse(readFileSync(seedFile, "utf8")).donors?.[0]?.receiptCode : undefined;

test("home, program, login, lookup and new program pages in the dashboard theme", async ({ page, context }, info) => {
  const dir = path.join(WEB_DIR, "e2e", "screenshots", `pages-${screenshotFolder(info)}`);
  mkdirSync(dir, { recursive: true });
  const shot = (name: string) => page.screenshot({ path: path.join(dir, `${name}.png`), fullPage: true });

  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Every rupiah can be traced, without revealing who gave it." })).toBeVisible();
  await shot("home");

  await page.getByRole("link", { name: /I want to give/ }).click();
  await expect(page.getByRole("heading", { name: /Where is home/ })).toBeVisible({ timeout: 30_000 });
  await page.getByLabel("Search your town").fill("Tarak");
  await page.getByRole("button", { name: /Kota Tarakan/ }).click();
  await expect(page.getByRole("heading", { name: /Your home town/ })).toBeVisible();
  await shot("give-home");
  await page.goto("/give/explore");
  await expect(page.getByRole("heading", { name: "Every house of worship, every faith" })).toBeVisible({ timeout: 30_000 });
  await shot("give-explore");

  await page.goto("/board");
  await expect(page.getByRole("heading", { name: "Sign in to your board" })).toBeVisible({ timeout: 30_000 });
  await shot("board-sign-in");

  await page.goto("/give/explore");
  // A card's "Details" opens the house page's Finance tab with the program; its title opens the house profile.
  const first = page.locator("article.hrow").first().getByRole("link", { name: "Details" });
  if (await first.count()) {
    await first.click();
    // "Stages" plus its info button; "Programs and stages" above it also contains the word.
    await expect(page.getByRole("heading", { name: /^Stages/ })).toBeVisible({ timeout: 30_000 });
    await expect(page.getByRole("heading", { name: "Verify on Stellar" })).toBeVisible();
    await shot("program");
  }

  await page.goto("/login");
  await expect(page.getByRole("heading", { name: "Log in", level: 1 })).toBeVisible();
  await expect(page.getByRole("button", { name: "Sign in with Freighter" })).toBeVisible();
  await shot("login");

  if (demoCode) {
    await page.goto(`/lookup?code=${demoCode}`);
    await expect(page.getByText(demoCode, { exact: true })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Where the funds are" })).toBeVisible();
  } else {
    await page.goto("/lookup");
  }
  await expect(page.getByRole("heading", { name: "Look up a donation" })).toBeVisible();
  await shot("lookup");

  await page.goto("/programs/new");
  await expect(page.getByRole("button", { name: "Sign in with Freighter" })).toBeVisible();
  await shot("new-program-onboarding");

  if (!LIVE) {
    const steward = Keypair.random();
    await installStewardBridge(context, () => steward);
    await page.getByRole("button", { name: "Sign in with Freighter" }).click();
    await expect(page.getByRole("group", { name: "House of worship" })).toBeVisible();
    // Step 1 of 4: place and target (with the USDC estimate), then the stages.
    await page.getByLabel("Name").fill("E2E onboarding check");
    await page.getByLabel("City").fill("Bandung");
    await page.getByLabel("What the funds are for").fill("Checking the new program steps.");
    await page.getByLabel("Rupiah target").fill("326000");
    await expect(page.getByTestId("usdc-estimate")).toBeVisible();
    await shot("new-program-form");
    await page.getByRole("button", { name: "Next" }).click();
    await page.getByLabel("Rupiah", { exact: true }).first().fill("163000");
    await expect(page.getByText(/Allocated .* stage 1 50%, stage 2 50%/)).toBeVisible();
    await page.request.post("/api/auth/logout");
  }
});
