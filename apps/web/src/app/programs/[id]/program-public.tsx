"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { DonatePanel } from "@/components/donate-panel";
import { Icon } from "@/components/proto/icon";
import { StageCard } from "@/components/stage/stage-card";
import { expert, shortId } from "@/lib/config";
import { saveProfile, useDonorProfile } from "@/lib/donor-profile";
import { fmtDate, useLang } from "@/lib/i18n";
import { rateSource, useFiatRate } from "@/lib/use-rate";
import { countryOf, fiatToUsdc, formatFiat } from "@/lib/asean";
import { currencyWord, faith, formatUsdc } from "@/lib/program";
import type { ProgramView } from "@/lib/server/program-view";
import { InfoTip } from "@/components/proto/info-tip";
import { houseId } from "@/lib/house";

// Public program page in the donor app's look (the prototype's public.html): where donors give, object and verify.

const Ext = ({ href, children }: { href: string; children: ReactNode }) => (
  <a className="mono" href={href} target="_blank" rel="noreferrer">
    {children}
  </a>
);

export function ProgramPublic({ view }: { view: ProgramView }) {
  const { t, locale } = useLang();
  const profile = useDonorProfile();
  const [copied, setCopied] = useState(false);
  const { program: p, escrow, donations } = view;
  const rate = useFiatRate(p.currency);
  const money = (n: number) => formatFiat(n, p.currency);
  const country = countryOf(p.country);
  const f = faith(p.worshipType);
  const totalUsdc = p.stages.reduce((s, x) => s + x.amountUsdc, 0);
  const released = p.stages.reduce((s, x, i) => s + (view.stages[i].status === "released" ? x.amountUsdc : 0), 0);
  const raised = escrow ? escrow.balanceUsdc + released : null;
  const following = profile.follows.includes(p.id);

  return (
    <>
      <p className="crumbs">
        <Link href="/give/explore">{t("Explore", "Jelajah")}</Link> /{" "}
        <Link href={`/houses/${houseId(p.stewards)}`}>{t("House of worship", "Rumah ibadah")}</Link> / {p.name}
      </p>
      <div className="page-head row">
        <div>
          <p className="eyebrow">
            {f.label} · {t(f.en, f.id)} · {p.city}
            {p.country !== "ID" && country ? `, ${t(country.name.en, country.name.id)}` : ""}
          </p>
          <h1>{p.name}</h1>
          <p className="lead">{p.description}</p>
          <p className="house-link">
            <Link href={`/houses/${houseId(p.stewards)}`}>
              <Icon name="pin" />
              {t("House of worship profile, contacts and other programs", "Profil rumah ibadah, kontak dan program lainnya")}
            </Link>
          </p>
        </div>
        <div className="head-actions">
          <a className="btn btn-primary" href="#donate">
            {t("Donate", "Donasi")}
          </a>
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
            onClick={() => navigator.clipboard.writeText(window.location.href).then(() => setCopied(true), () => setCopied(false))}
          >
            <Icon name="share" />
            {copied ? t("Copied", "Tersalin") : t("Share", "Bagikan")}
          </button>
        </div>
      </div>

      <section className="figures figures-3">
        <div className="figure">
          <p className="fig-label">{t("In escrow", "Di escrow")}</p>
          <p className="fig-value mono">{escrow ? formatUsdc(escrow.balanceUsdc) : t("Unavailable", "Tidak terbaca")}</p>
          <p className="fig-note">
            {escrow && rate ? `≈ ${money(escrow.balanceUsdc * rate.perUsdc)} · ` : ""}
            {t("Locked until 2 of 3 stewards sign", "Terkunci sampai 2 dari 3 pengurus tanda tangan")}
          </p>
        </div>
        <div className="figure">
          <p className="fig-label">{t("Raised", "Terkumpul")}</p>
          <p className="fig-value mono">{raised !== null ? formatUsdc(raised) : "-"}</p>
          {raised !== null && (
            <span className="bar">
              <span style={{ width: `${Math.min(100, (raised / totalUsdc) * 100)}%` }} />
            </span>
          )}
          <p className="fig-note">
            {t("of", "dari")} {formatUsdc(totalUsdc)} · {money(p.targetFiat)}
          </p>
        </div>
        <div className="figure">
          <p className="fig-label">{t("Donations", "Donasi")}</p>
          <p className="fig-value mono">{donations.length}</p>
          <p className="fig-note">
            {released > 0 ? t(`${formatUsdc(released)} released so far`, `${formatUsdc(released)} sudah cair`) : t("Nothing released yet", "Belum ada yang cair")}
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

      <div className="program-embed">
        <DonatePanel programId={p.id} escrowContractId={p.escrowContractId} currency={p.currency} />
      </div>

      <section className="panel">
        <header className="panel-head">
          <div>
            <h2>
              {t("Stewards", "Pengurus")}
              <InfoTip label={t("How approval works", "Cara persetujuan")}>
              {t(
                `The escrow's approver is a Stellar account whose only signers are these stewards, each with weight 1 and every threshold at ${p.approvalsTarget}. No single steward can release money alone.`,
                `Penyetuju escrow adalah akun Stellar yang penandatangannya hanya pengurus ini, masing-masing berbobot 1 dan semua ambang ${p.approvalsTarget}. Tidak ada pengurus yang bisa mencairkan dana sendirian.`,
              )}
              </InfoTip>
            </h2>
            <p className="panel-sub">{t("2 of 3 must sign to release money.", "2 dari 3 harus tanda tangan untuk mencairkan dana.")}</p>
          </div>
          <Link className="btn btn-quiet btn-sm" href={`/houses/${houseId(p.stewards)}`}>
            {t("House profile", "Profil rumah ibadah")}
          </Link>
        </header>
        <ul className="lrows">
          {p.stewards.map((s, i) => (
            <li className="lrow" key={s}>
              <span className="avatar avatar-sm" aria-hidden="true">
                P{i + 1}
              </span>
              <span>{t(`Steward ${i + 1}`, `Pengurus ${i + 1}`)}</span>
              <Ext href={expert.account(s)}>{shortId(s)}</Ext>
            </li>
          ))}
        </ul>
      </section>

      <section className="panel">
        <header className="panel-head">
          <h2>{t("Verify on Stellar", "Periksa di Stellar")}</h2>
        </header>
        <dl className="kv">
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
        {donations.length > 0 && (
          <>
            <h3 className="sub-h">{t("Donations", "Donasi")}</h3>
            <p className="hint">{t("Amounts and transactions only. Who gave is never shown.", "Hanya jumlah dan transaksi. Siapa pemberinya tidak pernah ditampilkan.")}</p>
            <div className="table-wrap">
              <table className="table">
                <tbody>
                  {donations.map((d) => (
                    <tr key={d.txHash}>
                      <td className="mono">{formatUsdc(d.amountUsdc)}</td>
                      <td className="subtle">{fmtDate(d.createdAt, locale)}</td>
                      <td className="num">
                        <Ext href={expert.tx(d.txHash)}>{shortId(d.txHash)}</Ext>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>
    </>
  );
}
