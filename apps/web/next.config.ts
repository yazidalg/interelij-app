import type { NextConfig } from "next";

// The e2e test signer (src/lib/steward-signer.ts) must never ship to production.
const e2eSigner = process.env.NEXT_PUBLIC_E2E_TEST_SIGNER === "1";
if (e2eSigner && (process.env.VERCEL_ENV === "production" || process.env.VERCEL === "1")) {
  throw new Error("NEXT_PUBLIC_E2E_TEST_SIGNER=1 is for local e2e builds only; refusing to build on Vercel.");
}

const nextConfig: NextConfig = {
  // Always define the flag so it is inlined as a constant and the test signer is dropped from normal bundles
  // (an undefined NEXT_PUBLIC_ var stays a runtime lookup, which keeps the dead branch in the bundle).
  env: { NEXT_PUBLIC_E2E_TEST_SIGNER: e2eSigner ? "1" : "0" },
  // e2e builds go to their own folder so they never overwrite a normal build.
  ...(e2eSigner ? { distDir: ".next-e2e" } : {}),
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
