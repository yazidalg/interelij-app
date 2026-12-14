import { readFileSync } from "node:fs";
import path from "node:path";
import { Networks, TransactionBuilder } from "@stellar/stellar-sdk";
import { afterAll, describe, expect, it } from "vitest";
import type { Donation, Program, StageState } from "@/lib/program";
import { extendTimeBound } from "./approvals";
import { MemoryStore, SupabaseStore, fromProgramRow, supabaseAdmin, toProgramRow, type ProgramRow, type Store } from "./store";

// One contract, two stores. Supabase runs only with RUN_SUPABASE_TESTS=1 and the Supabase env exported:
//   set -a && . ./.env.local && set +a && RUN_SUPABASE_TESTS=1 npx vitest run src/lib/server/store.test.ts
// It writes rows prefixed with the run id and deletes them afterwards.
const xdr = JSON.parse(readFileSync(path.resolve(import.meta.dirname, "__fixtures__/tw-approve-xdr.json"), "utf8")).xdr;
const run = Math.random().toString(36).slice(2, 8);

const program = (id: string): Program => ({
  id, createdAt: new Date().toISOString(), name: "Test mosque", worshipType: "mosque", country: "ID", currency: "IDR",
  city: "Bandung", description: "Store contract test", targetFiat: 163_000, fiatPerUsdc: 16_300,
  stages: [{ title: "A", amountFiat: 81_500, amountUsdc: 5 }, { title: "B", amountFiat: 81_500, amountUsdc: 5 }],
  preset: "collective-2-of-3", stewards: ["GA", "GB", "GC"], approvalsTarget: 2, creator: "GA",
  approverAccount: "GAPPROVER", approverTxHash: "a".repeat(64), escrowContractId: `C${id}`, deployTxHash: "b".repeat(64),
  payoutAccount: "GPAYOUT",
});
const donation = (programId: string, n: number): Donation => ({
  receiptCode: `IJ-T${run.slice(0, 2).toUpperCase()}${n}`.slice(0, 7), programId, txHash: `${run}${n}`.padEnd(64, "0"),
  amountUsdc: 2.5, createdAt: new Date(Date.UTC(2026, 11, 11, 0, n)).toISOString(), commitment: `${1000 + n}`, leafIndex: n,
  commitmentTxHash: "c".repeat(64),
});
const stage = (programId: string): StageState => ({
  programId, stage: 0, status: "requested", requestedBy: "GA", requestedAt: new Date().toISOString(), note: "tiles",
  invoice: { url: "https://x/inv.pdf", name: "inv.pdf", contentType: "application/pdf", sha256: "d".repeat(64) },
  windowTxHash: "e".repeat(64), evidenceTxHash: null, approval: null, approveTxHash: null, approvedAt: null,
  releaseTxHash: null, releasedAt: null, payout: null,
});

const db = process.env.RUN_SUPABASE_TESTS === "1" ? supabaseAdmin() : null;
const stores: [string, () => Store][] = [["MemoryStore", () => new MemoryStore()]];
if (db) stores.push(["SupabaseStore", () => new SupabaseStore(db)]);

afterAll(async () => {
  if (!db) return;
  const ids = ["a", "b", "c"].map((x) => `t${run}${x}`);
  for (const table of ["objections", "payouts", "approvals", "stages", "donations"]) {
    await db.from(table).delete().in("program_id", ids);
  }
  await db.from("programs").delete().in("id", ids);
});

describe.each(stores)("%s", (_, make) => {
  it("stores programs and donations; donations are idempotent per tx and findable by code", async () => {
    const s = make();
    const p = program(`t${run}a`);
    await s.insertProgram(p);
    expect(await s.getProgram(p.id)).toEqual(p);
    const d0 = donation(p.id, 0);
    expect(await s.insertDonation(d0)).toEqual(d0);
    expect(await s.insertDonation({ ...d0, receiptCode: "IJ-ZZZZ" })).toEqual(d0);
    await s.insertDonation(donation(p.id, 1));
    expect((await s.listDonations(p.id)).map((d) => d.leafIndex)).toEqual([1, 0]);
    expect(await s.getDonationByCode(d0.receiptCode)).toEqual(d0);
    expect(await s.getDonationByTx(d0.txHash)).toEqual(d0);
  });

  it("keeps one pending approval per stage, drops it on rebuild, and records the payout", async () => {
    const s = make();
    const p = program(`t${run}b`);
    await s.insertProgram(p);
    const st = stage(p.id);
    await s.saveStage(st);
    expect(await s.getStage(p.id, 0)).toEqual(st);

    const first = extendTimeBound(xdr, 3600, Date.UTC(2026, 11, 11));
    const withApproval = { ...st, approval: { xdr: first.xdr, signers: ["GA"], createdAt: st.requestedAt, expiresAt: first.expiresAt } };
    await s.saveStage(withApproval);
    expect((await s.getStage(p.id, 0))?.approval).toEqual(withApproval.approval);

    // Rebuilt approval (different time bound, so a different tx) replaces the old pending one.
    const second = extendTimeBound(xdr, 7200, Date.UTC(2026, 11, 11));
    expect(TransactionBuilder.fromXdr(second.xdr, Networks.TESTNET).hash()).not.toEqual(TransactionBuilder.fromXdr(first.xdr, Networks.TESTNET).hash());
    await s.saveStage({ ...st, approval: { xdr: second.xdr, signers: [], createdAt: st.requestedAt, expiresAt: second.expiresAt } });
    expect((await s.getStage(p.id, 0))?.approval?.xdr).toBe(second.xdr);

    const released: StageState = {
      ...st, status: "released", approveTxHash: "f".repeat(64), approvedAt: st.requestedAt, releaseTxHash: "1".repeat(64),
      releasedAt: st.requestedAt,
      payout: { mock: true, orderId: "mock_1", status: "processing", fiatAmount: 80_768, fiatCurrency: "IDR",
        settlementUsdc: 4.98, exchangeRate: 16_218.5, depositTxHash: "2".repeat(64), updatedAt: st.requestedAt,
        oracle: { usdcUsd: 1.00030612, timestamp: "2026-12-11T08:05:00.000Z", contractId: "CREFLECTOR", stale: false } },
    };
    await s.saveStage(released);
    expect(await s.getStage(p.id, 0)).toEqual(released);
    expect(await s.listStages(p.id)).toEqual([released]);
  });

  it("mirrors objections, ignoring a repeated tx", async () => {
    const s = make();
    const p = program(`t${run}c`);
    await s.insertProgram(p);
    const o = { programId: p.id, stage: 0, nullifierHash: "123", txHash: `${run}obj`.padEnd(64, "0"), countAfter: 1, createdAt: new Date().toISOString() };
    await s.insertObjection(o);
    await s.insertObjection(o);
    expect(await s.listObjections(p.id)).toEqual([o]);
  });
});

describe("program rows", () => {
  it("reads a row from before the ASEAN migration as an Indonesian rupiah program", () => {
    const p = program("old");
    // As stored before the migration: no country columns, stages with amountIdr only.
    const row = toProgramRow(p, false);
    const old = { ...row, created_at: p.createdAt, stages: p.stages.map(({ title, amountFiat, amountUsdc }) => ({ title, amountIdr: amountFiat, amountUsdc })) };
    expect(old).not.toHaveProperty("country");
    expect(fromProgramRow(old as ProgramRow)).toEqual(p);
  });

  it("keeps the rupiah columns for rupiah programs and leaves them empty for other currencies", () => {
    const idr = toProgramRow(program("idr"), false);
    expect(idr).not.toHaveProperty("country");
    expect(idr).toMatchObject({ target_idr: 163_000, idr_per_usdc: 16_300 });
    expect(idr.stages[0]).toMatchObject({ amountIdr: 81_500, amountFiat: 81_500 });

    const myr: Program = { ...program("myr"), country: "MY", currency: "MYR", targetFiat: 44.5, fiatPerUsdc: 4.45,
      stages: [{ title: "A", amountFiat: 22.25, amountUsdc: 5 }, { title: "B", amountFiat: 22.25, amountUsdc: 5 }] };
    const row = toProgramRow(myr);
    expect(row).toMatchObject({ country: "MY", currency: "MYR", target_fiat: 44.5, fiat_per_usdc: 4.45, target_idr: null, idr_per_usdc: null });
    expect(row.stages[0]).not.toHaveProperty("amountIdr");
    expect(fromProgramRow(row)).toEqual(myr);
  });
});

describe("retryingFetch", () => {
  it("retries a dropped connection but not an HTTP error", async () => {
    const { retryingFetch } = await import("./store");
    const real = globalThis.fetch;
    let calls = 0;
    globalThis.fetch = (async () => {
      calls += 1;
      if (calls === 1) throw new TypeError("fetch failed");
      return new Response("nope", { status: 500 });
    }) as typeof fetch;
    try {
      const res = await retryingFetch("https://x");
      expect(res.status).toBe(500);
      expect(calls).toBe(2);
    } finally {
      globalThis.fetch = real;
    }
  });
});
