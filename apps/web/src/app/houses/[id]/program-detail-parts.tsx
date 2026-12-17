"use client";

import { useState, useSyncExternalStore } from "react";
import { Icon } from "@/components/proto/icon";
import { expert, shortId } from "@/lib/config";
import { fmtDate, useLang, type T } from "@/lib/i18n";
import { formatFiat } from "@/lib/asean";
import { formatUsdc } from "@/lib/program";
import { notesForProgram } from "@/lib/notes";
import { useCountdown } from "@/lib/use-countdown";
import { PHASE, stagePhase, type StagePhase } from "@/lib/stage-phase";
import type { ProgramView } from "@/lib/server/program-view";

// Parts of the program detail (house page, Program tab): the status line, and, folded for verifiers, the escrow
// overview, stewards and timing; a role-aware actions card for stewards. Everything is read from the program view;
// a step that has not happened shows "Waiting", never a placeholder date.

export type Role = "steward" | "donor" | "visitor";

/** The stage people care about now: the first one not released yet, else the last one. */
export function activeStage(view: ProgramView): number {
  const i = view.stages.findIndex((s) => stagePhase(s) !== "released");
  return i === -1 ? view.stages.length - 1 : i;
}

/** "Completed" once every stage is released; otherwise the active stage's phase. */
export function programStatus(view: ProgramView): { phase: StagePhase | "done"; en: string; id: string; pill: string } {
  if (view.stages.every((s) => stagePhase(s) === "released")) return { phase: "done", en: "Completed", id: "Selesai", pill: "pill-released" };
  const i = activeStage(view);
  const phase = stagePhase(view.stages[i]);
  const n = view.stages.length > 1 ? i + 1 : null;
  return { phase, pill: PHASE[phase].pill, en: n ? `Stage ${n}: ${PHASE[phase].en}` : PHASE[phase].en, id: n ? `Tahap ${n}: ${PHASE[phase].id}` : PHASE[phase].id };
}

/** Steward if the signed-in Freighter account is one of the program's stewards, donor if this device holds a deposit
 *  note for it, else visitor. The notes live in localStorage, so the server render says visitor. */
const noSubscribe = () => () => {};

export function useRole(view: ProgramView, stewardAddress: string | null): Role {
  const donor = useSyncExternalStore(
    noSubscribe,
    () => notesForProgram(view.program.id).length > 0,
    () => false,
  );
  if (stewardAddress && view.program.stewards.includes(stewardAddress)) return "steward";
  return donor ? "donor" : "visitor";
}

const ROLE: Record<Role, [string, string]> = {
  steward: ["You are a steward", "Anda pengurus"],
  donor: ["You gave to this program", "Anda donatur program ini"],
  visitor: ["Visitor", "Pengunjung"],
};

export function RoleTag({ role, t }: { role: Role; t: T }) {
  return (
    <span className="pill pill-locked inline-flex items-center gap-1">
      <Icon name={role === "steward" ? "board" : role === "donor" ? "donations" : "eye"} className="size-3.5" />
      {t(...ROLE[role])}
    </span>
  );
}

/** One plain sentence on where the program is now (the program card's status line), and whether it needs care. */
export function useStatusLine(view: ProgramView, index: number): { warn: boolean; text: string } {
  const { t } = useLang();
  const s = view.stages[index];
  const phase = stagePhase(s);
  const n = index + 1;
  const of = view.stages.length;
  const target = view.program.approvalsTarget;
  const signed = s.state?.approval?.signers.length ?? 0;
  const expires = useCountdown(s.state?.approval?.expiresAt);
  if (view.stages.every((x) => stagePhase(x) === "released"))
    return { warn: false, text: t("Every stage is paid out. The receipts and work photos are below.", "Semua tahap sudah dibayar. Kwitansi dan foto pengerjaan ada di bawah.") };
  if (phase === "held")
    return { warn: true, text: t(`Stage ${n} of ${of} is on hold: a third of donors objected.`, `Tahap ${n} dari ${of} ditahan: sepertiga donatur berkeberatan.`) };
  if (phase === "objections" || phase === "approval")
    return {
      warn: false,
      text:
        t(
          `Stage ${n} of ${of}: invoice posted, ${signed} of ${target} stewards have signed. Donors can object until then.`,
          `Tahap ${n} dari ${of}: nota diunggah, ${signed} dari ${target} pengurus sudah menandatangani. Donatur bisa berkeberatan sampai saat itu.`,
        ) + (expires ? t(` Signatures expire in ${expires}.`, ` Tanda tangan kedaluwarsa dalam ${expires}.`) : ""),
    };
  if (phase === "approved" || (phase === "released" && s.state && !s.state.payout))
    return { warn: true, text: t(`Stage ${n} of ${of}: approved, the payout is not finished yet.`, `Tahap ${n} dari ${of}: disetujui, pembayaran belum selesai.`) };
  if (phase === "released" && !s.report)
    return { warn: false, text: t(`Stage ${n} of ${of} is paid. Waiting for the receipt and work photos.`, `Tahap ${n} dari ${of} sudah dibayar. Menunggu kwitansi dan foto pengerjaan.`) };
  return {
    warn: false,
    text: t(
      `Stage ${n} of ${of}: waiting for the stewards to ask for it with an invoice. Gifts wait safely in escrow.`,
      `Tahap ${n} dari ${of}: menunggu pengurus mengajukan dengan nota. Donasi menunggu aman di escrow.`,
    ),
  };
}

/** Locked in escrow, released so far and paid out locally, with one split bar for the first two. */
export function EscrowOverview({ view }: { view: ProgramView }) {
  const { t } = useLang();
  const p = view.program;
  const per = p.fiatPerUsdc;
  const money = (n: number) => formatFiat(n, p.currency);
  const locked = view.escrow?.balanceUsdc ?? null;
  const released = p.stages.reduce((n, x, i) => n + (stagePhase(view.stages[i]) === "released" ? x.amountUsdc : 0), 0);
  const paid = view.stages.reduce((n, s) => n + (s.state?.payout && s.state.payout.status === "completed" ? s.state.payout.fiatAmount : 0), 0);
  const total = (locked ?? 0) + released;
  const pct = (x: number) => (total > 0 ? (x / total) * 100 : 0);
  const target = p.stages.reduce((n, x) => n + x.amountUsdc, 0);
  return (
    <section className="panel">
      <header className="panel-head">
        <div>
          <h2>{t("Escrow overview", "Ringkasan escrow")}</h2>
          <p className="panel-sub">{t("Where the money of this program is now.", "Posisi uang program ini sekarang.")}</p>
        </div>
      </header>
      <p className="flex flex-wrap items-baseline gap-x-2">
        <span className="mono text-2xl">{locked === null ? "-" : money(total * per)}</span>
        <span className="text-sm text-muted-foreground">
          {t("raised of", "terkumpul dari")} {money(p.targetFiat)} · {formatUsdc(locked === null ? 0 : total)} {t("of", "dari")} {formatUsdc(target)} ·{" "}
          {t(`${view.donations.length} donations`, `${view.donations.length} donasi`)}
        </span>
      </p>
      <div className="split-track my-1" role="img" aria-label={t(`${formatUsdc(locked ?? 0)} locked, ${formatUsdc(released)} released`, `${formatUsdc(locked ?? 0)} terkunci, ${formatUsdc(released)} cair`)}>
        <span className="split-locked" style={{ width: `${pct(locked ?? 0)}%` }} />
        <span className="split-released" style={{ width: `${pct(released)}%` }} />
      </div>
      <dl className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="flex flex-col gap-0.5">
          <dt className="fig-label flex items-center gap-1.5">
            <span className="split-key split-locked" />
            {t("Locked in escrow", "Terkunci di escrow")}
          </dt>
          <dd className="mono text-lg">{locked === null ? t("Unavailable", "Tidak terbaca") : money(locked * per)}</dd>
          <dd className="fig-note">{locked === null ? "" : formatUsdc(locked)}</dd>
        </div>
        <div className="flex flex-col gap-0.5">
          <dt className="fig-label flex items-center gap-1.5">
            <span className="split-key split-released" />
            {t("Released", "Dicairkan")}
          </dt>
          <dd className="mono text-lg">{money(released * per)}</dd>
          <dd className="fig-note">{formatUsdc(released)}</dd>
        </div>
        <div className="flex flex-col gap-0.5">
          <dt className="fig-label">{t("Paid to the vendor", "Dibayar ke toko")}</dt>
          <dd className="mono text-lg">{money(paid)}</dd>
          <dd className="fig-note">{t("Local currency payouts that completed", "Pembayaran mata uang lokal yang selesai")}</dd>
        </div>
      </dl>
    </section>
  );
}

/** The program's stewards, each with a copy button, and a check on those who signed the active stage's approval. */
export function StewardsCard({ view, index }: { view: ProgramView; index: number }) {
  const { t } = useLang();
  const [copied, setCopied] = useState<string | null>(null);
  const p = view.program;
  const state = view.stages[index].state;
  const signers = new Set(state?.approval?.signers ?? []);
  const approvedOnChain = !!state?.approveTxHash;
  return (
    <section className="panel">
      <header className="panel-head">
        <div>
          <h2>{t("Stewards", "Pengurus")}</h2>
          <p className="panel-sub">
            {t(
              `${p.approvalsTarget} of ${p.stewards.length} must sign to release a stage. Signatures for stage ${index + 1}:`,
              `${p.approvalsTarget} dari ${p.stewards.length} harus menandatangani untuk mencairkan tahap. Tanda tangan tahap ${index + 1}:`,
            )}
          </p>
        </div>
      </header>
      <ul className="flex flex-col gap-2">
        {p.stewards.map((s, i) => {
          const did = signers.has(s);
          return (
            <li key={s} className="flex items-center gap-3 rounded-[12px] border px-3 py-2">
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium">{t(`Steward ${i + 1}`, `Pengurus ${i + 1}`)}</span>
                <a className="mono block truncate text-xs underline" href={expert.account(s)} target="_blank" rel="noreferrer" title={s}>
                  {shortId(s)}
                </a>
              </span>
              {did && (
                <span className="pill pill-released inline-flex items-center gap-1">
                  <Icon name="check" className="size-3.5" />
                  {t("Signed", "Sudah tanda tangan")}
                </span>
              )}
              <button
                type="button"
                className="btn btn-quiet btn-sm"
                aria-label={t(`Copy the address of steward ${i + 1}`, `Salin alamat pengurus ${i + 1}`)}
                onClick={() => navigator.clipboard.writeText(s).then(() => setCopied(s), () => setCopied(null))}
              >
                <Icon name="copy" />
                {copied === s ? t("Copied", "Tersalin") : t("Copy", "Salin")}
              </button>
            </li>
          );
        })}
      </ul>
      {approvedOnChain && signers.size === 0 && (
        <p className="hint">
          {t(
            `Stage ${index + 1} was approved on Stellar with ${p.approvalsTarget} signatures.`,
            `Tahap ${index + 1} disetujui di Stellar dengan ${p.approvalsTarget} tanda tangan.`,
          )}{" "}
          <a className="underline" href={expert.tx(state!.approveTxHash!)} target="_blank" rel="noreferrer">
            {t("View transaction", "Lihat transaksi")}
          </a>
        </p>
      )}
    </section>
  );
}

/** Real dates only: when the program started, when the active stage was asked for, and any live deadline. */
export function TimingCard({ view, index }: { view: ProgramView; index: number }) {
  const { t, locale } = useLang();
  const st = view.stages[index].state;
  const left = useCountdown(st?.approval?.expiresAt);
  const rows: [string, string][] = [[t("Program created", "Program dibuat"), fmtDate(view.program.createdAt, locale, true)]];
  rows.push([t(`Stage ${index + 1} requested`, `Tahap ${index + 1} diajukan`), st ? fmtDate(st.requestedAt, locale, true) : t("Waiting", "Menunggu")]);
  if (st?.approval && left) {
    rows.push([t("Signatures expire", "Tanda tangan kedaluwarsa"), fmtDate(st.approval.expiresAt, locale, true)]);
    rows.push([t("Time left to sign", "Sisa waktu tanda tangan"), left]);
  }
  if (st?.releasedAt) rows.push([t(`Stage ${index + 1} released`, `Tahap ${index + 1} cair`), fmtDate(st.releasedAt, locale, true)]);
  return (
    <section className="panel">
      <header className="panel-head">
        <h2>{t("Timing", "Waktu")}</h2>
      </header>
      <dl className="kv kv-rows">
        {rows.map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd className="mono">{v}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

/** What this person can do now; each action jumps to its panel. Renders nothing when there is nothing to do. */
export function ActionsCard({ view, index, role, onDonate }: { view: ProgramView; index: number; role: Role; onDonate: () => void }) {
  const { t } = useLang();
  const s = view.stages[index];
  const phase = stagePhase(s);
  const n = index + 1;
  const go = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
  const funding = view.stages.some((x) => stagePhase(x) !== "released");
  const actions: { label: string; primary?: boolean; run: () => void }[] = [];
  if (role !== "steward" && funding) actions.push({ label: t("Donate to this program", "Donasi ke program ini"), primary: true, run: onDonate });
  if (role !== "steward" && s.objections?.windowOpen && phase === "objections")
    actions.push({ label: t(`Question stage ${n} anonymously`, `Pertanyakan tahap ${n} secara anonim`), run: () => go(`stage-${n}`) });
  if (role === "steward") {
    if (phase === "waiting" && (index === 0 || stagePhase(view.stages[index - 1]) === "released"))
      actions.push({ label: t(`Request stage ${n} with an invoice`, `Ajukan tahap ${n} dengan nota`), primary: true, run: () => go(`stage-${n}`) });
    if (phase === "objections" || phase === "approval")
      actions.push({ label: t(`Review and sign stage ${n}`, `Periksa dan tanda tangani tahap ${n}`), primary: true, run: () => go(`stage-${n}`) });
    if (phase === "approved" || (phase === "released" && s.state && !s.state.payout))
      actions.push({ label: t(`Retry the payout of stage ${n}`, `Ulangi pembayaran tahap ${n}`), run: () => go(`stage-${n}`) });
    if (phase === "released" && !s.report) actions.push({ label: t(`Post the report for stage ${n}`, `Kirim laporan tahap ${n}`), primary: true, run: () => go(`stage-${n}`) });
  }
  if (!actions.length) return null;
  return (
    <section className="panel">
      <header className="panel-head">
        <h2>{t("Actions", "Tindakan")}</h2>
      </header>
      <div className="flex flex-col gap-2">
        {actions.map((a) => (
          <button key={a.label} type="button" className={`btn ${a.primary ? "btn-primary" : "btn-quiet"} justify-start`} onClick={a.run}>
            {a.label}
          </button>
        ))}
      </div>
    </section>
  );
}
