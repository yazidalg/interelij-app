"use client";

import Link from "next/link";
import { Icon, Ring } from "@/components/proto/icon";
import { HowProtected } from "@/components/proto/how-protected";
import { publicConfig } from "@/lib/config";
import { LangSwitch, useLang } from "@/lib/i18n";

const PHOTO =
  "https://commons.wikimedia.org/wiki/Special:FilePath/AmalBeachTarakan.jpg?width=2000";

export function StartPage() {
  const { lang, t } = useLang();
  return (
    <div className="ij-proto start" lang={lang}>
      <main id="start">
        <div
          className="start-bg"
          style={{ backgroundImage: `url('${PHOTO}')` }}
        />
        <header className="start-top">
          <Link className="brand" href="/">
            <Ring />
            intereliJ
          </Link>
          <LangSwitch t={t} lang={lang} />
        </header>
        <section className="start-card">
          <p className="eyebrow">
            {t("Giving for houses of worship", "Donasi untuk rumah ibadah")}
          </p>
          <h1>
            {t(
              "Every rupiah can be traced, without revealing who gave it.",
              "Setiap rupiah amal bisa dilacak, tanpa membuka siapa pemberinya.",
            )}
          </h1>
          <div className="doors">
            <Link className="door" href="/give">
              <span className="door-ic">
                <Icon name="donations" />
              </span>
              <span>
                <b>{t("I want to give", "Saya ingin berdonasi")}</b>
                <span>
                  {t(
                    "Find houses of worship in your home town and follow where your money goes.",
                    "Temukan rumah ibadah di kampung halamanmu dan ikuti ke mana uangmu pergi.",
                  )}
                </span>
              </span>
              <Icon name="right" />
            </Link>
            <Link className="door" href="/board">
              <span className="door-ic">
                <Icon name="board" />
              </span>
              <span>
                <b>{t("I’m on a board", "Saya pengurus rumah ibadah")}</b>
                <span>
                  {t(
                    "Open programs, approve releases together and answer to donors.",
                    "Buka program, setujui pencairan bersama, dan bertanggung jawab kepada donatur.",
                  )}
                </span>
              </span>
              <Icon name="right" />
            </Link>
            {/* For judges and the curious: the public record, every gift and release, no sign-in. */}
            <Link className="door" href="/dashboard">
              <span className="door-ic">
                <Icon name="eye" />
              </span>
              <span>
                <b>{t("See it live", "Lihat langsung")}</b>
                <span>
                  {t(
                    "Every gift, approval and payout on the public dashboard. No sign-in needed.",
                    "Setiap donasi, persetujuan dan pembayaran di dasbor publik. Tanpa perlu masuk.",
                  )}
                </span>
              </span>
              <Icon name="right" />
            </Link>
          </div>
          <HowProtected className="mt-5" compact />
          <p className="hint">
            <Link href="/lookup">
              {t("Check a receipt code", "Cek kode kuitansi")}
            </Link>
            {publicConfig.landingUrl && (
              <>
                {" · "}
                <a
                  href={publicConfig.landingUrl}
                  target="_blank"
                  rel="noopener"
                >
                  {t("How intereliJ works", "Cara kerja intereliJ")}
                </a>
              </>
            )}
          </p>
        </section>
        <p className="start-credit">
          {t(
            "Photo: Amal Beach, Tarakan · Wikimedia Commons",
            "Foto: Pantai Amal, Tarakan · Wikimedia Commons",
          )}{" "}
          ·{" "}
          <a
            href="https://commons.wikimedia.org/wiki/File:AmalBeachTarakan.jpg"
            target="_blank"
            rel="noopener"
          >
            {t("file page", "halaman file")}
          </a>
        </p>
      </main>
    </div>
  );
}
