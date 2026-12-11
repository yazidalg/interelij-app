"use client";

import Link from "next/link";
import { useDonorWallet } from "@/components/wallet/donor-wallet";
import { useStewardWallet } from "@/components/wallet/steward-wallet";
import { shortId } from "@/lib/config";

export function SiteHeader() {
  const donor = useDonorWallet();
  const steward = useStewardWallet();
  const who = steward.address
    ? `Steward ${shortId(steward.address)}`
    : donor.contractId
      ? `Donor ${shortId(donor.contractId)}`
      : null;
  return (
    <header className="border-b">
      <div className="mx-auto flex w-full max-w-2xl items-center justify-between gap-4 px-4 py-3">
        <Link href="/" className="font-semibold tracking-tight">
          intereliJ
        </Link>
        <nav className="flex items-center gap-4 text-sm">
          <Link href="/lookup" className="text-muted-foreground hover:text-foreground">
            Look up
          </Link>
          <Link href="/programs/new" className="text-muted-foreground hover:text-foreground">
            New program
          </Link>
          <Link href="/login" className="text-muted-foreground hover:text-foreground">
            {who ?? "Log in"}
          </Link>
        </nav>
      </div>
    </header>
  );
}
