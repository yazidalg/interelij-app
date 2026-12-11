import "server-only";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Donation, Program, StageState } from "@/lib/program";
import { optionalEnv } from "./env";

export interface Store {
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
  /** Insert or replace the state for (programId, stage). */
  saveStage(s: StageState): Promise<void>;
}

// --- Supabase (schema: supabase/migrations/0001_programs_donations.sql) ---

type ProgramRow = {
  id: string; created_at: string; name: string; worship_type: Program["worshipType"]; city: string; description: string;
  target_idr: number; idr_per_usdc: number; stages: Program["stages"]; preset: Program["preset"]; stewards: string[];
  approvals_target: number; creator: string; approver_account: string; approver_tx_hash: string;
  escrow_contract_id: string; deploy_tx_hash: string; payout_account: string;
};
type DonationRow = {
  receipt_code: string; program_id: string; tx_hash: string; amount_usdc: number; created_at: string; commitment: string | null;
  leaf_index: number | null; commitment_tx_hash: string | null;
};

const toProgramRow = (p: Program): ProgramRow => ({
  id: p.id, created_at: p.createdAt, name: p.name, worship_type: p.worshipType, city: p.city, description: p.description,
  target_idr: p.targetIdr, idr_per_usdc: p.idrPerUsdc, stages: p.stages, preset: p.preset, stewards: p.stewards,
  approvals_target: p.approvalsTarget, creator: p.creator, approver_account: p.approverAccount,
  approver_tx_hash: p.approverTxHash, escrow_contract_id: p.escrowContractId, deploy_tx_hash: p.deployTxHash,
  payout_account: p.payoutAccount,
});
const fromProgramRow = (r: ProgramRow): Program => ({
  id: r.id, createdAt: r.created_at, name: r.name, worshipType: r.worship_type, city: r.city, description: r.description,
  targetIdr: Number(r.target_idr), idrPerUsdc: Number(r.idr_per_usdc), stages: r.stages, preset: r.preset,
  stewards: r.stewards, approvalsTarget: r.approvals_target, creator: r.creator, approverAccount: r.approver_account,
  approverTxHash: r.approver_tx_hash, escrowContractId: r.escrow_contract_id, deployTxHash: r.deploy_tx_hash,
  payoutAccount: r.payout_account,
});
const toDonationRow = (d: Donation): DonationRow => ({
  receipt_code: d.receiptCode, program_id: d.programId, tx_hash: d.txHash, amount_usdc: d.amountUsdc,
  created_at: d.createdAt, commitment: d.commitment, leaf_index: d.leafIndex, commitment_tx_hash: d.commitmentTxHash,
});
const fromDonationRow = (r: DonationRow): Donation => ({
  receiptCode: r.receipt_code, programId: r.program_id, txHash: r.tx_hash, amountUsdc: Number(r.amount_usdc),
  createdAt: r.created_at, commitment: r.commitment, leafIndex: r.leaf_index, commitmentTxHash: r.commitment_tx_hash,
});

class SupabaseStore implements Store {
  constructor(private db: SupabaseClient) {}
  async insertProgram(p: Program) {
    const { error } = await this.db.from("programs").insert(toProgramRow(p));
    if (error) throw new Error(`Supabase insert program: ${error.message}`);
  }
  async getProgram(id: string) {
    const { data, error } = await this.db.from("programs").select("*").eq("id", id).maybeSingle();
    if (error) throw new Error(`Supabase get program: ${error.message}`);
    return data ? fromProgramRow(data as ProgramRow) : null;
  }
  async listPrograms() {
    const { data, error } = await this.db.from("programs").select("*").order("created_at", { ascending: false });
    if (error) throw new Error(`Supabase list programs: ${error.message}`);
    return (data as ProgramRow[]).map(fromProgramRow);
  }
  async insertDonation(d: Donation) {
    const { error } = await this.db.from("donations").upsert(toDonationRow(d), { onConflict: "tx_hash", ignoreDuplicates: true });
    if (error) throw new Error(`Supabase insert donation: ${error.message}`);
    const { data, error: readError } = await this.db.from("donations").select("*").eq("tx_hash", d.txHash).single();
    if (readError) throw new Error(`Supabase read donation: ${readError.message}`);
    return fromDonationRow(data as DonationRow);
  }
  async getDonationByCode(receiptCode: string) {
    const { data, error } = await this.db.from("donations").select("*").eq("receipt_code", receiptCode).maybeSingle();
    if (error) throw new Error(`Supabase get donation by code: ${error.message}`);
    return data ? fromDonationRow(data as DonationRow) : null;
  }
  async getDonationByTx(txHash: string) {
    const { data, error } = await this.db.from("donations").select("*").eq("tx_hash", txHash).maybeSingle();
    if (error) throw new Error(`Supabase get donation: ${error.message}`);
    return data ? fromDonationRow(data as DonationRow) : null;
  }
  async listDonations(programId: string) {
    const { data, error } = await this.db
      .from("donations").select("*").eq("program_id", programId).order("created_at", { ascending: false });
    if (error) throw new Error(`Supabase list donations: ${error.message}`);
    return (data as DonationRow[]).map(fromDonationRow);
  }
  async getStage(programId: string, stage: number) {
    const { data, error } = await this.db.from("stages").select("data").eq("program_id", programId).eq("stage", stage).maybeSingle();
    if (error) throw new Error(`Supabase get stage: ${error.message}`);
    return (data?.data as StageState) ?? null;
  }
  async listStages(programId: string) {
    const { data, error } = await this.db.from("stages").select("data").eq("program_id", programId).order("stage");
    if (error) throw new Error(`Supabase list stages: ${error.message}`);
    return (data as { data: StageState }[]).map((r) => r.data);
  }
  async saveStage(st: StageState) {
    const { error } = await this.db
      .from("stages")
      .upsert({ program_id: st.programId, stage: st.stage, data: st, updated_at: new Date().toISOString() });
    if (error) throw new Error(`Supabase save stage: ${error.message}`);
  }
}

// --- Local JSON file, used when Supabase env is missing (dev only; Vercel needs Supabase) ---

type FileData = { programs: Program[]; donations: Donation[]; stages?: StageState[] };

class FileStore implements Store {
  constructor(private file: string) {}
  private async read(): Promise<FileData> {
    try {
      return JSON.parse(await readFile(this.file, "utf8"));
    } catch {
      return { programs: [], donations: [], stages: [] };
    }
  }
  private async write(d: FileData) {
    await mkdir(path.dirname(this.file), { recursive: true });
    await writeFile(this.file, JSON.stringify(d, null, 2));
  }
  async insertProgram(p: Program) {
    const d = await this.read();
    d.programs.push(p);
    await this.write(d);
  }
  async getProgram(id: string) {
    return (await this.read()).programs.find((p) => p.id === id) ?? null;
  }
  async listPrograms() {
    return (await this.read()).programs.toSorted((a, b) => b.createdAt.localeCompare(a.createdAt));
  }
  async insertDonation(don: Donation) {
    const d = await this.read();
    const existing = d.donations.find((x) => x.txHash === don.txHash);
    if (existing) return existing;
    d.donations.push(don);
    await this.write(d);
    return don;
  }
  async getDonationByCode(receiptCode: string) {
    return (await this.read()).donations.find((x) => x.receiptCode === receiptCode) ?? null;
  }
  async getDonationByTx(txHash: string) {
    return (await this.read()).donations.find((x) => x.txHash === txHash) ?? null;
  }
  async listDonations(programId: string) {
    return (await this.read()).donations
      .filter((x) => x.programId === programId)
      .toSorted((a, b) => b.createdAt.localeCompare(a.createdAt));
  }
  async getStage(programId: string, stage: number) {
    return (await this.read()).stages?.find((x) => x.programId === programId && x.stage === stage) ?? null;
  }
  async listStages(programId: string) {
    return ((await this.read()).stages ?? []).filter((x) => x.programId === programId).toSorted((a, b) => a.stage - b.stage);
  }
  async saveStage(st: StageState) {
    const d = await this.read();
    d.stages = [...(d.stages ?? []).filter((x) => !(x.programId === st.programId && x.stage === st.stage)), st];
    await this.write(d);
  }
}

let store: Store | undefined;
export function getStore(): Store {
  if (store) return store;
  const url = optionalEnv("NEXT_PUBLIC_SUPABASE_URL");
  const key = optionalEnv("SUPABASE_SERVICE_ROLE_KEY");
  store = url && key
    ? new SupabaseStore(createClient(url, key, { auth: { persistSession: false } }))
    : new FileStore(path.join(process.cwd(), ".data", "store.json"));
  return store;
}
