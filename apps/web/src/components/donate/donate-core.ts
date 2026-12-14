import { postJson } from "@/lib/errors";
import { saveNote } from "@/lib/notes";
import type { Donation } from "@/lib/program";
import { commitmentOf, randomFieldElement, type DepositNote } from "@/lib/zk";

export type DonationReceipt = { donation: Donation; note: DepositNote };

/** Moves `amount` USDC from the donor's wallet into the escrow and resolves to the confirmed transaction hash. */
export type SendUsdc = (escrowContractId: string, amount: number) => Promise<string>;

/**
 * One donation, whichever wallet pays (passkey smart wallet or a Stellar wallet such as Freighter): make the
 * deposit note, send the USDC, then record the transaction and register the commitment.
 */
export async function donateWith(input: {
  programId: string;
  escrowContractId: string;
  amount: number;
  send: SendUsdc;
  onRecording?: () => void;
}): Promise<DonationReceipt> {
  // The secret never leaves this browser; only Poseidon(secret, nullifier) goes to the server and chain.
  const note: DepositNote = { programId: input.programId, secret: randomFieldElement(), nullifier: randomFieldElement() };
  saveNote(note);
  const txHash = await input.send(input.escrowContractId, input.amount);
  input.onRecording?.();
  const json = await postJson<{ donation: Donation }>(`/api/programs/${input.programId}/donations`, {
    txHash,
    commitment: commitmentOf(note).toString(),
  });
  saveNote(note, json.donation.receiptCode);
  return { donation: json.donation, note };
}
