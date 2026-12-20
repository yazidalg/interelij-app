import "server-only";
import { Keypair } from "@stellar/stellar-sdk";
import { countryOf, fiatToUsdc } from "@/lib/asean";
import { PRESETS, houseConflict, programFinished, runningLimit, sameHouse, type CreateProgramInput, type Program } from "@/lib/program";
import { optionalEnv, serverEnv } from "./env";
import { getFiatRate } from "./fx";
import { createApproverAccount } from "./stellar";
import { bindEscrow, deployStewardAccount } from "./steward-account";
import { setProgramEscrow } from "./registry";
import { ASEAN_MIGRATION, getStore } from "./store";
import { deployMultiRelease } from "./trustless-work";

/** On-chain setup succeeded but the database write did not. */
export class ProgramSaveError extends Error {}

/** A steward already serves another house of worship (see houseConflict). Nothing was created. */
export class HouseConflictError extends Error {}

/** The house's programs that are still running (not every stage released). */
export async function runningFor(house: Parameters<typeof sameHouse>[0], all: Program[]): Promise<Program[]> {
  const store = getStore();
  const mine = all.filter((p) => sameHouse(p, house));
  const states = await Promise.all(mine.map((p) => store.listStages(p.id)));
  return mine.filter((p, i) => !programFinished(p, states[i]));
}

/** The database cannot store this program's country yet (migration not applied). Nothing was created. */
export class MigrationPendingError extends Error {}

const newProgramId = () => {
  const a = "abcdefghjkmnpqrstuvwxyz23456789";
  return Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => a[b % a.length]).join("");
};

/** Smallest donation a version 2 program accepts (1 USDC, 7 decimals): cheap fake donors cannot pad the anonymity set. */
const MIN_DONATION_UNITS = BigInt(10_000_000);

/** Version 2 needs the steward-account wasm and the v3 registry; without both, programs are created as version 1. */
export function versionTwoSetup() {
  const wasmHash = optionalEnv("STEWARD_ACCOUNT_WASM_HASH");
  const registry = optionalEnv("NEXT_PUBLIC_REGISTRY_V3_CONTRACT_ID");
  return wasmHash && registry ? { wasmHash, registry } : null;
}

/**
 * Creates a program. Version 2: the steward-account contract (approver; enforces the objection hold on chain), then
 * the Trustless Work escrow naming it, then binding the escrow to the account. Version 1: the stewards' 2-of-3
 * classic approver account, then the Trustless Work multi-release escrow
 * (one milestone per stage, receiver = payout account), then the DB row. The release signer pays for both txs.
 */
export async function createProgram(input: CreateProgramInput): Promise<Program> {
  const preset = PRESETS[input.preset];
  const { code: country, currency } = countryOf(input.country)!;
  // Stage sizes in USDC use today's market rate (stored on the program); payouts use the provider's quote.
  const fiatPerUsdc = (await getFiatRate(currency)).perUsdc;
  const stages = input.stages.map((s) => ({ ...s, amountUsdc: fiatToUsdc(s.amountFiat, fiatPerUsdc) }));
  if (stages.some((s) => s.amountUsdc < 0.01)) throw new RangeError("Each stage must be worth at least 0.01 USDC");
  // Checked before any transaction, so a refused program costs nothing on chain.
  const store = getStore();
  if (country !== "ID" && !(await store.acceptsAnyCountry())) {
    throw new MigrationPendingError(
      `Programs outside Indonesia are not enabled yet: the database needs migration ${ASEAN_MIGRATION}. Nothing was created.`,
    );
  }
  const all = await store.listPrograms();
  const conflict = houseConflict(input, all) ?? runningLimit(await runningFor(input, all));
  if (conflict) throw new HouseConflictError(conflict);

  const releaseSigner = Keypair.fromSecret(serverEnv("RELEASE_SIGNER_SECRET"));
  const payoutAccount = serverEnv("PAYOUT_ACCOUNT_PUBLIC_KEY");
  const id = newProgramId();

  const v2 = versionTwoSetup();
  const approver = v2
    ? await deployStewardAccount({
        wasmHash: v2.wasmHash,
        stewards: input.stewards,
        threshold: preset.approvalsTarget,
        registry: v2.registry,
        program: id,
        admin: releaseSigner,
      }).then((a) => ({ publicKey: a.contractId, txHash: a.txHash }))
    : await createApproverAccount(input.stewards, preset.approvalsTarget, releaseSigner);
  const escrow = await deployMultiRelease(
    {
      engagementId: `interelij-${id}`,
      title: input.name,
      description: `${input.city}: ${input.description}`.slice(0, 500),
      approver: approver.publicKey,
      releaseSigner: releaseSigner.publicKey(),
      milestones: stages.map((s) => ({ description: s.title, amount: s.amountUsdc, receiver: payoutAccount })),
    },
    releaseSigner,
  );
  if (v2) {
    await bindEscrow(releaseSigner, approver.publicKey, escrow.contractId);
    // donate() only pays into this escrow, and only while its TW approver is still this steward account.
    await setProgramEscrow(v2.registry, id, escrow.contractId, approver.publicKey, MIN_DONATION_UNITS);
  }

  const program: Program = {
    id,
    createdAt: new Date().toISOString(),
    name: input.name,
    worshipType: input.worshipType,
    country,
    currency,
    city: input.city,
    description: input.description,
    targetFiat: input.targetFiat,
    fiatPerUsdc,
    stages,
    preset: input.preset,
    stewards: input.stewards,
    approvalsTarget: preset.approvalsTarget,
    creator: input.creator,
    approverAccount: approver.publicKey,
    approverTxHash: approver.txHash,
    escrowContractId: escrow.contractId,
    deployTxHash: escrow.txHash,
    payoutAccount,
    ...(v2 ? { version: 2 as const, registryContractId: v2.registry } : {}),
  };
  try {
    await store.insertProgram(program);
  } catch (e) {
    // The escrow exists on chain at this point; say so instead of implying nothing happened.
    console.error("program saved on chain but not in the database", { id, escrow: escrow.contractId }, e);
    throw new ProgramSaveError(
      `The escrow was created on Stellar (${escrow.contractId}) but saving the program failed. Do not create it again; contact support with this escrow id.`,
    );
  }
  return program;
}
