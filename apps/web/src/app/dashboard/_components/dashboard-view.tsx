"use client";

import Link from "next/link";
import { useState } from "react";
import { expert, shortId } from "@/lib/config";
import { DocLink, type DocItem } from "@/components/doc-viewer";
import { useStewardWallet } from "@/components/wallet/steward-wallet";
import { formatFiat, type Currency } from "@/lib/asean";
import { allRupiah, formatPaid, type DashProgram, type DashStage, type DashboardData } from "@/lib/dashboard";
import { useLang, type T } from "@/lib/i18n";
import { faith, formatUsdc } from "@/lib/program";
import { PHASE, holdThreshold, signable } from "@/lib/stage-phase";
import { InfoTip } from "@/components/proto/info-tip";

// Public dashboard in the team prototype's design (dashboard/ at the repo root), on real data: escrow
// balances and milestone flags from Stellar, objections from the registry contract, payouts from Supabase.
// Bilingual like the prototype; the choice is remembered in this browser only.

export function DashboardView({ data }: { data: DashboardData }) {
  const { lang, t } = useLang();
  const steward = useStewardWallet();
  const { totals, programs, payouts } = data;
  // Rupiah wording while everything is Indonesian; "local currency" once another currency is in the mix.
  const rp = allRupiah(totals.paidFiat) && programs.every((p) => p.currency === "IDR");
  // Signed-in stewards see what waits for their signature first, with a link to sign it.
  const mine = steward.address
    ? programs.flatMap((p) =>
        p.stewards.includes(steward.address!)
          ? p.stages.flatMap((s, i) => (signable(s.status) && !s.signerAddresses.includes(steward.address!) ? [{ p, s, n: i + 1 }] : []))
          : [],
      )
    : [];

  return (
    <div lang={lang}>
      <div className="wrap">
        <header className="head">
          <div>
            <p className="eyebrow">{t("Public dashboard · Stellar testnet", "Dasbor publik · Stellar testnet")}</p>
            <h1>{t("Every rupiah traced, without revealing who gave it.", "Setiap rupiah tercatat, tanpa membuka siapa pemberinya.")}</h1>
            <p className="lead">
            {t("Live from the escrows, the objection registry and the payouts.", "Langsung dari escrow, registri keberatan, dan pencairan.")}
            <InfoTip label={t("More about this", "Penjelasan")}>{t(
                "Live from the escrows, the objection registry and the payouts. Every number links to a Stellar transaction you can check yourself.",
                "Langsung dari escrow, registri keberatan, dan pencairan. Setiap angka terhubung ke transaksi Stellar yang bisa Anda periksa sendiri.",
              )}</InfoTip>
          </p>
          </div>
        </header>
        {mine.length > 0 && (
          <div className="notice" role="status">
            <p>
              <b>{t(`${mine.length} stage(s) wait for your signature.`, `${mine.length} tahap menunggu tanda tangan Anda.`)}</b>{" "}
              {mine.map(({ p, s, n }, i) => (
                <span key={`${p.id}-${n}`}>
                  {i > 0 && " · "}
                  <Link className="underline" href={`/programs/${p.id}#stage-${n}`}>
                    {p.name}, {t("stage", "tahap")} {n}: {s.title}
                  </Link>
                </span>
              ))}
            </p>
            <Link className="btn btn-primary" href="/board/approvals">
              {t("Open the board", "Buka papan pengurus")}
            </Link>
          </div>
        )}
      </div>

      <section className="band" aria-label={t("Totals", "Ringkasan")}>
        <div className="wrap totals">
          <Total
            value={formatPaid(totals.paidFiat)}
            label={
              rp
                ? t("paid out in rupiah", "dibayarkan dalam rupiah")
                : t(`paid out in local currency (${formatUsdc(totals.paidUsdc)})`, `dibayarkan dalam mata uang lokal (${formatUsdc(totals.paidUsdc)})`)
            }
          />
          <Total value={formatUsdc(totals.heldUsdc)} label={t("held in escrow", "ditahan di escrow")} />
          <Total value={formatUsdc(totals.releasedUsdc)} label={t("released by stewards", "dicairkan pengurus")} />
          <Total value={String(totals.deposits)} label={t("anonymous donations", "donasi anonim")} />
          <Total value={String(totals.objections)} label={t("verified objections", "keberatan terverifikasi")} />
          <Total value={String(totals.programs)} label={t("programs", "program")} />
        </div>
        <p className="wrap rule">
          {t(
            "Each stage needs 2 of 3 stewards to approve. If a third of donors object anonymously, the stage is held.",
            "Tiap tahap butuh persetujuan 2 dari 3 pengurus. Jika sepertiga donatur keberatan secara anonim, tahap itu ditahan.",
          )}
          {totals.stagesOnHold > 0 && ` ${t(`${totals.stagesOnHold} stage(s) on hold now.`, `${totals.stagesOnHold} tahap sedang ditahan.`)}`}
        </p>
      </section>

      <div className="wrap">
        <section className="sec" id="programs" aria-labelledby="programs-h">
          <h2 id="programs-h">{t("Programs", "Program")}</h2>
          <p className="lead">
            {t("Paid out one stage at a time, after the stewards approve.", "Dibayar per tahap, setelah pengurus menyetujui.")}
            <InfoTip label={t("More about this", "Penjelasan")}>{t(
              "Donations wait in an escrow and are paid out one stage at a time, after the stewards approve. Donor names are never stored.",
              "Donasi ditahan di escrow dan dibayar satu tahap demi satu tahap, setelah pengurus menyetujui. Nama donatur tidak pernah disimpan.",
            )}</InfoTip>
          </p>
          {programs.length === 0 ? (
            <p className="empty">{t("No programs yet.", "Belum ada program.")}</p>
          ) : (
            <div className="progs">
              {programs.map((p) => (
                <ProgramCard key={p.id} p={p} t={t} />
              ))}
            </div>
          )}
        </section>

        <section className="sec" id="payouts" aria-labelledby="payouts-h">
          <h2 id="payouts-h">{t("Payouts", "Pencairan")}</h2>
          <p className="lead">
            {rp
              ? t("Released stages, paid out in rupiah.", "Tahap yang cair, dibayar dalam rupiah.")
              : t("Released stages, paid out in local currency.", "Tahap yang cair, dibayar dalam mata uang lokal.")}
            <InfoTip label={t("More about this", "Penjelasan")}>{rp ? t(
              "Released stages, paid out in rupiah. The payout provider's sandbox is down, so the rupiah settlement is simulated (MOCK); the USDC transfers are real.",
              "Tahap yang sudah dicairkan, dibayar dalam rupiah. Sandbox penyedia pembayaran sedang mati, jadi penyelesaian rupiah disimulasikan (MOCK); transfer USDC-nya nyata.",
            ) : t(
              "Released stages, paid out in each program's local currency. The payout provider's sandbox is down and does not serve every country, so the local settlement is simulated (MOCK); the USDC transfers are real.",
              "Tahap yang sudah dicairkan, dibayar dalam mata uang lokal tiap program. Sandbox penyedia pembayaran sedang mati dan belum melayani semua negara, jadi penyelesaian lokal disimulasikan (MOCK); transfer USDC-nya nyata.",
            )}</InfoTip>
          </p>
          {payouts.length === 0 ? (
            <p className="empty">{t("No stage has been released yet.", "Belum ada tahap yang dicairkan.")}</p>
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>{t("Date", "Tanggal")}</th>
                    <th>{t("For", "Untuk")}</th>
                    <th className="num">{t("Amount", "Jumlah")}</th>
                    <th>{t("Proof", "Bukti")}</th>
                  </tr>
                </thead>
                <tbody>
                  {payouts.map((p) => (
                    <tr key={`${p.programId}-${p.stageTitle}`}>
                      <td className="mono">{new Date(p.date).toLocaleDateString(lang === "id" ? "id-ID" : "en-GB", { day: "numeric", month: "short" })}</td>
                      <td>
                        <Link href={`/programs/${p.programId}`} className="underline">
                          {p.programName}
                        </Link>
                        <span className="usdc">
                          {p.stageTitle} · {p.status}
                          {p.usdcUsd !== null && ` · USDC/USD ${p.usdcUsd.toFixed(4)}`}
                        </span>
                      </td>
                      <td className="num mono">
                        {formatFiat(p.fiatAmount, p.fiatCurrency)}
                        <span className="usdc">{formatUsdc(p.settlementUsdc)}</span>
                      </td>
                      <td>
                        {p.mock && <span className="pill pill-mock">MOCK</span>}{" "}
                        {p.releaseTxHash && (
                          <a className="underline" href={expert.tx(p.releaseTxHash)} target="_blank" rel="noreferrer">
                            {t("release", "pencairan")}
                          </a>
                        )}
                        {p.depositTxHash && (
                          <>
                            {" · "}
                            <a className="underline" href={expert.tx(p.depositTxHash)} target="_blank" rel="noreferrer">
                              {t("payout", "pembayaran")}
                            </a>
                          </>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {programs.length > 0 && (
          <section className="sec" id="stewards" aria-labelledby="stewards-h">
            <h2 id="stewards-h">{t("Stewards", "Pengurus")}</h2>
            <p className="lead">
            {t("2 of 3 stewards sign every release.", "2 dari 3 pengurus menandatangani setiap pencairan.")}
            <InfoTip label={t("More about this", "Penjelasan")}>{t(
                "Each program's approver is a Stellar account whose only signers are its 3 stewards. Stellar itself rejects an approval with fewer than 2 signatures.",
                "Penyetuju tiap program adalah akun Stellar yang penandatangannya hanya 3 pengurus. Stellar sendiri menolak persetujuan dengan kurang dari 2 tanda tangan.",
              )}</InfoTip>
          </p>
            <div className="boards">
              {programs.map((p) => (
                <div className="board" key={p.id}>
                  <h3>{p.name}</h3>
                  {p.stewards.map((s, i) => (
                    <div className="person" key={s}>
                      <span className="avatar">P{i + 1}</span>
                      <span>
                        {t(`Steward ${i + 1}`, `Pengurus ${i + 1}`)}
                        <br />
                        <a className="mono subtle underline" href={expert.account(s)} target="_blank" rel="noreferrer">
                          {shortId(s)}
                        </a>
                      </span>
                    </div>
                  ))}
                  <p className="subtle" style={{ fontSize: 13 }}>
                    {t(`Approves with ${p.approvalsTarget} of ${p.stewards.length} signatures:`, `Menyetujui dengan ${p.approvalsTarget} dari ${p.stewards.length} tanda tangan:`)}{" "}
                    <a className="mono underline" href={expert.account(p.approverAccount)} target="_blank" rel="noreferrer">
                      {shortId(p.approverAccount)}
                    </a>
                  </p>
                </div>
              ))}
            </div>
          </section>
        )}

        <footer className="foot">
          {t(
            "intereliJ runs on Stellar testnet with test money. Local currency payouts are simulated while the payout sandbox is down; each payout waits for a price guard that checks USDC/USD on two oracles, Reflector and RedStone (there is no rupiah or other ASEAN currency oracle feed). Objections are anonymous among a program's donors, so small programs give a small crowd to hide in.",
            "intereliJ berjalan di Stellar testnet dengan uang uji. Pencairan mata uang lokal disimulasikan selama sandbox pembayaran mati; setiap pencairan menunggu penjaga harga yang memeriksa USDC/USD di dua oracle, Reflector dan RedStone (belum ada feed rupiah atau mata uang ASEAN lain). Keberatan anonim di antara donatur sebuah program, jadi program kecil berarti kerumunan kecil untuk bersembunyi.",
          )}{" "}
          <Link href="/lookup" className="underline">
            {t("Look up a donation", "Cek donasi")}
          </Link>
        </footer>
      </div>
    </div>
  );
}

function Total({ value, label }: { value: string; label: string }) {
  return (
    <div className="total">
      <b className="mono">{value}</b>
      <span>{label}</span>
    </div>
  );
}

function ProgramCard({ p, t }: { p: DashProgram; t: T }) {
  const [copied, setCopied] = useState(false);
  const pct = p.totalUsdc ? Math.min(100, (p.raisedUsdc / p.totalUsdc) * 100) : 0;
  const full = p.raisedUsdc >= p.totalUsdc;
  const f = faith(p.worshipType);
  // Every stage invoice of this program, so the viewer moves between them.
  const DOCS = (p: DashProgram): DocItem[] => p.stages.flatMap((x, k) => (x.invoiceUrl ? [{ url: x.invoiceUrl, name: `${t("Stage", "Tahap")} ${k + 1}: ${x.title}` }] : []));
  return (
    <article className="prog">
      <div className="prog-head">
        <div>
          <h3>{p.name}</h3>
          <p>
            {f.label} · {p.city} · {p.description}
          </p>
        </div>
        {full && <span className="pill pill-released">{t("Fully funded", "Dana penuh")}</span>}
      </div>
      <div className="progress">
        <span className="bar" aria-hidden="true">
          <span style={{ width: `${pct}%` }} />
        </span>
        <span>
          <span className="mono">{formatUsdc(p.raisedUsdc)}</span>{" "}
          <span className="subtle">
            {t("of", "dari")} {formatUsdc(p.totalUsdc)} ({formatFiat(p.targetFiat, p.currency)}) · {p.donations} {t("donations", "donasi")}
          </span>
        </span>
      </div>
      <ol className="stages">
        {p.stages.map((s, i) => (
          <StageRow key={i} programId={p.id} n={i + 1} s={s} currency={p.currency} approvalsTarget={p.approvalsTarget} t={t} docs={DOCS(p)} />
        ))}
      </ol>
      <div className="prog-foot">
        <a className="subtle underline" href={expert.contract(p.escrowContractId)} target="_blank" rel="noreferrer">
          {t("Escrow on Stellar", "Escrow di Stellar")} · <span className="mono">{shortId(p.escrowContractId)}</span>
        </a>
        <Link className="btn btn-primary" href={`/programs/${p.id}`}>
          {t("Donate to this program", "Donasi untuk program ini")}
        </Link>
        <button
          type="button"
          className="btn btn-quiet"
          onClick={() =>
            navigator.clipboard.writeText(`${window.location.origin}/programs/${p.id}`).then(
              () => setCopied(true),
              () => setCopied(false),
            )
          }
        >
          {copied ? t("Copied", "Tersalin") : t("Copy link", "Salin tautan")}
        </button>
      </div>
    </article>
  );
}

function StageRow({
  programId,
  n,
  s,
  currency,
  approvalsTarget,
  t,
  docs,
}: {
  programId: string;
  n: number;
  s: DashStage;
  currency: Currency;
  approvalsTarget: number;
  t: T;
  docs: DocItem[];
}) {
  const phase = PHASE[s.status];
  const href = `/programs/${programId}#stage-${n}`;
  const open = s.status === "objections" || s.status === "approval" || s.status === "held";
  return (
    <li className={`stage${s.status === "released" ? " is-done" : ""}`}>
      <span className="stage-no">{n}</span>
      <span className="stage-name">
        <Link href={href}>{s.title}</Link>
        {open && (
          <span className="subtle">
            {t(`${s.signers} of ${approvalsTarget} approvals`, `${s.signers} dari ${approvalsTarget} persetujuan`)} ·{" "}
            {t(`${s.objections} of ${s.donors} donors objected`, `${s.objections} dari ${s.donors} donatur keberatan`)}{" "}
            {t(`(holds at ${holdThreshold(s.donors)})`, `(ditahan di ${holdThreshold(s.donors)})`)}
          </span>
        )}
        {s.status === "objections" && (
          <Link className="subtle underline" href={href}>
            {t("Donated? Object anonymously, or sign as a steward", "Sudah donasi? Ajukan keberatan anonim, atau tanda tangani sebagai pengurus")}
          </Link>
        )}
        {s.status === "released" && s.releaseTxHash && (
          <a className="subtle underline" href={expert.tx(s.releaseTxHash)} target="_blank" rel="noreferrer">
            {t("Released to the payout account", "Dicairkan ke rekening pembayaran")}
          </a>
        )}
        {s.report && (
          <DocLink
            className="subtle underline"
            items={[...s.report.receipts, ...s.report.photos].map((f, k) => ({ url: f.url, name: `${s.title} · ${k + 1}` }))}
          >
            {t("Proof of the work", "Bukti pengerjaan")}
          </DocLink>
        )}
        {s.invoiceUrl && (
          <DocLink className="subtle underline" items={docs} index={Math.max(0, docs.findIndex((d) => d.url === s.invoiceUrl))}>
            {t("Invoice", "Nota")}
          </DocLink>
        )}
      </span>
      <span className="stage-amt mono">{formatFiat(s.amountFiat, currency)}</span>
      <span className={`pill ${phase.pill}`}>{t(phase.en, phase.id)}</span>
    </li>
  );
}
