"use client";

import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { DonateSheet } from "@/components/donate-panel";
import { Icon } from "@/components/proto/icon";
import { InfoTip } from "@/components/proto/info-tip";
import { useStewardWallet } from "@/components/wallet/steward-wallet";
import { expert, shortId } from "@/lib/config";
import { saveProfile, useDonorProfile } from "@/lib/donor-profile";
import { fmtDate, useLang } from "@/lib/i18n";
import { rateSource, useFiatRate } from "@/lib/use-rate";
import { fiatToUsdc, formatFiat } from "@/lib/asean";
import { currencyWord, faith, formatUsdc } from "@/lib/program";
import type { ProgramView } from "@/lib/server/program-view";
import { houseId } from "@/lib/house";
import { stagePhase } from "@/lib/stage-phase";
import { MoneyPath } from "./money-path";
import { activeStage, ActionsCard, EscrowOverview, programStatus, RoleTag, StewardsCard, TimingCard, useRole, useStatusLine } from "./program-detail-parts";

// One program on the house page's Program tab (old /programs/[id] links forward here). The page answers three
// questions in order: what is this and can I give (one card, one Donate), where does my money go (one list of
// stages with their proof), and can I check it (one fold for verifiers). Stewards also get their actions card.

const Ext = ({ href, children }: { href: string; children: ReactNode }) => (
  <a className="mono" href={href} target="_blank" rel="noreferrer">
    {children}
  </a>
);

/** `onHistory`: switches to the About tab's house history (house-wide totals, chart, news). */
export function ProgramSection({ view, onHistory }: { view: ProgramView; onHistory?: () => void }) {
  const { t, locale } = useLang();
  const profile = useDonorProfile();
  const [copied, setCopied] = useState(false);
  const { program: p, escrow, donations } = view;
  const rate = useFiatRate(p.currency);
  const money = (n: number) => formatFiat(n, p.currency);
  const following = profile.follows.includes(p.id);
  const steward = useStewardWallet();
  const role = useRole(view, steward.address);
  const active = activeStage(view);
  const status = programStatus(view);
  const line = useStatusLine(view, active);
  // Progress in the program's currency at the rate its target was set at, so 100% reads as the target.
  const totalUsdc = p.stages.reduce((n, x) => n + x.amountUsdc, 0);
  const released = p.stages.reduce((n, x, i) => n + (stagePhase(view.stages[i]) === "released" ? x.amountUsdc : 0), 0);
  const raised = escrow ? escrow.balanceUsdc + released : null;
  const pct = raised !== null && totalUsdc ? Math.min(100, Math.round((raised / totalUsdc) * 100)) : 0;

  // Phones: a Donate bar above the bottom navigation once the card's Donate button scrolls away.
  const cardDonate = useRef<HTMLButtonElement>(null);
  const [bar, setBar] = useState(false);
  useEffect(() => {
    const el = cardDonate.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setBar(!e.isIntersecting));
    io.observe(el);
    return () => io.disconnect();
  }, []);
  // Every Donate opens the same sheet over the page: the card, the phone bar, and links with ?focus=donate.
  const [giving, setGiving] = useState(false);
  const toDonate = () => setGiving(true);
  const closeSheet = useCallback(() => setGiving(false), []);
  const params = useSearchParams();
  const askedToGive = params.get("focus") === "donate" && params.get("program") === p.id;
  const [opened, setOpened] = useState(false);
  if (askedToGive && !opened) {
    // Once per arrival, during render (no effect): the list's Donate lands here and the sheet is already open.
    setOpened(true);
    setGiving(true);
  }

  return (
    <>
      <section className="pcard" aria-labelledby="pcard-h">
        <p className="pcard-meta">
          <span className="hrow-faith">{faith(p.worshipType).label}</span>
          {p.city} · {t("since", "sejak")} {fmtDate(p.createdAt, locale)}
          <RoleTag role={role} t={t} />
        </p>
        <h2 id="pcard-h" className="pcard-title">
          {p.name}
        </h2>
        <p className="pcard-desc">{p.description}</p>

        <div className="pcard-progress">
          <p>
            <span className="mono pcard-raised">{raised !== null ? money(raised * p.fiatPerUsdc) : t("Unavailable", "Tidak terbaca")}</span>{" "}
            <span className="subtle">
              {t("of", "dari")} {money(p.targetFiat)}
            </span>
          </p>
          <span className="bar">
            <span style={{ width: `${pct}%` }} />
          </span>
          <p className="subtle">
            {pct}% · {t(`${donations.length} donations`, `${donations.length} donasi`)}
            {rate && (
              <>
                {" · "}
                {t(`today 1 USDC ≈ ${money(rate.perUsdc)}`, `hari ini 1 USDC ≈ ${money(rate.perUsdc)}`)}
                <InfoTip label={t("About the rate", "Tentang kurs")}>
                  {t(
                    `Target ${money(p.targetFiat)}, about ${formatUsdc(fiatToUsdc(p.targetFiat, p.fiatPerUsdc))} at the rate of ${money(p.fiatPerUsdc)} per USDC used when the program was created. Today's rate: ${rateSource(rate, t)}. Gifts are held in USDC; ${currencyWord(p.currency)} is paid out at the provider's rate.`,
                    `Target ${money(p.targetFiat)}, sekitar ${formatUsdc(fiatToUsdc(p.targetFiat, p.fiatPerUsdc))} dengan kurs ${money(p.fiatPerUsdc)} per USDC saat program dibuat. Kurs hari ini: ${rateSource(rate, t)}. Donasi disimpan dalam USDC; ${currencyWord(p.currency)} dibayarkan dengan kurs penyedia.`,
                  )}
                </InfoTip>
              </>
            )}
          </p>
        </div>
        {!escrow && <p className="form-err">{t("Could not read the escrow from Trustless Work right now.", "Escrow belum bisa dibaca dari Trustless Work saat ini.")}</p>}

        <p className={`pcard-status${line.warn ? " is-warn" : ""}`}>
          <span className={`pill ${status.pill}`}>{t(status.en, status.id)}</span>
          <span>{line.text}</span>
        </p>

        <div className="pcard-actions">
          <button ref={cardDonate} className="btn btn-primary pcard-donate" type="button" onClick={toDonate}>
            {t("Donate", "Donasi")}
          </button>
          <button
            className={`icon-btn pcard-icon${following ? " is-on" : ""}`}
            type="button"
            aria-pressed={following}
            aria-label={following ? t("Following", "Diikuti") : t("Follow", "Ikuti")}
            title={following ? t("Following", "Diikuti") : t("Follow", "Ikuti")}
            onClick={() => saveProfile({ follows: following ? profile.follows.filter((x) => x !== p.id) : [...profile.follows, p.id] })}
          >
            <Icon name={following ? "approvals" : "plus"} />
          </button>
          <button
            className="icon-btn pcard-icon"
            type="button"
            aria-label={copied ? t("Link copied", "Tautan tersalin") : t("Share", "Bagikan")}
            title={copied ? t("Link copied", "Tautan tersalin") : t("Share", "Bagikan")}
            onClick={() =>
              navigator.clipboard
                .writeText(`${window.location.origin}/houses/${houseId(p.stewards)}?program=${p.id}#keuangan`)
                .then(() => setCopied(true), () => setCopied(false))
            }
          >
            <Icon name={copied ? "check" : "share"} />
          </button>
        </div>
      </section>

      {role === "steward" && <ActionsCard view={view} index={active} role={role} onDonate={toDonate} />}

      <MoneyPath view={view} role={role} />

      {/* For verifiers and judges: every address, figure and date, folded under one heading. */}
      <details className="panel verify-fold">
        <summary className="panel-head cursor-pointer">
          <div>
            <h2>{t("Verify on Stellar", "Periksa di Stellar")}</h2>
            <p className="panel-sub">
              {t(
                "For verifiers: escrow figures, accounts, stewards, dates and every donation. Tap to open.",
                "Untuk pemeriksa: angka escrow, akun, pengurus, tanggal dan setiap donasi. Ketuk untuk membuka.",
              )}
            </p>
          </div>
        </summary>
        <div className="flex flex-col gap-4">
          <EscrowOverview view={view} />
          <dl className="kv kv-rows">
            <div>
              <dt>{t("Escrow contract", "Kontrak escrow")}</dt>
              <dd>
                <Ext href={expert.contract(p.escrowContractId)}>{shortId(p.escrowContractId)}</Ext>
              </dd>
            </div>
            <div>
              <dt>{t("Escrow created", "Escrow dibuat")}</dt>
              <dd>
                <Ext href={expert.tx(p.deployTxHash)}>{shortId(p.deployTxHash)}</Ext>
              </dd>
            </div>
            <div>
              <dt>{t(`Approver (${p.approvalsTarget} of ${p.stewards.length})`, `Penyetuju (${p.approvalsTarget} dari ${p.stewards.length})`)}</dt>
              <dd>
                <Ext href={expert.account(p.approverAccount)}>{shortId(p.approverAccount)}</Ext>
              </dd>
            </div>
            <div>
              <dt>{t("Approver set up", "Penyetuju disiapkan")}</dt>
              <dd>
                <Ext href={expert.tx(p.approverTxHash)}>{shortId(p.approverTxHash)}</Ext>
              </dd>
            </div>
            <div>
              <dt>{t("Payout account", "Rekening pembayaran")}</dt>
              <dd>
                <Ext href={expert.account(p.payoutAccount)}>{shortId(p.payoutAccount)}</Ext>
              </dd>
            </div>
          </dl>
          <StewardsCard view={view} index={active} />
          <TimingCard view={view} index={active} />
          {donations.length > 0 && (
            <section className="panel">
              <header className="panel-head">
                <div>
                  <h2>{t("Donations in", "Donasi masuk")}</h2>
                  <p className="panel-sub">{t("Amounts and transactions only. Who gave is never shown.", "Hanya jumlah dan transaksi. Siapa pemberinya tidak pernah ditampilkan.")}</p>
                </div>
              </header>
              <ul className="don-list">
                {donations.map((d) => (
                  <li key={d.txHash}>
                    <span className="mono tx-amount">{formatUsdc(d.amountUsdc)}</span>
                    <span className="subtle">{fmtDate(d.createdAt, locale)}</span>
                    <Ext href={expert.tx(d.txHash)}>{shortId(d.txHash)}</Ext>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </details>

      {onHistory && (
        <p className="hp-center">
          <button type="button" className="link-quiet" onClick={onHistory}>
            {t("House history: all programs, money over time and news", "Riwayat rumah ibadah: semua program, arus dana dan kabar")} →
          </button>
        </p>
      )}

      <DonateSheet
        open={giving}
        onClose={closeSheet}
        programId={p.id}
        escrowContractId={p.escrowContractId}
        currency={p.currency}
        programName={p.name}
        fiatPerUsdc={p.fiatPerUsdc}
      />

      {bar && (
        <div className="donate-bar">
          <span className="donate-bar-name">{p.name}</span>
          <button className="btn btn-primary" type="button" onClick={toDonate}>
            {t("Donate", "Donasi")}
          </button>
        </div>
      )}
    </>
  );
}
