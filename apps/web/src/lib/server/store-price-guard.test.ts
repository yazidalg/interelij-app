import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";
import type { PriceGuardRecord } from "@/lib/price-guard";
import type { StageState } from "@/lib/program";
import { SupabaseStore } from "./store";

// The payout's price guard result goes in payouts.oracle_guard (migration 20261221000003_price_guard.sql).
// Until that migration is applied, the payout must still save, without the guard result.

const guard: PriceGuardRecord = {
  contractId: "CGUARD", asset: "USDC", verdict: "ok", median: "99985360842654", decimals: 14, freshCount: 2,
  maxSpreadBps: 100, maxDepegBps: 200, checkedAt: "2026-12-20T17:30:41.000Z", sources: [],
};
const stage: StageState = {
  programId: "p1", stage: 0, status: "released", requestedBy: "GA", requestedAt: "2026-12-20T17:00:00.000Z", note: "",
  invoice: { url: "u", name: "n", contentType: "application/pdf", sha256: "d".repeat(64) }, windowTxHash: "e".repeat(64),
  evidenceTxHash: null, approval: null, approveTxHash: "f".repeat(64), approvedAt: null, releaseTxHash: "1".repeat(64),
  releasedAt: null,
  payout: {
    mock: true, orderId: "o", status: "processing", fiatAmount: 1, fiatCurrency: "IDR", settlementUsdc: 1, exchangeRate: 1,
    depositTxHash: null, updatedAt: "2026-12-20T17:31:00.000Z", oracle: null, priceGuard: guard,
  },
};

/** A Supabase client stand-in: every query chain resolves OK, except payouts upserts per `payoutError`. */
function fakeDb(payoutError: (row: Record<string, unknown>) => { code: string; message: string } | null) {
  const payoutRows: Record<string, unknown>[] = [];
  const chain = (result: object): unknown =>
    new Proxy(() => {}, {
      get: (_, key) => (key === "then" ? (ok: (v: object) => void) => ok(result) : () => chain(result)),
    });
  const db = {
    from: (table: string) => ({
      upsert: (row: Record<string, unknown>) => {
        if (table !== "payouts") return chain({ error: null, data: null });
        payoutRows.push(row);
        return chain({ error: payoutError(row), data: null });
      },
      update: () => chain({ error: null, data: null }),
    }),
  };
  return { db: db as unknown as SupabaseClient, payoutRows };
}

describe("SupabaseStore payouts with the price guard", () => {
  it("stores the guard result in oracle_guard", async () => {
    const { db, payoutRows } = fakeDb(() => null);
    await new SupabaseStore(db).saveStage(stage);
    expect(payoutRows).toHaveLength(1);
    expect(payoutRows[0].oracle_guard).toEqual(guard);
  });

  it("saves the payout without it while the migration is not applied", async () => {
    const { db, payoutRows } = fakeDb((row) => ("oracle_guard" in row ? { code: "PGRST204", message: "no oracle_guard column" } : null));
    await new SupabaseStore(db).saveStage(stage);
    expect(payoutRows).toHaveLength(2);
    expect("oracle_guard" in payoutRows[1]).toBe(false);
    expect(payoutRows[1]).toMatchObject({ order_id: "o", deposit_tx_hash: null });
  });

  it("still fails on any other database error", async () => {
    const { db } = fakeDb(() => ({ code: "23505", message: "duplicate" }));
    await expect(new SupabaseStore(db).saveStage(stage)).rejects.toThrow(/save payout: duplicate/);
  });
});
