import "server-only";
import { Keypair } from "@stellar/stellar-sdk";
import type { Program, StageReport, StageState } from "@/lib/program";
import { serverEnv } from "./env";
import { saveInvoice, saveReportFile } from "./files";
import { setObjectionWindow } from "./registry";
import { getStore } from "./store";
import { changeMilestoneStatus } from "./trustless-work";

/** A request the caller made that the stage lifecycle does not allow (mapped to 4xx by routes). */
export class StageError extends Error {
  constructor(message: string, readonly status: 400 | 401 | 403 | 404 | 409 | 410 | 423 = 409) {
    super(message);
  }
}

export async function loadProgramStage(programId: string, stage: number): Promise<{ program: Program; state: StageState | null }> {
  const store = getStore();
  const program = await store.getProgram(programId);
  if (!program) throw new StageError("Program not found", 404);
  if (!Number.isInteger(stage) || stage < 0 || stage >= program.stages.length) throw new StageError("No such stage", 404);
  return { program, state: await store.getStage(programId, stage) };
}

export function assertSteward(program: Program, address: string) {
  if (!program.stewards.includes(address)) throw new StageError("Only this program's stewards can do that", 403);
}

/**
 * A steward asks for a stage's funds: stores the invoice, opens the registry's objection window for the stage,
 * and records status + invoice link on the Trustless Work milestone. Stages go in order.
 */
export async function requestStage(input: { programId: string; stage: number; steward: string; note: string; invoice: File }) {
  const { program, state } = await loadProgramStage(input.programId, input.stage);
  assertSteward(program, input.steward);
  if (state) throw new StageError("This stage was already requested");
  if (input.stage > 0) {
    const prev = await getStore().getStage(program.id, input.stage - 1);
    if (prev?.status !== "released") throw new StageError(`Stage ${input.stage} must be released first`);
    // Donors see how the last stage's money was used before more is asked for.
    if (!(await getStore().getReport(program.id, input.stage - 1))) {
      throw new StageError(`Post the report for stage ${input.stage} first: the paid receipt and photos of the work`);
    }
  }

  const invoice = await saveInvoice(program.id, input.stage, input.invoice);
  const windowTxHash = await setObjectionWindow(program.id, input.stage, true);

  // The evidence link is a nice-to-have on chain; the request stands without it.
  let evidenceTxHash: string | null = null;
  try {
    const evidence = invoice.url.startsWith("/") ? `${process.env.NEXT_PUBLIC_APP_URL ?? ""}${invoice.url}` : invoice.url;
    evidenceTxHash = await changeMilestoneStatus(
      program.escrowContractId,
      input.stage,
      "requested",
      `${evidence} sha256:${invoice.sha256}`,
      Keypair.fromSecret(serverEnv("RELEASE_SIGNER_SECRET")),
    );
  } catch (e) {
    console.error("TW milestone status update failed", e);
  }

  const now = new Date().toISOString();
  const next: StageState = {
    programId: program.id,
    stage: input.stage,
    status: "requested",
    requestedBy: input.steward,
    requestedAt: now,
    note: input.note,
    invoice,
    windowTxHash,
    evidenceTxHash,
    approval: null,
    approveTxHash: null,
    approvedAt: null,
    releaseTxHash: null,
    releasedAt: null,
    payout: null,
  };
  await getStore().saveStage(next);
  return next;
}

export const MAX_REPORT_RECEIPTS = 4;
export const MAX_REPORT_PHOTOS = 8;

/**
 * After a stage is released, a steward posts the paid receipt(s) and photos of the work. One report per stage; it
 * unlocks the next stage's request. Files go to storage first, the row last, so a failed upload leaves nothing.
 */
export async function postReport(input: { programId: string; stage: number; steward: string; note: string; receipts: File[]; photos: File[] }) {
  const { program, state } = await loadProgramStage(input.programId, input.stage);
  assertSteward(program, input.steward);
  if (state?.status !== "released") throw new StageError("Only a released stage can be reported");
  const store = getStore();
  if (await store.getReport(program.id, input.stage)) throw new StageError("This stage already has its report");
  if (!input.receipts.length) throw new RangeError("Add the paid receipt");
  if (!input.photos.length) throw new RangeError("Add at least one photo of the work");
  if (input.receipts.length > MAX_REPORT_RECEIPTS) throw new RangeError(`At most ${MAX_REPORT_RECEIPTS} receipt files`);
  if (input.photos.length > MAX_REPORT_PHOTOS) throw new RangeError(`At most ${MAX_REPORT_PHOTOS} photos`);

  const receipts = await Promise.all(input.receipts.map((f) => saveReportFile(program.id, input.stage, "receipt", f)));
  const photos = await Promise.all(input.photos.map((f) => saveReportFile(program.id, input.stage, "photo", f)));
  const report: StageReport = {
    programId: program.id,
    stage: input.stage,
    createdAt: new Date().toISOString(),
    createdBy: input.steward,
    note: input.note,
    receipts,
    photos,
  };
  await store.insertReport(report);
  return report;
}
