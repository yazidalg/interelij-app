import { mkdirSync } from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";
import { WEB_DIR, screenshotFolder } from "./helpers";

// Reads real data (no chain writes): the public dashboard in the team prototype's design.
test("public dashboard shows totals, programs, payouts and stewards in EN and ID", async ({ page }, info) => {
  const dir = path.join(WEB_DIR, "e2e", "screenshots", `dashboard-${screenshotFolder(info)}`);
  mkdirSync(dir, { recursive: true });
  await page.goto("/dashboard");
  await expect(page.getByRole("heading", { name: "Every rupiah traced, without revealing who gave it." })).toBeVisible();
  await expect(page.getByText("held in escrow")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Programs" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Donate to this program" }).first()).toBeVisible();
  await expect(page.getByRole("heading", { name: "Stewards" })).toBeVisible();
  await page.screenshot({ path: path.join(dir, "dashboard-en.png"), fullPage: true });

  await page.getByRole("button", { name: "ID", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Setiap rupiah tercatat, tanpa membuka siapa pemberinya." })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Pencairan" })).toBeVisible();
  await page.screenshot({ path: path.join(dir, "dashboard-id.png"), fullPage: true });

  // The choice sticks for this browser.
  await page.reload();
  await expect(page.getByRole("heading", { name: "Pengurus" })).toBeVisible();
});
