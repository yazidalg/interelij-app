import "server-only";

/** Server-only env. Throws on first use when a required value is missing, so routes fail with a clear message. */
export function serverEnv(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Missing server env ${name} (see apps/web/.env.example)`);
  return v;
}

export const optionalEnv = (name: string): string | undefined => process.env[name] || undefined;

/** True under vitest. Gates the in-memory store and test-only defaults. */
export const isTestEnv = () => process.env.NODE_ENV === "test" || !!process.env.VITEST;
