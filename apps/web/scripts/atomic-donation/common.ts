import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { Asset, BASE_FEE, Horizon, Keypair, Operation, TransactionBuilder } from "@stellar/stellar-sdk";
import { publicConfig } from "@/lib/config";

/** Where the throwaway version 2 program and the evidence hashes are written. */
export const OUT_DIR = path.resolve(import.meta.dirname, "../../../../spikes/08-atomic-donation");
const PROGRAM_FILE = path.join(OUT_DIR, "program.json");
const EVIDENCE_FILE = path.join(OUT_DIR, "evidence.json");

export type EvidenceProgram = {
  id: string;
  escrowContractId: string;
  approver: string;
  registryContractId: string;
  escrowDeployTxHash: string;
  setProgramEscrowTxHash: string;
};

export const readProgram = (): EvidenceProgram => JSON.parse(readFileSync(PROGRAM_FILE, "utf8"));
export const writeProgram = (p: EvidenceProgram) => writeFileSync(PROGRAM_FILE, JSON.stringify(p, null, 2) + "\n");

/** The program as the app's code sees a version 2 program. */
export const asProgram = (p: EvidenceProgram) => ({
  id: p.id,
  escrowContractId: p.escrowContractId,
  version: 2 as const,
  registryContractId: p.registryContractId,
});

export function recordEvidence(key: string, value: unknown) {
  const all = existsSync(EVIDENCE_FILE) ? JSON.parse(readFileSync(EVIDENCE_FILE, "utf8")) : {};
  all[key] = value;
  writeFileSync(EVIDENCE_FILE, JSON.stringify(all, null, 2) + "\n");
}

/** A fresh G-account with XLM from Friendbot and a USDC trustline, like a new Freighter donor. */
export async function freshDonorAccount(): Promise<Keypair> {
  const kp = Keypair.random();
  const fb = await fetch(`https://friendbot.stellar.org/?addr=${kp.publicKey()}`);
  if (!fb.ok) throw new Error(`friendbot ${fb.status}`);
  const horizon = new Horizon.Server(publicConfig.horizonUrl);
  const tx = new TransactionBuilder(await horizon.loadAccount(kp.publicKey()), {
    fee: BASE_FEE,
    networkPassphrase: publicConfig.networkPassphrase,
  })
    .setTimeout(60)
    .addOperation(Operation.changeTrust({ asset: new Asset("USDC", publicConfig.usdcIssuer) }))
    .build();
  tx.sign(kp);
  await horizon.submitTransaction(tx);
  return kp;
}

export const expertTx = (hash: string) => `https://stellar.expert/explorer/testnet/tx/${hash}`;
