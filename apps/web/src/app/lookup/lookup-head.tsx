"use client";

import { useLang } from "@/lib/i18n";
import { InfoTip } from "@/components/proto/info-tip";

export function LookupHead() {
  const { t } = useLang();
  return (
    <header className="head">
      <div>
        <p className="eyebrow">{t("Receipt lookup", "Cek kuitansi")}</p>
        <h1>{t("Look up a donation", "Cek donasi")}</h1>
        <p className="lead">
          {t("Enter your receipt code.", "Masukkan kode kuitansi Anda.")}
          <InfoTip label={t("More about this", "Penjelasan")}>{t(
            "Enter the receipt code you got after donating to see where your donation stands. Anyone with the code can see this page, but it never shows your secret or which objection is yours.",
            "Masukkan kode kuitansi yang Anda dapat setelah berdonasi untuk melihat posisi donasi Anda. Siapa pun yang punya kode bisa melihat halaman ini, tapi halaman ini tidak pernah menampilkan rahasia Anda atau keberatan mana yang milik Anda.",
          )}</InfoTip>
        </p>
      </div>
    </header>
  );
}
