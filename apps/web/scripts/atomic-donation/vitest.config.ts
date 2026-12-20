import { readFileSync } from "node:fs";
import path from "node:path";
import { parseEnv } from "node:util";
import { defineConfig } from "vitest/config";

// Runs the item 2 testnet evidence scripts with the app's real server code (aliases, TypeScript, server-only stub).
// Not part of `pnpm test`: these send real testnet transactions. See docs/evidence/item-2.md.
const web = path.resolve(import.meta.dirname, "../..");
const env = parseEnv(readFileSync(path.join(web, ".env.local"), "utf8")) as Record<string, string>;

export default defineConfig({
  root: web,
  resolve: {
    alias: {
      "@": path.resolve(web, "src"),
      "server-only": path.resolve(web, "test/server-only-stub.ts"),
    },
  },
  test: {
    environment: "node",
    include: ["scripts/atomic-donation/*.evidence.ts"],
    testTimeout: 15 * 60_000,
    fileParallelism: false,
    env: {
      ...env,
      NEXT_PUBLIC_REGISTRY_V3_CONTRACT_ID: env.NEXT_PUBLIC_REGISTRY_V3_CONTRACT_ID || "CACCFBEAW4NAC6U6G4OZUPTR7VREE3JIEXVOGLDQEOT4OMXB2I4QG3VX",
    },
  },
});
