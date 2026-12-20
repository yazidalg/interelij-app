import { existsSync } from "node:fs";
import path from "node:path";
import { Keypair } from "@stellar/stellar-sdk";
import { expect, it } from "vitest";
import { publicConfig } from "@/lib/config";
import { readContract } from "@/lib/server/stellar";
import { setProgramEscrow } from "@/lib/server/registry";
import { deployMultiRelease } from "@/lib/server/trustless-work";
import { OUT_DIR, expertTx, freshDonorAccount, recordEvidence, writeProgram } from "./common";

// Step 1: a throwaway version 2 program. A real Trustless Work multi-release escrow (through the TW API, as the app
// deploys them) holding testnet USDC, then registry v3 set_program_escrow signed by the admin (release signer),
// through the same setProgramEscrow the app's program creation calls. Skipped when program.json already exists.

it("creates a version 2 program: TW escrow + set_program_escrow on registry v3", async () => {
  if (existsSync(path.join(OUT_DIR, "program.json"))) return console.log("program.json exists, skipping");
  const registry = publicConfig.registryV3ContractId;
  expect(await readContract(registry, "version", [])).toBe(3);

  // Stand-in for the steward account (item 1): the escrow's approver, which donate() checks on every call.
  const approver = Keypair.random().publicKey();
  const id = `fo2${Date.now().toString(36)}`;
  // A fresh friendbot account with a USDC trustline pays and holds the platform, release and receiver roles
  // (TW wants a USDC trustline on those wallets).
  const signer = await freshDonorAccount();
  const receiver = signer.publicKey();
  const escrow = await deployMultiRelease(
    {
      engagementId: `interelij-${id}`,
      title: "Full Orbit item 2 evidence",
      description: "Throwaway escrow for the atomic donation evidence (testnet).",
      approver,
      releaseSigner: signer.publicKey(),
      milestones: [{ description: "Stage 1", amount: 100, receiver }],
    },
    signer,
  );
  console.log("escrow", escrow.contractId, expertTx(escrow.txHash));

  const setTx = await setProgramEscrow(registry, id, escrow.contractId, approver);
  console.log("set_program_escrow", expertTx(setTx));

  const p = {
    id,
    escrowContractId: escrow.contractId,
    approver,
    registryContractId: registry,
    escrowDeployTxHash: escrow.txHash,
    setProgramEscrowTxHash: setTx,
  };
  writeProgram(p);
  recordEvidence("program", p);
});
