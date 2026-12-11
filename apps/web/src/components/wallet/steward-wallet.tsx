"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { friendlyError, postJson } from "@/lib/errors";
import { stewardSigner } from "@/lib/steward-signer";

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
      const account = await stewardSigner.connect();
      const ch = await postJson<{ transaction: string }>("/api/auth/challenge", { address: account });
      const signed = await stewardSigner.signTransaction(ch.transaction, account);
      const session = await postJson<{ address: string }>("/api/auth/verify", { transaction: signed });
      setAddress(session.address);
    } catch (e) {
      setError(friendlyError(e));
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
