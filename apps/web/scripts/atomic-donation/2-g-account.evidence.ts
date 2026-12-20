import { Keypair, TransactionBuilder, nativeToScVal } from "@stellar/stellar-sdk";
import { expect, it } from "vitest";
import { buildDonationTx, parseDonationTx } from "@/app/api/donate/donation-tx";
import { publicConfig } from "@/lib/config";
import { readContract, sendUsdc, submitSignedXdr } from "@/lib/server/stellar";
import { verifyAtomicDonation } from "@/lib/server/registry";
import { commitmentOf, randomFieldElement } from "@/lib/zk";
import { asProgram, expertTx, freshDonorAccount, readProgram, recordEvidence } from "./common";

// Step 2: a Freighter-style donor (a G-account keypair stands in for the Freighter extension's signature) gives
// 2 USDC to the version 2 program through the app's own code: buildDonationTx (Horizon checks + simulation of
// registry donate), the wallet's signature, parseDonationTx (the submit route's strict check), submitSignedXdr, and
// verifyAtomicDonation (the donations route: leaf index from the tx's donated event).

it("G-account donor: one tx moves USDC into the escrow and appends the commitment", async () => {
  const program = asProgram(readProgram());
  const donor = await freshDonorAccount();
  const faucet = Keypair.fromSecret(process.env.DEMO_FAUCET_SECRET || process.env.RELEASE_SIGNER_SECRET!);
  await sendUsdc(faucet, donor.publicKey(), 3);

  const leavesBefore = Number(
    await readContract(program.registryContractId, "donor_count", [nativeToScVal(program.id, { type: "symbol" })]),
  );
  const commitment = commitmentOf({ secret: randomFieldElement(), nullifier: randomFieldElement() });

  const unsigned = await buildDonationTx(donor.publicKey(), program, 2, commitment);
  const tx = TransactionBuilder.fromXdr(unsigned, publicConfig.networkPassphrase);
  tx.sign(donor);
  const signed = tx.toXdr();
  expect(parseDonationTx(signed, program)).toMatchObject({ from: donor.publicKey(), amountUsdc: 2, commitment });
  const hash = await submitSignedXdr(signed);
  console.log("G-account donate", expertTx(hash));

  const verified = await verifyAtomicDonation(hash, program, commitment);
  expect(verified.amountUsdc).toBe(2);
  expect(verified.leafIndex).toBe(leavesBefore);
  recordEvidence("gAccountDonation", { txHash: hash, donor: donor.publicKey(), commitment: commitment.toString(), ...verified });
});
