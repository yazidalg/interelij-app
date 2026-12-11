"use client";

import { getNetworkDetails, isConnected, requestAccess, signTransaction } from "@stellar/freighter-api";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { publicConfig } from "@/lib/config";

// Steward login: Freighter. Spike 04 showed Trustless Work approval XDRs need a G-address source,
// and the 2-of-3 approver account needs ed25519 signers, so passkeys cannot sign steward approvals.
// Signing in proves the address: the steward signs a SEP-10 style challenge and the server sets a session
// cookie. `address` is the signed-in account, not merely the one Freighter has selected.

type StewardWallet = {
  address: string | null;
  error: string | null;
  connecting: boolean;
  connect: () => Promise<void>;
  disconnect: () => void;
};

const Ctx = createContext<StewardWallet | null>(null);

async function post(url: string, body: unknown) {
  const res = await fetch(url, { method: "POST", body: JSON.stringify(body) });
  const json = await res.json();
  if (!res.ok) throw new Error(json.error);
  return json;
}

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
    // Restore an existing session (cookie), without prompting Freighter.
    fetch("/api/auth/session")
      .then((r) => r.json())
      .then((s: { address: string | null }) => setAddress(s.address))
      .catch(() => {});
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
      const ch = await post("/api/auth/challenge", { address: r.address });
      const signed = await signTransaction(ch.transaction, { networkPassphrase: publicConfig.networkPassphrase, address: r.address });
      if (signed.error) throw new Error(signed.error.message ?? "Freighter did not sign the sign-in request");
      const session = await post("/api/auth/verify", { transaction: signed.signedTxXdr });
      setAddress(session.address);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setConnecting(false);
    }
  };

  const disconnect = () => {
    setAddress(null);
    fetch("/api/auth/logout", { method: "POST" }).catch(() => {});
  };

  return (
    <Ctx.Provider value={{ address, error, connecting, connect, disconnect }}>
      {children}
    </Ctx.Provider>
  );
}

export function useStewardWallet() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useStewardWallet outside StewardWalletProvider");
  return v;
}
