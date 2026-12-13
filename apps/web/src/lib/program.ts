import { StrKey } from "@stellar/stellar-sdk";
import { z } from "zod";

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

export const createProgramSchema = z
  .object({
    name: z.string().trim().min(3).max(120),
    worshipType: z.enum(WORSHIP_TYPES),
    city: z.string().trim().min(2).max(80),
    description: z.string().trim().min(10).max(2000),
    targetIdr: z.number().int().positive(),
    stages: z
      .array(z.object({ title: z.string().trim().min(3).max(120), amountIdr: z.number().int().positive() }))
      .length(2),
    preset: z.literal("collective-2-of-3"),
    stewards: z.array(gAddress).length(3),
    creator: gAddress,
  })
  .refine((p) => new Set(p.stewards).size === p.stewards.length, { message: "Stewards must be distinct", path: ["stewards"] })
  .refine((p) => p.stewards.includes(p.creator), { message: "The creating steward must be one of the three stewards", path: ["stewards"] })
  .refine((p) => p.stages.reduce((s, x) => s + x.amountIdr, 0) === p.targetIdr, {
    message: "Stage amounts must add up to the rupiah target",
    path: ["stages"],
  });

export type CreateProgramInput = z.infer<typeof createProgramSchema>;

/**
 * One steward account, one house of worship (even under the same foundation, and never across faiths).
 * A house is its faith, its city and its board of stewards: a board may run several programs for its own house,
 * but an account already on another house's board cannot join this one. Returns the reason, or null.
 */
export function houseConflict(
  input: Pick<CreateProgramInput, "worshipType" | "city" | "stewards">,
  existing: Pick<Program, "name" | "worshipType" | "city" | "stewards">[],
): string | null {
  const city = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");
  for (const p of existing) {
    const shared = input.stewards.filter((s) => p.stewards.includes(s));
    if (!shared.length) continue;
    const sameBoard = p.stewards.length === input.stewards.length && p.stewards.every((s) => input.stewards.includes(s));
    if (p.worshipType === input.worshipType && city(p.city) === city(input.city) && sameBoard) continue;
    return `Steward ${shared[0].slice(0, 4)}…${shared[0].slice(-4)} already serves another house of worship (${p.name}). Each steward account serves one house of worship only; use a separate account for this one.`;
  }
  return null;
}

/** Rupiah to USDC at an indicative rate, rounded to cents (Trustless Work takes plain numbers). */
export function idrToUsdc(idr: number, idrPerUsdc: number): number {
  return Math.round((idr / idrPerUsdc) * 100) / 100;
}

export type Stage = { title: string; amountIdr: number; amountUsdc: number };

export type Program = {
  id: string;
  createdAt: string;
  name: string;
  worshipType: WorshipType;
  city: string;
  description: string;
  targetIdr: number;
  idrPerUsdc: number;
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
};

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
};

export const formatIdr = (n: number) => `Rp ${n.toLocaleString("id-ID")}`;
// USDC amounts follow the language switch (1,600 USDC in English, 1.600 USDC in Indonesian). useLang() sets the
// locale while rendering, so a whole tree formats alike; the server and the first (hydrating) render use English.
let numberLocale = "en-US";
export const setNumberLocale = (locale: string) => {
  numberLocale = locale;
};
export const formatUsdc = (n: number, locale = numberLocale) => `${n.toLocaleString(locale, { maximumFractionDigits: 2 })} USDC`;

/** A Gaian (or labelled mock) USDC to IDR payout for a released stage. */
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
};

/** Approve-milestone XDR collecting steward signatures before it is submitted (2 of 3). */
export type PendingApproval = { xdr: string; signers: string[]; createdAt: string; expiresAt: string };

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
