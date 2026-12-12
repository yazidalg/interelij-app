"use client";

import Link from "next/link";
import { useState, useSyncExternalStore } from "react";
import { expert, shortId } from "@/lib/config";
import type { DashProgram, DashStage, DashboardData } from "@/lib/dashboard";
import { formatIdr, formatUsdc } from "@/lib/program";

// Public dashboard in the team prototype's design (dashboard/ at the repo root), on real data: escrow
// balances and milestone flags from Stellar, objections from the registry contract, payouts from Supabase.
// Bilingual like the prototype; the choice is remembered in this browser only.

type Lang = "en" | "id";
const LANG_KEY = "ij-lang";
const langEvent = "ij:lang";
const langStore = {
  get: (): Lang => {
    try {
      return localStorage.getItem(LANG_KEY) === "id" ? "id" : "en";
    } catch {
      return "en";
    }
  },
  set: (l: Lang) => {
    try {
      localStorage.setItem(LANG_KEY, l);
    } catch {
      // private mode: the switch still works for this page view
    }
    window.dispatchEvent(new Event(langEvent));
  },
  subscribe: (cb: () => void) => {
    window.addEventListener(langEvent, cb);
    return () => window.removeEventListener(langEvent, cb);
  },
};

const WORSHIP: Record<string, [string, string]> = {
  mosque: ["Mosque", "Masjid"],
  church: ["Church", "Gereja"],
  temple: ["Temple", "Pura"],
  vihara: ["Vihara", "Vihara"],
  other: ["House of worship", "Rumah ibadah"],
};

export function DashboardView({ data }: { data: DashboardData }) {
  const lang = useSyncExternalStore(langStore.subscribe, langStore.get, () => "en" as Lang);
  const t = (en: string, id: string) => (lang === "id" ? id : en);
  const { totals, programs, payouts } = data;

  return (
    <div lang={lang}>
      <div className="wrap">
        <header className="head">
          <div>
            <p className="eyebrow">{t("Public dashboard · Stellar testnet", "Dasbor publik · Stellar testnet")}</p>
            <h1>{t("Every rupiah traced, without revealing who gave it.", "Setiap rupiah tercatat, tanpa membuka siapa pemberinya.")}</h1>
            <p className="lead">
              {t(
                "Live from the escrows, the objection registry and the payouts. Every number links to a Stellar transaction you can check yourself.",
                "Langsung dari escrow, registri keberatan, dan pencairan. Setiap angka terhubung ke transaksi Stellar yang bisa Anda periksa sendiri.",
              )}
            </p>
          </div>
          <div className="lang" role="group" aria-label={t("Language", "Bahasa")}>
            <button type="button" aria-pressed={lang === "id"} onClick={() => langStore.set("id")}>
              ID
            </button>
            <button type="button" aria-pressed={lang === "en"} onClick={() => langStore.set("en")}>
              EN
            </button>
          </div>
        </header>
      </div>

      <section className="band" aria-label={t("Totals", "Ringkasan")}>
        <div className="wrap totals">
          <Total value={formatIdr(totals.rupiahPaid)} label={t("paid out in rupiah", "dibayarkan dalam rupiah")} />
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
            {t(
              "Donations wait in an escrow and are paid out one stage at a time, after the stewards approve. Donor names are never stored.",
              "Donasi ditahan di escrow dan dibayar satu tahap demi satu tahap, setelah pengurus menyetujui. Nama donatur tidak pernah disimpan.",
            )}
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
            {t(
              "Released stages, paid out in rupiah. The payout provider's sandbox is down, so the rupiah settlement is simulated (MOCK); the USDC transfers are real.",
              "Tahap yang sudah dicairkan, dibayar dalam rupiah. Sandbox penyedia pembayaran sedang mati, jadi penyelesaian rupiah disimulasikan (MOCK); transfer USDC-nya nyata.",
            )}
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
                        {formatIdr(p.fiatAmount)}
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
              {t(
                "Each program's approver is a Stellar account whose only signers are its 3 stewards. Stellar itself rejects an approval with fewer than 2 signatures.",
                "Penyetuju tiap program adalah akun Stellar yang penandatangannya hanya 3 pengurus. Stellar sendiri menolak persetujuan dengan kurang dari 2 tanda tangan.",
              )}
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
            "intereliJ runs on Stellar testnet with test money. Rupiah payouts are simulated while the payout sandbox is down; the oracle reading is Reflector's USDC/USD (there is no rupiah oracle feed). Objections are anonymous among a program's donors, so small programs give a small crowd to hide in.",
            "intereliJ berjalan di Stellar testnet dengan uang uji. Pencairan rupiah disimulasikan selama sandbox pembayaran mati; data oracle adalah USDC/USD dari Reflector (belum ada feed rupiah). Keberatan anonim di antara donatur sebuah program, jadi program kecil berarti kerumunan kecil untuk bersembunyi.",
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

type T = (en: string, id: string) => string;

function ProgramCard({ p, t }: { p: DashProgram; t: T }) {
  const [copied, setCopied] = useState(false);
  const pct = p.totalUsdc ? Math.min(100, (p.raisedUsdc / p.totalUsdc) * 100) : 0;
  const full = p.raisedUsdc >= p.totalUsdc;
  const [en, id] = WORSHIP[p.worshipType] ?? WORSHIP.other;
  return (
    <article className="prog">
      <div className="prog-head">
        <div>
          <h3>{p.name}</h3>
          <p>
            {t(en, id)} · {p.city} · {p.description}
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
            {t("of", "dari")} {formatUsdc(p.totalUsdc)} ({formatIdr(p.targetIdr)}) · {p.donations} {t("donations", "donasi")}
          </span>
        </span>
      </div>
      <ol className="stages">
        {p.stages.map((s, i) => (
          <StageRow key={i} n={i + 1} s={s} approvalsTarget={p.approvalsTarget} t={t} />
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

function StageRow({ n, s, approvalsTarget, t }: { n: number; s: DashStage; approvalsTarget: number; t: T }) {
  const pill = {
    released: ["pill-released", t("Paid out", "Sudah dibayar")],
    approved: ["pill-pending", t("Approved, releasing", "Disetujui, dicairkan")],
    objections: ["pill-pending", t("Awaiting approval", "Menunggu persetujuan")],
    held: ["pill-held", t("On hold", "Ditahan")],
    locked: ["pill-locked", t("Locked", "Terkunci")],
  }[s.status];
  const needed = Math.max(1, Math.ceil(s.donors / 3));
  return (
    <li className={`stage${s.status === "released" ? " is-done" : ""}`}>
      <span className="stage-no">{n}</span>
      <span className="stage-name">
        {s.title}
        {(s.status === "objections" || s.status === "held") && (
          <span className="subtle">
            {t(`${s.signers} of ${approvalsTarget} approvals`, `${s.signers} dari ${approvalsTarget} persetujuan`)} ·{" "}
            {t(`${s.objections} of ${s.donors} donors objected`, `${s.objections} dari ${s.donors} donatur keberatan`)}{" "}
            {t(`(holds at ${needed})`, `(ditahan di ${needed})`)}
          </span>
        )}
        {s.status === "released" && s.releaseTxHash && (
          <a className="subtle underline" href={expert.tx(s.releaseTxHash)} target="_blank" rel="noreferrer">
            {t("Released to the payout account", "Dicairkan ke rekening pembayaran")}
          </a>
        )}
        {s.invoiceUrl && (
          <a className="subtle underline" href={s.invoiceUrl} target="_blank" rel="noreferrer">
            {t("Invoice", "Nota")}
          </a>
        )}
      </span>
      <span className="stage-amt mono">{formatIdr(s.amountIdr)}</span>
      <span className={`pill ${pill[0]}`}>{pill[1]}</span>
    </li>
  );
}
