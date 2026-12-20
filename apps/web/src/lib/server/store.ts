import "server-only";
import { TransactionBuilder } from "@stellar/stellar-sdk";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { authEntryId } from "./steward-account";
import { publicConfig } from "@/lib/config";
import { countryOf, type CountryCode, type Currency } from "@/lib/asean";
import type { Donation, ObjectionRecord, PayoutRecord, Program, Stage, StageReport, StageState } from "@/lib/program";
import type { PriceGuardRecord } from "@/lib/price-guard";
import { isTestEnv, optionalEnv } from "./env";

/** Migration that gives programs a country and currency. Rupiah programs work without it; others need it. */
export const ASEAN_MIGRATION = "20261215000001_asean_currency.sql";

export interface Store {
  /** False while the ASEAN currency migration is not applied: only Indonesian (rupiah) programs can be saved. */
  acceptsAnyCountry(): Promise<boolean>;
  insertProgram(p: Program): Promise<void>;
  getProgram(id: string): Promise<Program | null>;
  listPrograms(): Promise<Program[]>;
  /** Inserts unless a donation with the same txHash exists; returns the stored row either way. */
  insertDonation(d: Donation): Promise<Donation>;
  getDonationByTx(txHash: string): Promise<Donation | null>;
  getDonationByCode(receiptCode: string): Promise<Donation | null>;
  listDonations(programId: string): Promise<Donation[]>;
  getStage(programId: string, stage: number): Promise<StageState | null>;
  listStages(programId: string): Promise<StageState[]>;
  /** Insert or replace the state for (programId, stage), including its pending approval and payout. */
  saveStage(s: StageState): Promise<void>;
  insertObjection(o: ObjectionRecord): Promise<void>;
  listObjections(programId: string): Promise<ObjectionRecord[]>;
  getReport(programId: string, stage: number): Promise<StageReport | null>;
  listReports(programId: string): Promise<StageReport[]>;
  /** Inserts a stage's report; there is one per stage, so a second insert fails. */
  insertReport(r: StageReport): Promise<void>;
}

/** Hash of the unsigned approval tx: stable while signatures are added, so it identifies the attempt. */
const approvalId = (xdr: string) => {
  try {
    return Buffer.from(TransactionBuilder.fromXdr(xdr, publicConfig.networkPassphrase).hash()).toString("hex");
  } catch {
    // Version 2: a steward account auth entry; its preimage hash is stable while signatures are added.
    return authEntryId(xdr);
  }
};

// --- Supabase Postgres (apps/web/supabase/migrations) ---

/** Stages as stored: amountFiat since the ASEAN migration, amountIdr before it (and still, for rupiah programs). */
type StageJson = { title: string; amountFiat?: number; amountIdr?: number; amountUsdc: number };
/** country, currency, target_fiat and fiat_per_usdc are missing until the ASEAN migration is applied. */
export type ProgramRow = {
  id: string; created_at: string; name: string; worship_type: Program["worshipType"]; city: string; description: string;
  country?: CountryCode; currency?: Currency; target_fiat?: number | null; fiat_per_usdc?: number | null;
  target_idr: number | null; idr_per_usdc: number | null; stages: StageJson[]; preset: Program["preset"]; stewards: string[];
  approvals_target: number; creator: string; approver_account: string; approver_tx_hash: string;
  escrow_contract_id: string; deploy_tx_hash: string; payout_account: string;
  /** Missing until migration 20261221000001_program_version.sql; written only for version 2 programs. */
  version?: number; registry_contract_id?: string | null;
};
type DonationRow = {
  receipt_code: string; program_id: string; tx_hash: string; amount_usdc: number; created_at: string; commitment: string | null;
  leaf_index: number | null; commitment_tx_hash: string | null;
  /** Missing until migration 20261216000002_donor_country.sql. */
  donor_country?: string | null;
};
type StageRow = {
  program_id: string; stage: number; status: StageState["status"]; requested_by: string; requested_at: string; note: string;
  invoice_url: string; invoice_name: string; invoice_content_type: string; invoice_sha256: string; window_tx_hash: string;
  evidence_tx_hash: string | null; approve_tx_hash: string | null; approved_at: string | null; release_tx_hash: string | null;
  released_at: string | null;
};
type ApprovalRow = {
  tx_hash: string; program_id: string; stage: number; xdr: string; signers: string[];
  status: "pending" | "submitted" | "dropped"; created_at: string; expires_at: string;
};
type PayoutRow = {
  program_id: string; stage: number; mock: boolean; order_id: string; status: string; fiat_amount: number; fiat_currency: string;
  settlement_usdc: number; exchange_rate: number; deposit_tx_hash: string | null; updated_at: string;
  oracle_usdc_usd: number | null; oracle_timestamp: string | null; oracle_contract: string | null; oracle_stale: boolean | null;
  /** Price guard result (jsonb). Missing until migration 20261221000003_price_guard.sql. */
  oracle_guard?: PriceGuardRecord | null;
};
type ReportRow = {
  program_id: string; stage: number; created_at: string; created_by: string; note: string;
  receipts: StageReport["receipts"]; photos: StageReport["photos"];
};
type ObjectionRow = {
  program_id: string; stage: number; nullifier_hash: string; tx_hash: string; count_after: number; created_at: string;
};

/** Postgres returns timestamptz as "...+00:00"; the app uses ISO "...Z" everywhere. */
const iso = (t: string) => new Date(t).toISOString();
const isoOrNull = (t: string | null) => (t === null ? null : iso(t));

/**
 * Rupiah programs keep target_idr, idr_per_usdc and amountIdr filled, so they read the same with or without the
 * ASEAN migration. The new columns are written only when `withCountry` (the migration is applied).
 */
export const toProgramRow = (p: Program, withCountry = true): ProgramRow => {
  const idr = p.currency === "IDR";
  const stages: StageJson[] = p.stages.map((s) => (idr ? { ...s, amountIdr: s.amountFiat } : { ...s }));
  return {
    id: p.id, created_at: p.createdAt, name: p.name, worship_type: p.worshipType, city: p.city, description: p.description,
    ...(withCountry ? { country: p.country, currency: p.currency, target_fiat: p.targetFiat, fiat_per_usdc: p.fiatPerUsdc } : {}),
    target_idr: idr ? p.targetFiat : null, idr_per_usdc: idr ? p.fiatPerUsdc : null, stages, preset: p.preset,
    stewards: p.stewards, approvals_target: p.approvalsTarget, creator: p.creator, approver_account: p.approverAccount,
    approver_tx_hash: p.approverTxHash, escrow_contract_id: p.escrowContractId, deploy_tx_hash: p.deployTxHash,
    payout_account: p.payoutAccount,
    ...(p.version === 2 ? { version: 2, registry_contract_id: p.registryContractId ?? null } : {}),
  };
};
/** Rows from before the ASEAN migration have no country columns: they are Indonesian, in rupiah. */
export const fromProgramRow = (r: ProgramRow): Program => {
  const country = countryOf(r.country ?? "ID") ?? countryOf("ID")!;
  return {
    id: r.id, createdAt: iso(r.created_at), name: r.name, worshipType: r.worship_type,
    country: country.code, currency: r.currency ?? country.currency, city: r.city, description: r.description,
    targetFiat: Number(r.target_fiat ?? r.target_idr), fiatPerUsdc: Number(r.fiat_per_usdc ?? r.idr_per_usdc),
    stages: r.stages.map(
      (s): Stage => ({ title: s.title, amountFiat: Number(s.amountFiat ?? s.amountIdr), amountUsdc: Number(s.amountUsdc) }),
    ),
    preset: r.preset, stewards: r.stewards, approvalsTarget: r.approvals_target, creator: r.creator,
    approverAccount: r.approver_account, approverTxHash: r.approver_tx_hash, escrowContractId: r.escrow_contract_id,
    deployTxHash: r.deploy_tx_hash, payoutAccount: r.payout_account,
    ...(r.version === 2 ? { version: 2 as const, registryContractId: r.registry_contract_id ?? undefined } : {}),
  };
};
const toDonationRow = (d: Donation): DonationRow => ({
  receipt_code: d.receiptCode, program_id: d.programId, tx_hash: d.txHash, amount_usdc: d.amountUsdc,
  created_at: d.createdAt, commitment: d.commitment, leaf_index: d.leafIndex, commitment_tx_hash: d.commitmentTxHash,
  ...(d.donorCountry ? { donor_country: d.donorCountry } : {}),
});
const fromDonationRow = (r: DonationRow): Donation => ({
  receiptCode: r.receipt_code, programId: r.program_id, txHash: r.tx_hash, amountUsdc: Number(r.amount_usdc),
  createdAt: iso(r.created_at), commitment: r.commitment, leafIndex: r.leaf_index, commitmentTxHash: r.commitment_tx_hash,
  donorCountry: r.donor_country ?? null,
});
const toStageRow = (s: StageState): StageRow => ({
  program_id: s.programId, stage: s.stage, status: s.status, requested_by: s.requestedBy, requested_at: s.requestedAt,
  note: s.note, invoice_url: s.invoice.url, invoice_name: s.invoice.name, invoice_content_type: s.invoice.contentType,
  invoice_sha256: s.invoice.sha256, window_tx_hash: s.windowTxHash, evidence_tx_hash: s.evidenceTxHash,
  approve_tx_hash: s.approveTxHash, approved_at: s.approvedAt, release_tx_hash: s.releaseTxHash, released_at: s.releasedAt,
});
const toPayoutRow = (s: StageState, p: PayoutRecord): PayoutRow => ({
  program_id: s.programId, stage: s.stage, mock: p.mock, order_id: p.orderId, status: p.status, fiat_amount: p.fiatAmount,
  fiat_currency: p.fiatCurrency, settlement_usdc: p.settlementUsdc, exchange_rate: p.exchangeRate,
  deposit_tx_hash: p.depositTxHash, updated_at: p.updatedAt,
  oracle_usdc_usd: p.oracle?.usdcUsd ?? null, oracle_timestamp: p.oracle?.timestamp ?? null,
  oracle_contract: p.oracle?.contractId ?? null, oracle_stale: p.oracle?.stale ?? null,
  ...(p.priceGuard ? { oracle_guard: p.priceGuard } : {}),
});
const fromPayoutRow = (r: PayoutRow): PayoutRecord => ({
  mock: r.mock, orderId: r.order_id, status: r.status, fiatAmount: Number(r.fiat_amount), fiatCurrency: r.fiat_currency,
  settlementUsdc: Number(r.settlement_usdc), exchangeRate: Number(r.exchange_rate), depositTxHash: r.deposit_tx_hash,
  updatedAt: iso(r.updated_at),
  oracle:
    r.oracle_usdc_usd === null
      ? null
      : {
          usdcUsd: Number(r.oracle_usdc_usd), timestamp: iso(r.oracle_timestamp!),
          contractId: r.oracle_contract!, stale: !!r.oracle_stale,
        },
  ...(r.oracle_guard ? { priceGuard: r.oracle_guard } : {}),
});
const fromStageRows = (r: StageRow, approval: ApprovalRow | undefined, payout: PayoutRow | undefined): StageState => ({
  programId: r.program_id, stage: r.stage, status: r.status, requestedBy: r.requested_by, requestedAt: iso(r.requested_at),
  note: r.note,
  invoice: { url: r.invoice_url, name: r.invoice_name, contentType: r.invoice_content_type, sha256: r.invoice_sha256 },
  windowTxHash: r.window_tx_hash, evidenceTxHash: r.evidence_tx_hash,
  approval: approval
    ? { xdr: approval.xdr, signers: approval.signers, createdAt: iso(approval.created_at), expiresAt: iso(approval.expires_at) }
    : null,
  approveTxHash: r.approve_tx_hash, approvedAt: isoOrNull(r.approved_at), releaseTxHash: r.release_tx_hash,
  releasedAt: isoOrNull(r.released_at),
  payout: payout ? fromPayoutRow(payout) : null,
});
const toObjectionRow = (o: ObjectionRecord): ObjectionRow => ({
  program_id: o.programId, stage: o.stage, nullifier_hash: o.nullifierHash, tx_hash: o.txHash, count_after: o.countAfter,
  created_at: o.createdAt,
});
const fromObjectionRow = (r: ObjectionRow): ObjectionRecord => ({
  programId: r.program_id, stage: r.stage, nullifierHash: r.nullifier_hash, txHash: r.tx_hash, countAfter: r.count_after,
  createdAt: iso(r.created_at),
});

const toReportRow = (r: StageReport): ReportRow => ({
  program_id: r.programId, stage: r.stage, created_at: r.createdAt, created_by: r.createdBy, note: r.note, receipts: r.receipts,
  photos: r.photos,
});
const fromReportRow = (r: ReportRow): StageReport => ({
  programId: r.program_id, stage: r.stage, createdAt: iso(r.created_at), createdBy: r.created_by, note: r.note, receipts: r.receipts,
  photos: r.photos,
});

/** Unwraps a Supabase result, naming the operation in the error so route logs say what failed. */
function check<T>(what: string, res: { data: T; error: { message: string; code?: string } | null }): T {
  if (res.error) throw new Error(`Supabase ${what}: ${res.error.message}`);
  return res.data;
}

/** Postgres "undefined column" (42703), or PostgREST not finding the column in its schema cache (PGRST204). */
const missingColumn = (e: { code?: string } | null) => e?.code === "42703" || e?.code === "PGRST204";

export class SupabaseStore implements Store {
  constructor(private db: SupabaseClient) {}

  private countryColumns: boolean | undefined;
  async acceptsAnyCountry() {
    if (this.countryColumns) return true;
    const res = await this.db.from("programs").select("country").limit(1);
    if (missingColumn(res.error)) return (this.countryColumns = false);
    check("check programs.country", res);
    return (this.countryColumns = true);
  }

  async insertProgram(p: Program) {
    const withCountry = await this.acceptsAnyCountry();
    if (!withCountry && p.country !== "ID") {
      throw new Error(`Supabase insert program: programs outside Indonesia need migration ${ASEAN_MIGRATION}`);
    }
    const res = await this.db.from("programs").insert(toProgramRow(p, withCountry));
    // A retried insert whose first response was lost: the row is already there.
    if (res.error?.code === "23505" && (await this.getProgram(p.id))) return;
    check("insert program", res);
  }
  async getProgram(id: string) {
    const row = check("get program", await this.db.from("programs").select("*").eq("id", id).maybeSingle());
    return row ? fromProgramRow(row as ProgramRow) : null;
  }
  async listPrograms() {
    const rows = check("list programs", await this.db.from("programs").select("*").order("created_at", { ascending: false }));
    return (rows as ProgramRow[]).map(fromProgramRow);
  }

  async insertDonation(d: Donation) {
    const upsert = (row: DonationRow) => this.db.from("donations").upsert(row, { onConflict: "tx_hash", ignoreDuplicates: true });
    let res = await upsert(toDonationRow(d));
    // Before the donor-country migration the column is missing: keep the donation, drop the country.
    if (missingColumn(res.error) && d.donorCountry) res = await upsert(toDonationRow({ ...d, donorCountry: null }));
    check("insert donation", res);
    const row = check("read donation", await this.db.from("donations").select("*").eq("tx_hash", d.txHash).single());
    return fromDonationRow(row as DonationRow);
  }
  async getDonationByTx(txHash: string) {
    const row = check("get donation", await this.db.from("donations").select("*").eq("tx_hash", txHash).maybeSingle());
    return row ? fromDonationRow(row as DonationRow) : null;
  }
  async getDonationByCode(receiptCode: string) {
    const row = check(
      "get donation by code",
      await this.db.from("donations").select("*").eq("receipt_code", receiptCode).maybeSingle(),
    );
    return row ? fromDonationRow(row as DonationRow) : null;
  }
  async listDonations(programId: string) {
    const rows = check(
      "list donations",
      await this.db.from("donations").select("*").eq("program_id", programId).order("created_at", { ascending: false }),
    );
    return (rows as DonationRow[]).map(fromDonationRow);
  }

  private async stagesWhere(programId: string, stage?: number): Promise<StageState[]> {
    let sq = this.db.from("stages").select("*").eq("program_id", programId);
    let aq = this.db.from("approvals").select("*").eq("program_id", programId).eq("status", "pending");
    let pq = this.db.from("payouts").select("*").eq("program_id", programId);
    if (stage !== undefined) {
      sq = sq.eq("stage", stage);
      aq = aq.eq("stage", stage);
      pq = pq.eq("stage", stage);
    }
    const [s, a, p] = await Promise.all([sq.order("stage"), aq, pq]);
    const stages = check("list stages", s) as StageRow[];
    const approvals = check("list approvals", a) as ApprovalRow[];
    const payouts = check("list payouts", p) as PayoutRow[];
    return stages.map((r) =>
      fromStageRows(
        r,
        approvals.find((x) => x.stage === r.stage),
        payouts.find((x) => x.stage === r.stage),
      ),
    );
  }
  async getStage(programId: string, stage: number) {
    return (await this.stagesWhere(programId, stage))[0] ?? null;
  }
  async listStages(programId: string) {
    return this.stagesWhere(programId);
  }

  async saveStage(st: StageState) {
    check("save stage", await this.db.from("stages").upsert(toStageRow(st)));

    // Any other pending attempt for this stage is over: replaced, submitted, or dropped for re-signing.
    const keep = st.approval ? approvalId(st.approval.xdr) : null;
    let close = this.db
      .from("approvals")
      .update({ status: st.approveTxHash ? "submitted" : "dropped" })
      .eq("program_id", st.programId)
      .eq("stage", st.stage)
      .eq("status", "pending");
    if (keep) close = close.neq("tx_hash", keep);
    check("close approvals", await close);
    if (st.approval && keep) {
      const row: ApprovalRow = {
        tx_hash: keep, program_id: st.programId, stage: st.stage, xdr: st.approval.xdr, signers: st.approval.signers,
        status: "pending", created_at: st.approval.createdAt, expires_at: st.approval.expiresAt,
      };
      check("save approval", await this.db.from("approvals").upsert(row));
    }

    if (st.payout) {
      const row = toPayoutRow(st, st.payout);
      let res = await this.db.from("payouts").upsert(row);
      // Until the price guard migration is applied, save the payout without the guard result.
      if (missingColumn(res.error) && "oracle_guard" in row) {
        const withoutGuard = { ...row };
        delete withoutGuard.oracle_guard;
        res = await this.db.from("payouts").upsert(withoutGuard);
      }
      check("save payout", res);
    }
  }

  async insertObjection(o: ObjectionRecord) {
    check("insert objection", await this.db.from("objections").upsert(toObjectionRow(o), { ignoreDuplicates: true }));
  }
  async listObjections(programId: string) {
    const rows = check(
      "list objections",
      await this.db.from("objections").select("*").eq("program_id", programId).order("created_at", { ascending: false }),
    );
    return (rows as ObjectionRow[]).map(fromObjectionRow);
  }
  async getReport(programId: string, stage: number) {
    const rows = check("get report", await this.db.from("stage_reports").select("*").eq("program_id", programId).eq("stage", stage));
    const row = (rows as ReportRow[])[0];
    return row ? fromReportRow(row) : null;
  }
  async listReports(programId: string) {
    const rows = check("list reports", await this.db.from("stage_reports").select("*").eq("program_id", programId).order("stage"));
    return (rows as ReportRow[]).map(fromReportRow);
  }
  async insertReport(r: StageReport) {
    check("insert report", await this.db.from("stage_reports").insert(toReportRow(r)));
  }
}

// --- In memory: tests only. Real environments must use Supabase. ---

export class MemoryStore implements Store {
  programs: Program[] = [];
  donations: Donation[] = [];
  stages: StageState[] = [];
  objections: ObjectionRecord[] = [];
  reports: StageReport[] = [];

  async acceptsAnyCountry() {
    return true;
  }
  async insertProgram(p: Program) {
    if (this.programs.some((x) => x.id === p.id)) throw new Error("duplicate program");
    this.programs.push(structuredClone(p));
  }
  async getProgram(id: string) {
    return structuredClone(this.programs.find((p) => p.id === id) ?? null);
  }
  async listPrograms() {
    return structuredClone(this.programs.toSorted((a, b) => b.createdAt.localeCompare(a.createdAt)));
  }
  async insertDonation(d: Donation) {
    const existing = this.donations.find((x) => x.txHash === d.txHash);
    if (existing) return structuredClone(existing);
    this.donations.push(structuredClone(d));
    return structuredClone(d);
  }
  async getDonationByTx(txHash: string) {
    return structuredClone(this.donations.find((x) => x.txHash === txHash) ?? null);
  }
  async getDonationByCode(receiptCode: string) {
    return structuredClone(this.donations.find((x) => x.receiptCode === receiptCode) ?? null);
  }
  async listDonations(programId: string) {
    return structuredClone(
      this.donations.filter((x) => x.programId === programId).toSorted((a, b) => b.createdAt.localeCompare(a.createdAt)),
    );
  }
  async getStage(programId: string, stage: number) {
    return structuredClone(this.stages.find((x) => x.programId === programId && x.stage === stage) ?? null);
  }
  async listStages(programId: string) {
    return structuredClone(this.stages.filter((x) => x.programId === programId).toSorted((a, b) => a.stage - b.stage));
  }
  async saveStage(st: StageState) {
    this.stages = [...this.stages.filter((x) => !(x.programId === st.programId && x.stage === st.stage)), structuredClone(st)];
  }
  async insertObjection(o: ObjectionRecord) {
    if (!this.objections.some((x) => x.txHash === o.txHash)) this.objections.push(structuredClone(o));
  }
  async listObjections(programId: string) {
    return structuredClone(
      this.objections.filter((x) => x.programId === programId).toSorted((a, b) => b.createdAt.localeCompare(a.createdAt)),
    );
  }
  async getReport(programId: string, stage: number) {
    return structuredClone(this.reports.find((r) => r.programId === programId && r.stage === stage) ?? null);
  }
  async listReports(programId: string) {
    return structuredClone(this.reports.filter((r) => r.programId === programId).toSorted((a, b) => a.stage - b.stage));
  }
  async insertReport(r: StageReport) {
    if (this.reports.some((x) => x.programId === r.programId && x.stage === r.stage)) throw new Error("report exists");
    this.reports.push(structuredClone(r));
  }
}

/** fetch that retries network failures (not HTTP errors) a few times: writes here follow Stellar txs that
 *  already happened, so giving up on a dropped connection would leave chain and database out of step. */
export const retryingFetch: typeof fetch = async (input, init) => {
  for (let attempt = 1; ; attempt++) {
    try {
      return await fetch(input, init);
    } catch (e) {
      if (attempt >= 3) throw e;
      await new Promise((r) => setTimeout(r, 400 * attempt));
    }
  }
};

/** Service-role client. Server only: it bypasses RLS. */
export function supabaseAdmin(): SupabaseClient | null {
  const url = optionalEnv("NEXT_PUBLIC_SUPABASE_URL");
  const key = optionalEnv("SUPABASE_SERVICE_ROLE_KEY");
  return url && key ? createClient(url, key, { auth: { persistSession: false }, global: { fetch: retryingFetch } }) : null;
}

let store: Store | undefined;
export function getStore(): Store {
  if (store) return store;
  const db = supabaseAdmin();
  if (db) return (store = new SupabaseStore(db));
  if (isTestEnv()) return (store = new MemoryStore());
  throw new Error("Supabase is not configured: set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (see apps/web/.env.example)");
}
