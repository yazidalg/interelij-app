import { Keypair, nativeToScVal } from "@stellar/stellar-sdk";
import { MemoryStorage, SmartAccountKit } from "smart-account-kit";
import { expect, it } from "vitest";
import { POST as relayRoute } from "@/app/api/relay/route";
import { buildDonateCall } from "@/components/wallet/donate-call";
import { publicConfig } from "@/lib/config";
import { readContract, sendUsdc } from "@/lib/server/stellar";
import { verifyAtomicDonation } from "@/lib/server/registry";
import { commitmentOf, randomFieldElement } from "@/lib/zk";
import { asProgram, expertTx, readProgram, recordEvidence } from "./common";
import { softAuthenticator } from "./soft-authenticator";

// Step 3: a passkey smart wallet donor, the app's browser path: Smart Account Kit with the app's config, a software
// WebAuthn authenticator in place of the phone (see soft-authenticator.ts), the browser's buildDonateCall, the kit's
// signAndSubmit, and the app's own /api/relay route handler (its allow list and fee sponsor) as the kit's relayer.
// The kit's relayer requests to RELAY_URL are answered by that route handler in-process instead of over HTTP.

const ORIGIN = "http://localhost:3000";
const RELAY_URL = `${ORIGIN}/api/relay`;

it("passkey wallet donor: one relayed tx moves USDC into the escrow and appends the commitment", async () => {
  const program = asProgram(readProgram());

  const realFetch = globalThis.fetch;
  const relayed: string[] = [];
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    if (url !== RELAY_URL) return realFetch(input, init);
    const res = await relayRoute(new Request(url, { ...init, headers: { ...init?.headers, "x-forwarded-for": "evidence" } }));
    relayed.push(String(res.status));
    return res;
  }) as typeof fetch;

  try {
    const sa = publicConfig.smartAccount;
    const kit = new SmartAccountKit({
      rpcUrl: publicConfig.rpcUrl,
      networkPassphrase: publicConfig.networkPassphrase,
      accountWasmHash: sa.wasmHash,
      webauthnVerifierAddress: sa.webauthnVerifier,
      relayerUrl: RELAY_URL,
      rpName: sa.rpName,
      rpId: "localhost",
      allowedOrigins: [ORIGIN],
      storage: new MemoryStorage(),
      webAuthn: softAuthenticator(ORIGIN),
    });

    const created = await kit.createWallet("intereliJ", "donor-evidence", { autoSubmit: true });
    if (created.submitResult && !created.submitResult.success) throw new Error(created.submitResult.error.message);
    const wallet = created.contractId as string;
    console.log("passkey wallet", wallet);

    const faucet = Keypair.fromSecret(process.env.DEMO_FAUCET_SECRET || process.env.RELEASE_SIGNER_SECRET!);
    await sendUsdc(faucet, wallet, 3);

    const leavesBefore = Number(
      await readContract(program.registryContractId, "donor_count", [nativeToScVal(program.id, { type: "symbol" })]),
    );
    const commitment = commitmentOf({ secret: randomFieldElement(), nullifier: randomFieldElement() });
    const tx = await buildDonateCall({
      registryId: program.registryContractId,
      programId: program.id,
      from: wallet,
      amount: 2,
      commitment,
    });
    const r = await kit.signAndSubmit(tx);
    if (!r.success) throw new Error(r.error.message);
    console.log("passkey donate", expertTx(r.hash), "relay responses", relayed);

    const verified = await verifyAtomicDonation(r.hash, program, commitment);
    expect(verified.amountUsdc).toBe(2);
    expect(verified.leafIndex).toBe(leavesBefore);
    recordEvidence("passkeyDonation", { txHash: r.hash, wallet, commitment: commitment.toString(), ...verified });
  } finally {
    globalThis.fetch = realFetch;
  }
});
