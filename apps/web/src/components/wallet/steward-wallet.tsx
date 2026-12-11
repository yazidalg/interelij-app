"use client";

import { getAddress, getNetworkDetails, isConnected, requestAccess } from "@stellar/freighter-api";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { publicConfig } from "@/lib/config";

// Steward login: Freighter. Spike 04 showed Trustless Work approval XDRs need a G-address source,
// and the 2-of-3 approver account needs ed25519 signers, so passkeys cannot sign steward approvals.

type StewardWallet = {
  address: string | null;
  error: string | null;
  connecting: boolean;
  connect: () => Promise<void>;
  disconnect: () => void;
};

const Ctx = createContext<StewardWallet | null>(null);

async function checkNetwork(): Promise<string | null> {
  const net = await getNetworkDetails();
  if (net.error) return net.error.message ?? "Could not read the Freighter network";
  return net.networkPassphrase === publicConfig.networkPassphrase ? null : "Switch Freighter to Testnet";
}

export function StewardWalletProvider({ children }: { children: ReactNode }) {
  const [address, setAddress] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [connecting, setConnecting] = useState(false);

  useEffect(() => {
    // Restore when this site is already allowed in Freighter (getAddress returns "" otherwise).
    (async () => {
      if (!(await isConnected()).isConnected) return;
      const r = await getAddress();
      if (r.address) setAddress(r.address);
    })().catch(() => {});
  }, []);

  const connect = async () => {
    setConnecting(true);
    setError(null);
    try {
      if (!(await isConnected()).isConnected) throw new Error("Freighter is not installed");
      const r = await requestAccess();
      if (r.error) throw new Error(r.error.message ?? "Freighter refused access");
      const netError = await checkNetwork();
      if (netError) throw new Error(netError);
      setAddress(r.address);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setConnecting(false);
    }
  };

  return (
    <Ctx.Provider value={{ address, error, connecting, connect, disconnect: () => setAddress(null) }}>
      {children}
    </Ctx.Provider>
  );
}

export function useStewardWallet() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useStewardWallet outside StewardWalletProvider");
  return v;
}
