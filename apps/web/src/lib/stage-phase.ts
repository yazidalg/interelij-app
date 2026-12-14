// One stage status for every page (public dashboard, steward board, donor app, program page, lookup), so a stage
// never reads "objections open" in one place and "awaiting approval" in another. Pure: safe on server and client.
import type { StageView } from "@/lib/server/program-view";

export type StagePhase =
  /** Not requested yet. */
  | "waiting"
  /** Requested with an invoice; donors can object anonymously. */
  | "objections"
  /** Objection window closed without a hold; waiting for 2 of 3 steward signatures. */
  | "approval"
  /** A third or more of donors objected (or the escrow milestone is disputed). */
  | "held"
  /** Approved on chain; release and rupiah payout under way. */
  | "approved"
  /** Released from escrow to the payout account. */
  | "released";

/** The parts of a StageView the phase depends on (the lookup API sends this much to the browser). */
export type PhaseInput = Pick<StageView, "status"> & {
  state: { status: string } | null;
  objections: { held: boolean; windowOpen?: boolean } | null;
};

export function stagePhase(v: PhaseInput): StagePhase {
  if (v.status === "released" || v.state?.status === "released") return "released";
  if (v.status === "approved" || v.state?.status === "approved") return "approved";
  if (v.status === "disputed" || v.objections?.held) return "held";
  if (!v.state) return "waiting";
  // Window state unknown (registry read failed): say objections are open rather than guess it closed.
  return v.objections?.windowOpen === false ? "approval" : "objections";
}

export const PHASE: Record<StagePhase, { en: string; id: string; pill: string }> = {
  waiting: { en: "Not requested yet", id: "Belum diajukan", pill: "pill-locked" },
  objections: { en: "Objections open", id: "Masa keberatan", pill: "pill-pending" },
  approval: { en: "Awaiting approval", id: "Menunggu persetujuan", pill: "pill-pending" },
  held: { en: "On hold", id: "Ditahan", pill: "pill-held" },
  approved: { en: "Approved, releasing", id: "Disetujui, dicairkan", pill: "pill-pending" },
  released: { en: "Released", id: "Sudah cair", pill: "pill-released" },
};

/** Phases where stewards can still sign the approval (held stages are blocked by the approval routes). */
export const signable = (p: StagePhase) => p === "objections" || p === "approval";

/** Donors needed to hold a stage: one third of registered deposits, at least one. */
export const holdThreshold = (donors: number) => Math.max(1, Math.ceil(donors / 3));
