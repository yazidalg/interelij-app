import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { houseId, cleanHouseFields, cleanHouseLinks, type HouseLinkKey, type HouseLinks, type HousePhoto, type HouseProfile } from "@/lib/house";
import type { CountryCode } from "@/lib/asean";
import type { WorshipType } from "@/lib/program";
import { isTestEnv } from "./env";
import { saveHousePhoto } from "./files";
import { loadViews } from "./overview";
import type { ProgramView } from "./program-view";
import { getStore, supabaseAdmin } from "./store";
import { isDonorCountry, type DonorCountry } from "@/lib/places";

// House of worship profiles, table houses (supabase/migrations/20261216000001_houses.sql). Until that migration
// is applied the pages still work from the programs alone, and saving answers 503 with what to apply.

export const HOUSES_MIGRATION = "20261216000001_houses.sql";

export class HouseError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

export interface HouseStore {
  /** False while the houses table is missing: profiles cannot be saved yet. */
  ready(): Promise<boolean>;
  get(id: string): Promise<HouseProfile | null>;
  save(h: HouseProfile): Promise<void>;
}

type Row = {
  id: string; stewards: string[]; name: string; address: string; about: string; photo_url: string | null;
  photo_name: string | null; photo_content_type: string | null; photo_sha256: string | null; links: HouseLinks | null; updated_at: string; updated_by: string;
};

const toRow = (h: HouseProfile): Row => ({
  id: h.id, stewards: h.stewards, name: h.name, address: h.address, about: h.about, photo_url: h.photo?.url ?? null,
  photo_name: h.photo?.name ?? null, photo_content_type: h.photo?.contentType ?? null, photo_sha256: h.photo?.sha256 ?? null, links: h.links,
  updated_at: h.updatedAt, updated_by: h.updatedBy,
});
const fromRow = (r: Row): HouseProfile => ({
  id: r.id, stewards: r.stewards, name: r.name, address: r.address, about: r.about,
  photo: r.photo_url ? { url: r.photo_url, name: r.photo_name ?? "", contentType: r.photo_content_type ?? "", sha256: r.photo_sha256 ?? "" } : null,
  links: r.links ?? {}, updatedAt: new Date(r.updated_at).toISOString(), updatedBy: r.updated_by,
});

export class MemoryHouseStore implements HouseStore {
  private houses = new Map<string, HouseProfile>();
  async ready() {
    return true;
  }
  async get(id: string) {
    const h = this.houses.get(id);
    return h ? { ...h } : null;
  }
  async save(h: HouseProfile) {
    this.houses.set(h.id, { ...h });
  }
}

/** Postgres "relation does not exist", or PostgREST's "table not in schema cache": the migration is not applied. */
const isMissingTable = (e: { code?: string; message?: string } | null) =>
  !!e && (e.code === "42P01" || e.code === "PGRST205" || (/houses/.test(e.message ?? "") && /does not exist|schema cache/.test(e.message ?? "")));

export class SupabaseHouseStore implements HouseStore {
  private missing = false;
  constructor(private db: SupabaseClient) {}

  private fallBack() {
    if (!this.missing) console.warn(`houses table not found: house profiles are read-only. Apply supabase/migrations/${HOUSES_MIGRATION}.`);
    this.missing = true;
  }

  async ready() {
    if (this.missing) return false;
    const { error } = await this.db.from("houses").select("id").limit(1);
    if (!error) return true;
    if (!isMissingTable(error)) throw new Error(`houses read failed: ${error.message}`);
    this.fallBack();
    return false;
  }

  async get(id: string) {
    if (this.missing) return null;
    const { data, error } = await this.db.from("houses").select("*").eq("id", id).maybeSingle<Row>();
    if (error) {
      if (!isMissingTable(error)) throw new Error(`houses read failed: ${error.message}`);
      this.fallBack();
      return null;
    }
    return data ? fromRow(data) : null;
  }

  async save(h: HouseProfile) {
    const { error } = await this.db.from("houses").upsert(toRow(h));
    if (!error) return;
    if (!isMissingTable(error)) throw new Error(`houses save failed: ${error.message}`);
    this.fallBack();
    throw new HouseError(`Saving profiles needs the database migration ${HOUSES_MIGRATION}. Ask the app owner to apply it.`, 503);
  }
}

// On globalThis: route handlers and pages are separate module graphs in dev, and the in-memory store (no Supabase)
// must be the same one for both.
const shared = globalThis as { __ijHouseStore?: HouseStore };
export function getHouseStore(): HouseStore {
  if (shared.__ijHouseStore) return shared.__ijHouseStore;
  const db = isTestEnv() ? null : supabaseAdmin();
  if (db) return (shared.__ijHouseStore = new SupabaseHouseStore(db));
  if (!isTestEnv()) console.warn("Supabase is not configured: keeping house profiles in memory.");
  return (shared.__ijHouseStore = new MemoryHouseStore());
}

/** Everything a house page shows: the saved profile (if any) and what its programs say. */
export type HouseView = {
  id: string;
  profile: HouseProfile | null;
  /** False while the houses migration is missing: the page shows, the form cannot save. */
  canSave: boolean;
  /** Name to show: the profile's, else the oldest program's. */
  name: string;
  worshipType: WorshipType;
  country: CountryCode;
  city: string;
  stewards: string[];
  /** Newest first. */
  views: ProgramView[];
  /** USDC given per donor country (only donors who shared it), largest first. Never per donation. */
  countries: { code: DonorCountry; usdc: number; donations: number }[];
  /** USDC from donors who did not share a country. */
  unknownUsdc: number;
};

const round2 = (n: number) => Math.round(n * 100) / 100;

/** Sums the shared donor countries of these programs on the server, so no single donation's country leaves it. */
async function donorCountries(views: ProgramView[]) {
  const store = getStore();
  const lists = await Promise.all(views.map((v) => store.listDonations(v.program.id).catch(() => [])));
  const by = new Map<DonorCountry, { usdc: number; donations: number }>();
  let counted = 0;
  for (const d of lists.flat()) {
    if (!isDonorCountry(d.donorCountry)) continue;
    const row = by.get(d.donorCountry) ?? { usdc: 0, donations: 0 };
    row.usdc += d.amountUsdc;
    row.donations += 1;
    by.set(d.donorCountry, row);
    counted += d.amountUsdc;
  }
  const total = views.reduce((s, v) => s + v.donations.reduce((n, d) => n + d.amountUsdc, 0), 0);
  const countries = [...by].map(([code, r]) => ({ code, usdc: round2(r.usdc), donations: r.donations })).sort((a, b) => b.usdc - a.usdc);
  return { countries, unknownUsdc: round2(Math.max(0, total - counted)) };
}

/** The house with this id, from its programs (newest first). Null when no program has this board. */
export async function loadHouse(id: string, views?: ProgramView[]): Promise<HouseView | null> {
  const mine = (views ?? (await loadViews()))
    .filter((v) => houseId(v.program.stewards) === id)
    .sort((a, b) => b.program.createdAt.localeCompare(a.program.createdAt));
  if (!mine.length) return null;
  const houses = getHouseStore();
  const [profile, canSave, given] = await Promise.all([houses.get(id), houses.ready(), donorCountries(mine)]);
  const oldest = mine[mine.length - 1].program;
  return {
    id,
    profile,
    canSave,
    name: profile?.name ?? oldest.name,
    worshipType: oldest.worshipType,
    country: oldest.country,
    city: oldest.city,
    stewards: oldest.stewards,
    views: mine,
    ...given,
  };
}

/** A steward of this house saves its profile. One steward is enough: nothing here moves money. */
export async function saveHouse(input: {
  id: string;
  steward: string;
  fields: { name?: unknown; address?: unknown; about?: unknown };
  links: Partial<Record<HouseLinkKey, unknown>>;
  photo: File | null;
  removePhoto: boolean;
}): Promise<HouseProfile> {
  const house = await loadHouse(input.id);
  if (!house) throw new HouseError("House of worship not found", 404);
  if (!house.stewards.includes(input.steward)) throw new HouseError("Only this house's stewards can edit its profile", 403);
  const houses = getHouseStore();
  if (!(await houses.ready())) {
    throw new HouseError(`Saving profiles needs the database migration ${HOUSES_MIGRATION}. Ask the app owner to apply it.`, 503);
  }
  const fields = cleanHouseFields(input.fields);
  const links = cleanHouseLinks(input.links);
  let photo: HousePhoto | null = input.removePhoto ? null : (house.profile?.photo ?? null);
  if (input.photo) photo = await saveHousePhoto(input.id, input.photo);
  const profile: HouseProfile = {
    id: input.id,
    stewards: [...house.stewards].sort(),
    ...fields,
    photo,
    links,
    updatedAt: new Date().toISOString(),
    updatedBy: input.steward,
  };
  await houses.save(profile);
  return profile;
}
