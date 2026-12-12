"use client";

import Link from "next/link";
import { useDonorWallet } from "@/components/wallet/donor-wallet";
import { useStewardWallet } from "@/components/wallet/steward-wallet";
import { publicConfig, shortId } from "@/lib/config";

export function SiteHeader() {
  const donor = useDonorWallet();
  const steward = useStewardWallet();
  const role = steward.address ? "Steward" : donor.contractId ? "Donor" : null;
  const id = steward.address ?? donor.contractId;
  return (
    <header className="border-b">
      <div className="mx-auto flex w-full max-w-2xl items-center justify-between gap-3 px-4 py-3">
        {publicConfig.landingUrl ? (
          <a href={publicConfig.landingUrl} className="font-semibold tracking-tight">
            intereliJ
          </a>
        ) : (
          <Link href="/" className="font-semibold tracking-tight">
            intereliJ
          </Link>
        )}
        <nav className="flex min-w-0 items-center gap-3 whitespace-nowrap text-sm sm:gap-4">
          {publicConfig.landingUrl && (
            <Link href="/" className="text-muted-foreground hover:text-foreground">
              Programs
            </Link>
          )}
          <Link href="/lookup" className="text-muted-foreground hover:text-foreground">
            Look up
          </Link>
          <Link href="/programs/new" className="text-muted-foreground hover:text-foreground">
            <span className="sm:hidden">New</span>
            <span className="hidden sm:inline">New program</span>
          </Link>
          <Link href="/login" className="truncate text-muted-foreground hover:text-foreground">
            {role ? (
              <>
                <span className="hidden sm:inline">{role} </span>
                <span className="font-mono">{shortId(id!)}</span>
              </>
            ) : (
              "Log in"
            )}
          </Link>
        </nav>
      </div>
    </header>
  );
}
