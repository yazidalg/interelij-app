"use client";

import type { ReactNode } from "react";
import { DonorWalletProvider } from "@/components/wallet/donor-wallet";
import { StewardWalletProvider } from "@/components/wallet/steward-wallet";

export function Providers({ children }: { children: ReactNode }) {
  return (
    <StewardWalletProvider>
      <DonorWalletProvider>{children}</DonorWalletProvider>
    </StewardWalletProvider>
  );
}
