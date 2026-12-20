import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { isTestEnv } from "./env";
import { supabaseAdmin } from "./store";

// Cross-chain gifts (Circle CCTP V2, src/lib/server/cctp.ts), table cctp_transfers
// (supabase/migrations/20261221000004_cctp.sql). One row per burn: it makes the relay idempotent and puts both chains'
// tx hashes on the receipt. Until the migration is applied, rows live in this server instance's memory (logged once):
// relaying still works, and minting twice is impossible anyway (the MessageTransmitter refuses a used nonce).

export type CctpStatus = "attesting" | "minting" | "minted" | "failed";

export type CctpTransfer = {
  /** EVM burn tx hash, lowercase 0x hex. */
  burnTxHash: string;
  sourceDomain: number;
  /** The donor's own Stellar wallet (G or C): USDC is minted there, then given through the normal donate step. */
  recipient: string;
  /** 7-decimal Stellar units, as a decimal string (bigint), once the attested message is known. */
  mintedUnits: string | null;
  status: CctpStatus;
  mintTxHash: string | null;
  /** The donation that spent this USDC, once the donor gave it. */
  donationTxHash: string | null;
  error: string | null;
  createdAt: string;
  updatedAt: string;
};

type Patch = Partial<Pick<CctpTransfer, "mintedUnits" | "status" | "mintTxHash" | "donationTxHash" | "error">>;

export interface CctpStore {
  get(burnTxHash: string): Promise<CctpTransfer | null>;
  /** Inserts unless the burn exists; returns the stored row either way. */
  insert(t: CctpTransfer): Promise<CctpTransfer>;
  update(burnTxHash: string, patch: Patch): Promise<CctpTransfer | null>;
  getByDonation(donationTxHash: string): Promise<CctpTransfer | null>;
}

type Row = {
  burn_tx_hash: string; source_domain: number; recipient: string; minted_units: string | null; status: CctpStatus;
  mint_tx_hash: string | null; donation_tx_hash: string | null; error: string | null; created_at: string; updated_at: string;
};
const toRow = (t: CctpTransfer): Row => ({
  burn_tx_hash: t.burnTxHash, source_domain: t.sourceDomain, recipient: t.recipient, minted_units: t.mintedUnits,
  status: t.status, mint_tx_hash: t.mintTxHash, donation_tx_hash: t.donationTxHash, error: t.error, created_at: t.createdAt,
  updated_at: t.updatedAt,
});
const fromRow = (r: Row): CctpTransfer => ({
  burnTxHash: r.burn_tx_hash, sourceDomain: Number(r.source_domain), recipient: r.recipient,
  mintedUnits: r.minted_units === null ? null : String(r.minted_units), status: r.status, mintTxHash: r.mint_tx_hash,
  donationTxHash: r.donation_tx_hash, error: r.error, createdAt: new Date(r.created_at).toISOString(),
  updatedAt: new Date(r.updated_at).toISOString(),
});
const patchRow = (p: Patch): Partial<Row> => ({
  ...(p.mintedUnits !== undefined ? { minted_units: p.mintedUnits } : {}),
  ...(p.status !== undefined ? { status: p.status } : {}),
  ...(p.mintTxHash !== undefined ? { mint_tx_hash: p.mintTxHash } : {}),
  ...(p.donationTxHash !== undefined ? { donation_tx_hash: p.donationTxHash } : {}),
  ...(p.error !== undefined ? { error: p.error } : {}),
  updated_at: new Date().toISOString(),
});

export class MemoryCctpStore implements CctpStore {
  private rows = new Map<string, CctpTransfer>();
  async get(h: string) {
    const t = this.rows.get(h);
    return t ? { ...t } : null;
  }
  async insert(t: CctpTransfer) {
    const existing = this.rows.get(t.burnTxHash);
    if (existing) return { ...existing };
    this.rows.set(t.burnTxHash, { ...t });
    return { ...t };
  }
  async update(h: string, patch: Patch) {
    const t = this.rows.get(h);
    if (!t) return null;
    const next = { ...t, ...patch, updatedAt: new Date().toISOString() };
    this.rows.set(h, next);
    return { ...next };
  }
  async getByDonation(donationTxHash: string) {
    const t = [...this.rows.values()].find((r) => r.donationTxHash === donationTxHash);
    return t ? { ...t } : null;
  }
}

const isMissingTable = (e: { code?: string; message?: string } | null) =>
  !!e && (e.code === "42P01" || e.code === "PGRST205" || (/cctp_transfers/.test(e.message ?? "") && /does not exist|schema cache/.test(e.message ?? "")));

/** Supabase first; memory for good once the table turns out to be missing. */
export class SupabaseCctpStore implements CctpStore {
  private missing = false;
  private memory = new MemoryCctpStore();
  constructor(private db: SupabaseClient) {}

  private fallBack() {
    if (!this.missing) console.warn("cctp_transfers table not found: keeping cross-chain gifts in memory. Apply supabase/migrations/20261221000004_cctp.sql.");
    this.missing = true;
  }

  private async one(build: () => PromiseLike<{ data: Row | null; error: { code?: string; message?: string } | null }>, what: string) {
    const { data, error } = await build();
    if (!error) return data ? fromRow(data) : null;
    if (!isMissingTable(error)) throw new Error(`cctp_transfers ${what} failed: ${error.message}`);
    this.fallBack();
    return undefined;
  }

  async get(h: string) {
    if (this.missing) return this.memory.get(h);
    const r = await this.one(() => this.db.from("cctp_transfers").select("*").eq("burn_tx_hash", h).maybeSingle<Row>(), "read");
    return r === undefined ? this.memory.get(h) : r;
  }

  async insert(t: CctpTransfer) {
    if (!this.missing) {
      const { error } = await this.db.from("cctp_transfers").upsert(toRow(t), { onConflict: "burn_tx_hash", ignoreDuplicates: true });
      if (!error) return (await this.get(t.burnTxHash)) ?? t;
      if (!isMissingTable(error)) throw new Error(`cctp_transfers insert failed: ${error.message}`);
      this.fallBack();
    }
    return this.memory.insert(t);
  }

  async update(h: string, patch: Patch) {
    if (this.missing) return this.memory.update(h, patch);
    const r = await this.one(
      () => this.db.from("cctp_transfers").update(patchRow(patch)).eq("burn_tx_hash", h).select().maybeSingle<Row>(),
      "update",
    );
    return r === undefined ? this.memory.update(h, patch) : r;
  }

  async getByDonation(donationTxHash: string) {
    if (this.missing) return this.memory.getByDonation(donationTxHash);
    const r = await this.one(
      () => this.db.from("cctp_transfers").select("*").eq("donation_tx_hash", donationTxHash).limit(1).maybeSingle<Row>(),
      "read",
    );
    return r === undefined ? this.memory.getByDonation(donationTxHash) : r;
  }
}

let store: CctpStore | undefined;
export function getCctpStore(): CctpStore {
  if (store) return store;
  const db = isTestEnv() ? null : supabaseAdmin();
  if (db) return (store = new SupabaseCctpStore(db));
  return (store = new MemoryCctpStore());
}
/** Tests only: a fresh in-memory store. */
export function resetCctpStoreForTests() {
  store = new MemoryCctpStore();
}
