import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { CountryCode, Currency } from "@/lib/asean";
import type { RateSource } from "./fx";
import { isTestEnv } from "./env";
import { supabaseAdmin } from "./store";

// Persistence for donor top-ups in local currency (src/lib/server/onramp.ts), table onramp_orders
// (supabase/migrations/20261215000002_onramp_orders.sql). Until that migration is applied, or without Supabase at
// all, orders are kept in this server instance's memory instead, and that is logged once: the labelled mock keeps
// working, only the order history is lost on restart.

export type OnRampStatus = "pending" | "completed" | "failed";

export type OnRampOrder = {
  id: string;
  /** "mock" for the simulated provider, else the anchor's id. */
  provider: string;
  mock: boolean;
  country: CountryCode;
  currency: Currency;
  fiatAmount: number;
  usdcAmount: number;
  /** Market local currency per USDC the quote used, before the fee. */
  rate: number;
  rateSource: RateSource;
  /** Fee in USDC, already taken out of usdcAmount. */
  fee: number;
  destination: string;
  status: OnRampStatus;
  txHash: string | null;
  error: string | null;
  createdAt: string;
  updatedAt: string;
};

export interface OnRampStore {
  insert(o: OnRampOrder): Promise<void>;
  update(id: string, patch: Partial<Pick<OnRampOrder, "status" | "txHash" | "error">>): Promise<OnRampOrder | null>;
  get(id: string): Promise<OnRampOrder | null>;
}

type Row = {
  id: string; country: string; currency: string; fiat_amount: number | string; usdc_amount: number | string;
  rate: number | string; rate_source: string; fee: number | string; destination: string; provider: string; mock: boolean;
  status: OnRampStatus; tx_hash: string | null; error: string | null; created_at: string; updated_at: string;
};

const toRow = (o: OnRampOrder): Row => ({
  id: o.id, country: o.country, currency: o.currency, fiat_amount: o.fiatAmount, usdc_amount: o.usdcAmount, rate: o.rate,
  rate_source: o.rateSource, fee: o.fee, destination: o.destination, provider: o.provider, mock: o.mock, status: o.status,
  tx_hash: o.txHash, error: o.error, created_at: o.createdAt, updated_at: o.updatedAt,
});
const fromRow = (r: Row): OnRampOrder => ({
  id: r.id, country: r.country as CountryCode, currency: r.currency as Currency, fiatAmount: Number(r.fiat_amount),
  usdcAmount: Number(r.usdc_amount), rate: Number(r.rate), rateSource: r.rate_source as RateSource, fee: Number(r.fee),
  destination: r.destination, provider: r.provider, mock: r.mock, status: r.status, txHash: r.tx_hash, error: r.error,
  createdAt: new Date(r.created_at).toISOString(), updatedAt: new Date(r.updated_at).toISOString(),
});

export class MemoryOnRampStore implements OnRampStore {
  private orders = new Map<string, OnRampOrder>();
  async insert(o: OnRampOrder) {
    this.orders.set(o.id, { ...o });
  }
  async update(id: string, patch: Partial<Pick<OnRampOrder, "status" | "txHash" | "error">>) {
    const o = this.orders.get(id);
    if (!o) return null;
    const next = { ...o, ...patch, updatedAt: new Date().toISOString() };
    this.orders.set(id, next);
    return { ...next };
  }
  async get(id: string) {
    const o = this.orders.get(id);
    return o ? { ...o } : null;
  }
}

/** Postgres "relation does not exist", or PostgREST's "table not in schema cache": the migration is not applied yet. */
const isMissingTable = (e: { code?: string; message?: string } | null) =>
  !!e && (e.code === "42P01" || e.code === "PGRST205" || (/onramp_orders/.test(e.message ?? "") && /does not exist|schema cache/.test(e.message ?? "")));

/** Supabase first; switches to memory for good once the table turns out to be missing. */
export class SupabaseOnRampStore implements OnRampStore {
  private missing = false;
  private memory = new MemoryOnRampStore();
  constructor(private db: SupabaseClient) {}

  private fallBack() {
    if (!this.missing) console.warn("onramp_orders table not found: keeping top-up orders in memory. Apply supabase/migrations/20261215000002_onramp_orders.sql.");
    this.missing = true;
  }

  async insert(o: OnRampOrder) {
    if (!this.missing) {
      const { error } = await this.db.from("onramp_orders").insert(toRow(o));
      if (!error) return;
      if (!isMissingTable(error)) throw new Error(`onramp_orders insert failed: ${error.message}`);
      this.fallBack();
    }
    await this.memory.insert(o);
  }

  async update(id: string, patch: Partial<Pick<OnRampOrder, "status" | "txHash" | "error">>) {
    const inMemory = await this.memory.get(id);
    if (this.missing || inMemory) return this.memory.update(id, patch);
    const row: Partial<Row> = { updated_at: new Date().toISOString() };
    if (patch.status !== undefined) row.status = patch.status;
    if (patch.txHash !== undefined) row.tx_hash = patch.txHash;
    if (patch.error !== undefined) row.error = patch.error;
    const { data, error } = await this.db.from("onramp_orders").update(row).eq("id", id).select().maybeSingle<Row>();
    if (error) {
      if (!isMissingTable(error)) throw new Error(`onramp_orders update failed: ${error.message}`);
      this.fallBack();
      return null;
    }
    return data ? fromRow(data) : null;
  }

  async get(id: string) {
    const inMemory = await this.memory.get(id);
    if (inMemory || this.missing) return inMemory;
    const { data, error } = await this.db.from("onramp_orders").select("*").eq("id", id).maybeSingle<Row>();
    if (error) {
      if (!isMissingTable(error)) throw new Error(`onramp_orders read failed: ${error.message}`);
      this.fallBack();
      return null;
    }
    return data ? fromRow(data) : null;
  }
}

let store: OnRampStore | undefined;
export function getOnRampStore(): OnRampStore {
  if (store) return store;
  const db = isTestEnv() ? null : supabaseAdmin();
  if (db) return (store = new SupabaseOnRampStore(db));
  if (!isTestEnv()) console.warn("Supabase is not configured: keeping top-up orders in memory.");
  return (store = new MemoryOnRampStore());
}
