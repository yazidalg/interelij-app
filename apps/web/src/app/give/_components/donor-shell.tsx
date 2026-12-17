"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { FlashToast } from "@/components/proto/flash-toast";
import { GlobalNav } from "@/components/proto/global-nav";
import { useLang } from "@/lib/i18n";

// Donor app shell from the prototype (dashboard/app.js): the shared top bar (tabs on wide screens, a bottom bar on
// phones), the main column and the testnet footer.

export function DonorShell({ children }: { children: ReactNode }) {
  const { lang, t } = useLang();
  return (
    <div className="ij-proto donor" lang={lang}>
      <GlobalNav />
      <main className="dmain" id="main">
        {children}
        <FlashToast />
      </main>
      <footer className="dfoot">
        {t(
          "intereliJ runs on Stellar's test network: test money, real escrows and real proofs. Local currency payouts are simulated in this demo.",
          "intereliJ berjalan di jaringan uji Stellar: uang uji, escrow dan bukti yang nyata. Pembayaran mata uang lokal disimulasikan di demo ini.",
        )}{" "}
        <Link href="/">{t("Start page", "Halaman awal")}</Link> · <Link href="/dashboard">{t("Public dashboard", "Dasbor publik")}</Link>
      </footer>
    </div>
  );
}
