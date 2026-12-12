import { expect, test } from "@playwright/test";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { WEB_DIR, screenshotFolder } from "./helpers";

// No chain work: what a visitor from the landing page's "Register a house of worship" button sees.
test("signed-out visitor gets onboarding and a sign-in button on /programs/new", async ({ page }, info) => {
  await page.goto("/programs/new");
  await expect(page.getByRole("heading", { name: "Register a house of worship" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Freighter wallet" })).toHaveAttribute("href", "https://www.freighter.app");
  await expect(page.getByRole("button", { name: "Sign in with Freighter" })).toBeEnabled();
  await expect(page.getByRole("link", { name: "intereliJ" })).toBeVisible();
  const dir = path.join(WEB_DIR, "e2e", "screenshots", `onboarding-${screenshotFolder(info)}`);
  mkdirSync(dir, { recursive: true });
  await page.screenshot({ path: path.join(dir, "register-house-of-worship.png"), fullPage: true });
});
