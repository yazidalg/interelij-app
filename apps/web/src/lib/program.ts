import { publicConfig } from "@/lib/config";
import { StrKey } from "@stellar/stellar-sdk";
import { z } from "zod";
import { COUNTRY_CODES, countryOf, type CountryCode, type Currency } from "./asean";
import type { PriceGuardRecord } from "./price-guard";

// "temple" is a pura (Hindu temple); klenteng and synagogue need migration 20261214000001_more_faiths.sql.
export const WORSHIP_TYPES = ["mosque", "church", "temple", "vihara", "klenteng", "synagogue", "other"] as const;
export type WorshipType = (typeof WORSHIP_TYPES)[number];

/** Display names, as in the prototype: the Indonesian name is used in both languages, with an English gloss. */
export const FAITHS: Record<WorshipType, { label: string; en: string; id: string }> = {
  mosque: { label: "Masjid", en: "Mosque, musala", id: "Islam" },
  church: { label: "Gereja", en: "Church", id: "Kristen, Katolik" },
  temple: { label: "Pura", en: "Hindu temple", id: "Hindu" },
  vihara: { label: "Vihara", en: "Buddhist temple", id: "Buddha" },
  klenteng: { label: "Klenteng", en: "Chinese temple", id: "Konghucu, Tao" },
  synagogue: { label: "Sinagoga", en: "Synagogue", id: "Yahudi" },
  other: { label: "Rumah ibadah", en: "House of worship", id: "Rumah ibadah" },
};
export const faith = (w: string) => FAITHS[w as WorshipType] ?? FAITHS.other;

export const PRESETS = {
  "collective-2-of-3": { label: "Collective trust 2 of 3", stewards: 3, approvalsTarget: 2 },
} as const;
export type PresetId = keyof typeof PRESETS;

const gAddress = z.string().trim().refine((s) => StrKey.isValidEd25519PublicKey(s), "Must be a Stellar G-address");

/** A positive amount in the program's currency: whole units, or cents for currencies that use them (checked below). */
const fiatAmount = z.number().positive().refine((n) => Math.abs(n * 100 - Math.round(n * 100)) < 1e-6, "At most 2 decimals");
/** Compare money in cents, so 0.1 + 0.2 adds up to 0.3. */
const cents = (n: number) => Math.round(n * 100);

export const createProgramSchema = z
  .object({
    name: z.string().trim().min(3).max(120),
    worshipType: z.enum(WORSHIP_TYPES),
    country: z.enum(COUNTRY_CODES).default("ID"),
    city: z.string().trim().min(2).max(80),
    description: z.string().trim().min(10).max(2000),
    /** Target in the country's currency (rupiah for Indonesia). */
    targetFiat: fiatAmount,
    stages: z.array(z.object({ title: z.string().trim().min(3).max(120), amountFiat: fiatAmount })).length(2),
    preset: z.literal("collective-2-of-3"),
    stewards: z.array(gAddress).length(3),
    creator: gAddress,
  })
  .refine((p) => new Set(p.stewards).size === p.stewards.length, { message: "Stewards must be distinct", path: ["stewards"] })
  .refine((p) => p.stewards.includes(p.creator), { message: "The creating steward must be one of the three stewards", path: ["stewards"] })
  .refine(
    (p) => countryOf(p.country)!.fiatDecimals === 2 || [p.targetFiat, ...p.stages.map((s) => s.amountFiat)].every(Number.isInteger),
    { message: "Use whole amounts for this currency", path: ["targetFiat"] },
  )
  .refine((p) => p.stages.reduce((s, x) => s + cents(x.amountFiat), 0) === cents(p.targetFiat), {
    message: "Stage amounts must add up to the target",
    path: ["stages"],
  });

export type CreateProgramInput = z.infer<typeof createProgramSchema>;

/**
 * One steward account, one house of worship (even under the same foundation, and never across faiths or countries).
 * A house is its faith, its country, its city and its board of stewards: a board may run several programs for its own house,
 * but an account already on another house's board cannot join this one. Returns the reason, or null.
 */
type HouseKey = Pick<CreateProgramInput, "worshipType" | "city" | "stewards"> & { country?: string };

/** Same house of worship: the same faith, country, city and board of stewards. */
export function sameHouse(a: HouseKey, b: HouseKey): boolean {
  const city = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");
  const sameBoard = a.stewards.length === b.stewards.length && a.stewards.every((s) => b.stewards.includes(s));
  return a.worshipType === b.worshipType && (a.country ?? "ID") === (b.country ?? "ID") && city(a.city) === city(b.city) && sameBoard;
}

export function houseConflict(
  input: HouseKey,
  existing: Pick<Program, "name" | "worshipType" | "city" | "stewards" | "country">[],
): string | null {
  for (const p of existing) {
    const shared = input.stewards.filter((s) => p.stewards.includes(s));
    if (!shared.length) continue;
    if (sameHouse(p, input)) continue;
    return `Steward ${shared[0].slice(0, 4)}…${shared[0].slice(-4)} already serves another house of worship (${p.name}). Each steward account serves one house of worship only; use a separate account for this one.`;
  }
  return null;
}

/** A house of worship runs at most this many programs at the same time. */
export const MAX_RUNNING_PROGRAMS = 3;

/** A program is finished once every stage is released (as on the house page); until then it is running. */
export const programFinished = (p: Pick<Program, "stages">, states: Pick<StageState, "stage" | "status">[]) =>
  p.stages.length > 0 && p.stages.every((_, i) => states.some((s) => s.stage === i && s.status === "released"));

/** Refuses a new program while its house already runs MAX_RUNNING_PROGRAMS. `running` are that house's running programs. */
export function runningLimit(running: Pick<Program, "name">[]): string | null {
  if (running.length < MAX_RUNNING_PROGRAMS) return null;
  return `This house of worship already runs ${running.length} programs (${running.map((p) => p.name).join(", ")}), the most at one time. A new program can start once one of them has released all its stages.`;
}

/** A stage's amount in the program's currency, and its USDC size fixed at creation. */
export type Stage = { title: string; amountFiat: number; amountUsdc: number };

export type Program = {
  id: string;
  createdAt: string;
  name: string;
  worshipType: WorshipType;
  /** Where the house of worship is; its payouts are in that country's currency. */
  country: CountryCode;
  currency: Currency;
  city: string;
  description: string;
  /** Target in `currency`, and the market rate (currency per USDC) used to size the stages in USDC. */
  targetFiat: number;
  fiatPerUsdc: number;
  stages: Stage[];
  preset: PresetId;
  stewards: string[];
  approvalsTarget: number;
  creator: string;
  /** Classic account holding the stewards as signers; the escrow's TW `approver` role. */
  approverAccount: string;
  approverTxHash: string;
  escrowContractId: string;
  deployTxHash: string;
  payoutAccount: string;
  /**
   * Absent (version 1): classic multisig approver, global registry, hold checked by the backend. Version 2 (Full Orbit):
   * approverAccount is the steward-account contract (hold enforced on chain) and donations use registryContractId's
   * atomic donate().
   */
  version?: 2;
  registryContractId?: string;
};

/** The registry holding this program's commitments and objections. */
export const programRegistryId = (p: Pick<Program, "registryContractId">) => p.registryContractId || publicConfig.registryContractId;

export type Donation = {
  receiptCode: string;
  programId: string;
  txHash: string;
  amountUsdc: number;
  createdAt: string;
  /** Poseidon(secret, nullifier) as a decimal string, registered in the registry contract by the backend. */
  commitment: string | null;
  /** Leaf position in the program's Merkle tree, and the registration tx. */
  leafIndex: number | null;
  commitmentTxHash: string | null;
  /** Where the donor lives, if they chose to share it (a DONOR_COUNTRIES code). Shown only as totals per country. */
  donorCountry?: string | null;
};

/** How copy names a currency: "rupiah" (the same word in English and Indonesian), else its code, e.g. "MYR". */
export const currencyWord = (currency: string) => (currency === "IDR" ? "rupiah" : currency);

// USDC amounts follow the language switch (1,600 USDC in English, 1.600 USDC in Indonesian). useLang() sets the
// locale while rendering, so a whole tree formats alike; the server and the first (hydrating) render use English.
let numberLocale = "en-US";
export const setNumberLocale = (locale: string) => {
  numberLocale = locale;
};
export const formatUsdc = (n: number, locale = numberLocale) => `${n.toLocaleString(locale, { maximumFractionDigits: 2 })} USDC`;

/** A Gaian (or labelled mock) USDC to local currency payout for a released stage. */
export type PayoutRecord = {
  mock: boolean;
  orderId: string;
  status: string;
  fiatAmount: number;
  fiatCurrency: string;
  settlementUsdc: number;
  exchangeRate: number;
  depositTxHash: string | null;
  updatedAt: string;
  /** Reflector USDC/USD read just before the payout. Null if the oracle could not be read. Never an IDR rate. */
  oracle: { usdcUsd: number; timestamp: string; contractId: string; stale: boolean } | null;
  /** Multi-oracle price guard result the payout passed (absent on payouts made before the guard). */
  priceGuard?: PriceGuardRecord;
};

/** Approve-milestone XDR collecting steward signatures before it is submitted (2 of 3). */
/**
 * An approval collecting steward signatures. Version 1: `xdr` is the approve transaction. Version 2: `xdr` is the
 * steward account's Soroban auth entry, and `preimage` (sent to stewards, not stored) is what their wallet signs.
 */
export type PendingApproval = { xdr: string; signers: string[]; createdAt: string; expiresAt: string; preimage?: string };

export type StageState = {
  programId: string;
  stage: number;
  status: "requested" | "approved" | "released";
  requestedBy: string;
  requestedAt: string;
  note: string;
  invoice: { url: string; name: string; contentType: string; sha256: string };
  /** Registry tx that opened objections for this stage, and the TW status/evidence tx. */
  windowTxHash: string;
  evidenceTxHash: string | null;
  approval: PendingApproval | null;
  approveTxHash: string | null;
  approvedAt: string | null;
  releaseTxHash: string | null;
  releasedAt: string | null;
  payout: PayoutRecord | null;
};

/** A file stored for a stage (invoice, paid receipt or work photo). */
export type StoredFile = { url: string; name: string; contentType: string; sha256: string };

/** What a steward posts after a stage is released: the paid receipt(s) and photos of the work. */
export type StageReport = {
  programId: string;
  stage: number;
  createdAt: string;
  createdBy: string;
  note: string;
  receipts: StoredFile[];
  photos: StoredFile[];
};

/** A verified anonymous objection, mirrored from the registry. Nothing in it identifies the donor. */
export type ObjectionRecord = {
  programId: string;
  stage: number;
  nullifierHash: string;
  txHash: string;
  countAfter: number;
  createdAt: string;
};
