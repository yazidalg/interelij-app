import "server-only";
import { Keypair } from "@stellar/stellar-sdk";
import { PRESETS, houseConflict, idrToUsdc, type CreateProgramInput, type Program } from "@/lib/program";
import { serverEnv } from "./env";
import { getIdrRate } from "./fx";
import { createApproverAccount } from "./stellar";
import { getStore } from "./store";
import { deployMultiRelease } from "./trustless-work";

/** On-chain setup succeeded but the database write did not. */
export class ProgramSaveError extends Error {}

/** A steward already serves another house of worship (see houseConflict). Nothing was created. */
export class HouseConflictError extends Error {}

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
  // Stage sizes in USDC use today's market rate (stored on the program); payouts use the provider's quote.
  const idrPerUsdc = (await getIdrRate()).idrPerUsdc;
  const stages = input.stages.map((s) => ({ ...s, amountUsdc: idrToUsdc(s.amountIdr, idrPerUsdc) }));
  if (stages.some((s) => s.amountUsdc < 0.01)) throw new RangeError("Each stage must be worth at least 0.01 USDC");
  // Checked before any transaction, so a refused program costs nothing on chain.
  const conflict = houseConflict(input, await getStore().listPrograms());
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
    city: input.city,
    description: input.description,
    targetIdr: input.targetIdr,
    idrPerUsdc,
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
    await getStore().insertProgram(program);
  } catch (e) {
    // The escrow exists on chain at this point; say so instead of implying nothing happened.
    console.error("program saved on chain but not in the database", { id, escrow: escrow.contractId }, e);
    throw new ProgramSaveError(
      `The escrow was created on Stellar (${escrow.contractId}) but saving the program failed. Do not create it again; contact support with this escrow id.`,
    );
  }
  return program;
}
