import "server-only";
import { Keypair } from "@stellar/stellar-sdk";
import { countryOf, fiatToUsdc } from "@/lib/asean";
import { PRESETS, houseConflict, type CreateProgramInput, type Program } from "@/lib/program";
import { serverEnv } from "./env";
import { getFiatRate } from "./fx";
import { createApproverAccount } from "./stellar";
import { ASEAN_MIGRATION, getStore } from "./store";
import { deployMultiRelease } from "./trustless-work";

/** On-chain setup succeeded but the database write did not. */
export class ProgramSaveError extends Error {}

/** A steward already serves another house of worship (see houseConflict). Nothing was created. */
export class HouseConflictError extends Error {}

/** The database cannot store this program's country yet (migration not applied). Nothing was created. */
export class MigrationPendingError extends Error {}

const newProgramId = () => {
  const a = "abcdefghjkmnpqrstuvwxyz23456789";
  return Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => a[b % a.length]).join("");
};

/**
 * Creates a program: the stewards' 2-of-3 approver account, then the Trustless Work multi-release escrow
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
  const conflict = houseConflict(input, await store.listPrograms());
  if (conflict) throw new HouseConflictError(conflict);

  const releaseSigner = Keypair.fromSecret(serverEnv("RELEASE_SIGNER_SECRET"));
  const payoutAccount = serverEnv("PAYOUT_ACCOUNT_PUBLIC_KEY");
  const id = newProgramId();

  const approver = await createApproverAccount(input.stewards, preset.approvalsTarget, releaseSigner);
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
