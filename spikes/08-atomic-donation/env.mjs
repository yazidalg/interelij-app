import { readFileSync } from "node:fs";

/** Reads apps/web/.env.local (KEY=value lines) without printing anything from it. */
export function loadEnv() {
  const text = readFileSync(new URL("../../apps/web/.env.local", import.meta.url), "utf8");
  const env = {};
  for (const line of text.split("\n")) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m) env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
  return { ...env, ...process.env };
}
