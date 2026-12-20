import { postJson } from "@/lib/errors";
import { saveNote } from "@/lib/notes";
import type { Donation } from "@/lib/program";
import { commitmentOf, randomFieldElement, type DepositNote } from "@/lib/zk";

export type DonationReceipt = { donation: Donation; note: DepositNote };

/**
 * Moves `amount` USDC from the donor's wallet into the escrow and resolves to the confirmed transaction hash.
 * Version 2 programs send through the registry's donate(), which also registers `commitment` in the same transaction;
 * version 1 programs ignore it (the backend registers it afterwards).
 */
export type SendUsdc = (escrowContractId: string, amount: number, commitment: bigint) => Promise<string>;

/**
 * One donation, whichever wallet pays (passkey smart wallet or a Stellar wallet such as Freighter): make the
 * deposit note, send the USDC (with the commitment, for version 2 programs), then record the transaction.
 */
export async function donateWith(input: {
  programId: string;
  escrowContractId: string;
  amount: number;
  send: SendUsdc;
  /** Where the donor lives (a DONOR_COUNTRIES code), only when they agreed to share it. */
  country?: string | null;
  onRecording?: () => void;
}): Promise<DonationReceipt> {
  // The secret never leaves this browser; only Poseidon(secret, nullifier) goes to the server and chain.
  const note: DepositNote = { programId: input.programId, secret: randomFieldElement(), nullifier: randomFieldElement() };
  saveNote(note);
  const commitment = commitmentOf(note);
  const txHash = await input.send(input.escrowContractId, input.amount, commitment);
  input.onRecording?.();
  const json = await postJson<{ donation: Donation }>(`/api/programs/${input.programId}/donations`, {
    txHash,
    commitment: commitment.toString(),
    ...(input.country ? { country: input.country } : {}),
  });
  saveNote(note, json.donation.receiptCode);
  return { donation: json.donation, note };
}
