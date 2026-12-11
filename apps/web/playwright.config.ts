import { defineConfig, devices } from "@playwright/test";

// End-to-end tests on real Stellar testnet, Trustless Work and Supabase.
//   pnpm e2e                         local e2e build (test signer for stewards) on http://localhost:3100
//   E2E_BASE_URL=https://interelij.vercel.app pnpm e2e
//                                    the live site: donor, objection and lookup steps; steward steps run
//                                    through the API instead, because the test signer never exists in production.
// Both projects use Chromium: the virtual WebAuthn authenticator is a Chrome DevTools feature.

const live = process.env.E2E_BASE_URL;
const PORT = 3100;

export default defineConfig({
  testDir: "e2e",
  outputDir: "e2e/.output",
  // Chain work: seeding, deploys and approvals take minutes. One worker, because the seed and faucet share
  // a funding account and parallel transactions would collide on its sequence number.
  timeout: 8 * 60_000,
  expect: { timeout: 120_000 },
  workers: 1,
  retries: 0,
  reporter: [["list"], ["html", { outputFolder: "playwright-report", open: "never" }]],
  use: {
    baseURL: live ?? `http://localhost:${PORT}`,
    trace: "retain-on-failure",
    actionTimeout: 30_000,
    navigationTimeout: 60_000,
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } } },
    {
      name: "mobile",
      use: {
        ...devices["iPhone 13"],
        browserName: "chromium",
        viewport: { width: 390, height: 844 },
      },
    },
  ],
  webServer: live
    ? undefined
    : {
        command: `pnpm exec next build && pnpm exec next start -p ${PORT}`,
        url: `http://localhost:${PORT}`,
        env: { NEXT_PUBLIC_E2E_TEST_SIGNER: "1", NEXT_PUBLIC_APP_URL: `http://localhost:${PORT}` },
        reuseExistingServer: !process.env.CI,
        timeout: 5 * 60_000,
      },
});
