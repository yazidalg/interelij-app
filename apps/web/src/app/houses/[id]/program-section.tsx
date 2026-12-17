"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { DonatePanel } from "@/components/donate-panel";
import { Icon } from "@/components/proto/icon";
import { StageCard } from "@/components/stage/stage-card";
import { expert, shortId } from "@/lib/config";
import { saveProfile, useDonorProfile } from "@/lib/donor-profile";
import { fmtDate, useLang } from "@/lib/i18n";
import { rateSource, useFiatRate } from "@/lib/use-rate";
import { fiatToUsdc, formatFiat } from "@/lib/asean";
import { currencyWord, formatUsdc } from "@/lib/program";
import type { ProgramView } from "@/lib/server/program-view";
import { InfoTip } from "@/components/proto/info-tip";
import { houseId } from "@/lib/house";
import { HowProtected } from "@/components/proto/how-protected";

// One program inside the house page's Finance tab (it used to be its own page, /programs/[id], which now forwards
// here): figures, stages (request, anonymous objection, approval, report), the donate panel, the on-chain addresses
// and the donations. The house's stewards are on its Profile tab.

const Ext = ({ href, children }: { href: string; children: ReactNode }) => (
  <a className="mono" href={href} target="_blank" rel="noreferrer">
    {children}
  </a>
);

export function ProgramSection({ view }: { view: ProgramView }) {
  const { t, locale } = useLang();
  const profile = useDonorProfile();
  const [copied, setCopied] = useState(false);
  const { program: p, escrow, donations } = view;
  const rate = useFiatRate(p.currency);
  const money = (n: number) => formatFiat(n, p.currency);
  // Donors count in their own currency: figures lead with it, at the rate the target was set at, so raised and
  // released add up to the target (today's market rate is shown below them).
  const per = p.fiatPerUsdc;
  const totalUsdc = p.stages.reduce((s, x) => s + x.amountUsdc, 0);
  const released = p.stages.reduce((s, x, i) => s + (view.stages[i].status === "released" ? x.amountUsdc : 0), 0);
  const raised = escrow ? escrow.balanceUsdc + released : null;
  const following = profile.follows.includes(p.id);
  // Phones: a Donate bar above the bottom navigation while neither the header's Donate button nor the donate box
  // is on screen, so giving stays one tap away from the stages and the finance figures.
  const headDonate = useRef<HTMLButtonElement>(null);
  const [bar, setBar] = useState(false);
  useEffect(() => {
    const targets = [headDonate.current, document.getElementById("donate")].filter((x): x is HTMLElement => !!x);
    const seen = new Map<Element, boolean>();
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) seen.set(e.target, e.isIntersecting);
      setBar(![...seen.values()].some(Boolean));
    });
    targets.forEach((x) => io.observe(x));
    return () => io.disconnect();
  }, []);
  const toDonate = () => document.getElementById("donate")?.scrollIntoView({ behavior: "smooth", block: "start" });

  return (
    <>
      <div className="prog-head">
        <div>
          <p className="eyebrow">
            {t("Program", "Program")} · {fmtDate(p.createdAt, locale)}
          </p>
          <h2 className="prog-title">{p.name}</h2>
          <p className="lead">{p.description}</p>
        </div>
        <div className="head-actions">
          {/* Scroll, not "#donate": the page's tab lives in the URL hash. */}
          <button ref={headDonate} className="btn btn-primary" type="button" onClick={toDonate}>
            {t("Donate", "Donasi")}
          </button>
          <button
            className={`btn btn-quiet follow${following ? " is-on" : ""}`}
            type="button"
            aria-pressed={following}
            onClick={() => saveProfile({ follows: following ? profile.follows.filter((x) => x !== p.id) : [...profile.follows, p.id] })}
          >
            <Icon name={following ? "approvals" : "plus"} />
            {following ? t("Following", "Diikuti") : t("Follow", "Ikuti")}
          </button>
          <button
            className="btn btn-quiet"
            type="button"
            onClick={() =>
              navigator.clipboard
                .writeText(`${window.location.origin}/houses/${houseId(p.stewards)}?program=${p.id}#keuangan`)
                .then(() => setCopied(true), () => setCopied(false))
            }
          >
            <Icon name="share" />
            {copied ? t("Copied", "Tersalin") : t("Share", "Bagikan")}
          </button>
        </div>
      </div>

      <section className="figures figures-3">
        <div className="figure">
          <p className="fig-label">{t("Held safely", "Ditahan aman")}</p>
          <p className="fig-value mono">{escrow ? money(escrow.balanceUsdc * per) : t("Unavailable", "Tidak terbaca")}</p>
          <p className="fig-note">
            {escrow ? `${formatUsdc(escrow.balanceUsdc)} · ` : ""}
            {t("Locked until 2 of 3 stewards sign", "Terkunci sampai 2 dari 3 pengurus tanda tangan")}
          </p>
        </div>
        <div className="figure">
          <p className="fig-label">{t("Raised", "Terkumpul")}</p>
          <p className="fig-value mono">{raised !== null ? money(raised * per) : "-"}</p>
          {raised !== null && (
            <span className="bar">
              <span style={{ width: `${Math.min(100, (raised / totalUsdc) * 100)}%` }} />
            </span>
          )}
          <p className="fig-note">
            {t("of", "dari")} {money(p.targetFiat)}
            {raised !== null && ` · ${formatUsdc(raised)} ${t("of", "dari")} ${formatUsdc(totalUsdc)}`}
          </p>
        </div>
        <div className="figure">
          <p className="fig-label">{t("Donations", "Donasi")}</p>
          <p className="fig-value mono">{donations.length}</p>
          <p className="fig-note">
            {released > 0 ? t(`${money(released * per)} released so far`, `${money(released * per)} sudah cair`) : t("Nothing released yet", "Belum ada yang cair")}
          </p>
        </div>
      </section>
      {!escrow && <p className="form-err">{t("Could not read the escrow from Trustless Work right now.", "Escrow belum bisa dibaca dari Trustless Work saat ini.")}</p>}
      <p className="hint">
        {rate
          ? t(
              `Today 1 USDC ≈ ${money(rate.perUsdc)} (${rateSource(rate, t)}).`,
              `Hari ini 1 USDC ≈ ${money(rate.perUsdc)} (${rateSource(rate, t)}).`,
            )
          : p.currency === "IDR"
            ? t("Rupiah target at the rate set when the program was created.", "Target rupiah dengan kurs saat program dibuat.")
            : t(`${currencyWord(p.currency)} target at the rate set when the program was created.`, `Target ${currencyWord(p.currency)} dengan kurs saat program dibuat.`)}
        <InfoTip label={t("About the rate", "Tentang kurs")}>
        {t(
          `Target ${money(p.targetFiat)}, about ${formatUsdc(fiatToUsdc(p.targetFiat, p.fiatPerUsdc))} at the indicative rate of ${money(p.fiatPerUsdc)} per USDC used when the program was created.`,
          `Target ${money(p.targetFiat)}, sekitar ${formatUsdc(fiatToUsdc(p.targetFiat, p.fiatPerUsdc))} dengan kurs indikatif ${money(p.fiatPerUsdc)} per USDC saat program dibuat.`,
        )}
        </InfoTip>
      </p>

      <HowProtected />

      <div className="program-embed">
        <DonatePanel programId={p.id} escrowContractId={p.escrowContractId} currency={p.currency} />
      </div>

      <section className="panel program-embed">
        <header className="panel-head">
          <div>
            <h2>
              {t("Stages", "Tahap")}
              <InfoTip label={t("How stages work", "Cara kerja tahap")}>
                {t(
                  "Money is released one stage at a time, after 2 of 3 stewards sign. Donors can object anonymously while a stage is requested.",
                  "Dana dicairkan per tahap, setelah 2 dari 3 pengurus menandatangani. Donatur bisa mengajukan keberatan anonim selama tahap diajukan.",
                )}
              </InfoTip>
            </h2>
          </div>
        </header>
        <ol className="flex flex-col gap-3">
          {p.stages.map((s, i) => (
            <StageCard
              key={i}
              programId={p.id}
              index={i}
              stage={s}
              currency={p.currency}
              view={view.stages[i]}
              stewards={p.stewards}
              approvalsTarget={p.approvalsTarget}
              payoutAccount={p.payoutAccount}
              canRequest={i === 0 || view.stages[i - 1].state?.status === "released"}
            />
          ))}
        </ol>
      </section>

      {/* For verifiers and judges: folded so it does not stand between a donor and the stages. */}
      <details className="panel">
        <summary className="panel-head cursor-pointer">
          <div>
            <h2>{t("Verify on Stellar", "Periksa di Stellar")}</h2>
            <p className="panel-sub">{t("Escrow, approver and payout accounts. Tap to open.", "Akun escrow, penyetuju dan pembayaran. Ketuk untuk membuka.")}</p>
          </div>
        </summary>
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
      </details>

      {bar && (
        <div className="donate-bar">
          <span className="donate-bar-name">{p.name}</span>
          <button className="btn btn-primary" type="button" onClick={toDonate}>
            {t("Donate", "Donasi")}
          </button>
        </div>
      )}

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
    </>
  );
}
