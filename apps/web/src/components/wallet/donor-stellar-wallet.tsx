"use client";

import { useCallback, useState } from "react";
import { friendlyError, postJson } from "@/lib/errors";
import { walletSigner } from "@/lib/steward-signer";

// Donor option 2: pay from an existing Stellar account (Freighter, or another wallet over WalletConnect).
// Only the connected G-address is kept, in memory: there is no session, and the wallet signs every donation.
// The donor's account is the transaction source, so the donor pays the XLM network fee and needs a USDC trustline.

export type DonorStellarWallet = {
  address: string | null;
  error: string | null;
  connecting: boolean;
  connect: () => Promise<void>;
  disconnect: () => void;
  /**
   * Has the server build the donation (version 1 programs: a USDC transfer into the escrow; version 2 programs: the
   * registry's donate() carrying `commitment`), asks the wallet to sign it, then submits it.
   * Resolves to the confirmed tx hash (the submit route waits for success).
   */
  send: (programId: string, amountUsdc: number, commitment?: bigint) => Promise<string>;
};

export function useDonorStellarWallet(): DonorStellarWallet {
  const [address, setAddress] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [connecting, setConnecting] = useState(false);

  const connect = useCallback(async () => {
    setConnecting(true);
    setError(null);
    try {
      setAddress(await walletSigner.connect());
    } catch (e) {
      setError(friendlyError(e));
    } finally {
      setConnecting(false);
    }
  }, []);

  const disconnect = useCallback(() => {
    setAddress(null);
    setError(null);
  }, []);

  const send = useCallback(
    async (programId: string, amountUsdc: number, commitment?: bigint) => {
      if (!address) throw new Error("Connect your Stellar wallet first.");
      const { xdr } = await postJson<{ xdr: string }>("/api/donate/build", {
        from: address,
        programId,
        amountUsdc,
        ...(commitment === undefined ? {} : { commitment: commitment.toString() }),
      });
      const signedXdr = await walletSigner.signTransaction(xdr, address);
      const { txHash } = await postJson<{ txHash: string }>("/api/donate/submit", { programId, signedXdr });
      return txHash;
    },
    [address],
  );

  return { address, error, connecting, connect, disconnect, send };
}
