"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import type { SmartAccountKit } from "smart-account-kit";
import { publicConfig } from "@/lib/config";
import { buildDonateCall } from "./donate-call";
import { friendlyError } from "@/lib/errors";

// Donor login: a passkey smart wallet (Smart Account Kit). Network fees are paid by our relay (/api/relay).

type DonorWallet = {
  contractId: string | null;
  status: "idle" | "restoring" | "working";
  error: string | null;
  /** Resolve to the wallet's contract id, or null when it failed (the error is in `error`). */
  create: () => Promise<string | null>;
  connect: () => Promise<string | null>;
  disconnect: () => Promise<void>;
  /** Sends `amount` USDC from the passkey wallet. Resolves to the tx hash. */
  sendUsdc: (to: string, amount: number) => Promise<string>;
  /**
   * Version 2 programs: calls the registry's donate(program, wallet, amount, commitment), which moves the USDC into
   * the program's escrow and appends the commitment in one transaction. The passkey signs one auth entry covering
   * donate and the nested USDC transfer. Resolves to the tx hash.
   */
  donate: (registryId: string, programId: string, amount: number, commitment: bigint) => Promise<string>;
};

const Ctx = createContext<DonorWallet | null>(null);

async function loadKit(): Promise<SmartAccountKit> {
  const { SmartAccountKit, IndexedDBStorage } = await import("smart-account-kit");
  const sa = publicConfig.smartAccount;
  return new SmartAccountKit({
    rpcUrl: publicConfig.rpcUrl,
    networkPassphrase: publicConfig.networkPassphrase,
    accountWasmHash: sa.wasmHash,
    webauthnVerifierAddress: sa.webauthnVerifier,
    // Our own fee-sponsoring relay (src/app/api/relay); the kit needs an absolute URL.
    relayerUrl: new URL(sa.relayerUrl || "/api/relay", window.location.origin).href,
    rpName: sa.rpName,
    storage: new IndexedDBStorage(),
  });
}

export function DonorWalletProvider({ children }: { children: ReactNode }) {
  const kitRef = useRef<Promise<SmartAccountKit> | null>(null);
  const kit = useCallback(() => (kitRef.current ??= loadKit()), []);
  const [contractId, setContractId] = useState<string | null>(null);
  const [status, setStatus] = useState<DonorWallet["status"]>("restoring");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    // Silent restore of a stored session; no passkey prompt.
    kit()
      .then((k) => k.connectWallet())
      .then((r) => setContractId(r?.contractId ?? null))
      .catch(() => setContractId(null))
      .finally(() => setStatus("idle"));
  }, [kit]);

  const run = useCallback(async <T,>(fn: (k: SmartAccountKit) => Promise<T>): Promise<T> => {
    setStatus("working");
    setError(null);
    try {
      return await fn(await kit());
    } catch (e) {
      setError(friendlyError(e));
      throw e;
    } finally {
      setStatus("idle");
    }
  }, [kit]);

  const value: DonorWallet = {
    contractId,
    status,
    error,
    create: () =>
      run(async (k) => {
        const r = await k.createWallet("intereliJ", `donor-${new Date().toISOString().slice(0, 10)}`, { autoSubmit: true });
        if (r.submitResult && !r.submitResult.success) throw new Error(r.submitResult.error.message);
        setContractId(r.contractId);
        return r.contractId as string;
      }).catch(() => null),
    connect: () =>
      run(async (k) => {
        const r = await k.connectWallet({ prompt: true });
        setContractId(r?.contractId ?? null);
        return r?.contractId ?? null;
      }).catch(() => null),
    disconnect: () =>
      run(async (k) => {
        await k.disconnect();
        setContractId(null);
      }).catch(() => {}),
    sendUsdc: (to, amount) =>
      run(async (k) => {
        const r = await k.transfer(publicConfig.usdcContractId, to, amount);
        if (!r.success) throw new Error(friendlyError(new Error(r.error.message)));
        return r.hash;
      }),
    donate: (registryId, programId, amount, commitment) =>
      run(async (k) => {
        if (!k.contractId) throw new Error("Connect your giving wallet first.");
        const tx = await buildDonateCall({ registryId, programId, from: k.contractId, amount, commitment });
        const r = await k.signAndSubmit(tx);
        if (!r.success) throw new Error(friendlyError(new Error(r.error.message)));
        return r.hash;
      }),
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useDonorWallet() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useDonorWallet outside DonorWalletProvider");
  return v;
}
