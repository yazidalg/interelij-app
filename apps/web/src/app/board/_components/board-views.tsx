"use client";

import Link from "next/link";
import { useState } from "react";
import { Icon, type IconName } from "@/components/proto/icon";
import { ApprovePanel } from "@/components/stage/approve-panel";
import { StageCard } from "@/components/stage/stage-card";
import { expert, shortId } from "@/lib/config";
import { formatFiat } from "@/lib/asean";
import { allRupiah, formatPaid, paidByCurrency, type DashProgram, type DashStage } from "@/lib/dashboard";
import type { FeedEvent } from "@/lib/feed";
import { fmtDate, useLang, type T } from "@/lib/i18n";
import { currencyWord, faith, formatUsdc } from "@/lib/program";
import { PHASE, holdThreshold, signable } from "@/lib/stage-phase";
import { useBoard, waitingForMe } from "./board-context";
import { InfoTip } from "@/components/proto/info-tip";
import { DocLink } from "@/components/doc-viewer";

// Board pages from the prototype (dash.js, views-main.js, views-ops.js), on the steward's real programs.
// Not ported, because the app has no data for them yet: payee QRIS details, photo reports, "hold and ask",
// public answers, temporary committees, branches and paid plans. Steward names are not stored, only addresses.

const heldOf = (p: DashProgram) => p.raisedUsdc - p.stages.reduce((n, s) => n + (s.status === "released" ? s.amountUsdc : 0), 0);

function Pill({ s, t }: { s: DashStage; t: T }) {
  const ph = PHASE[s.status];
  return <span className={`pill ${ph.pill === "pill-held" ? "pill-bad" : ph.pill}`}>{t(ph.en, ph.id)}</span>;
}

function Empty({ title, body, cta, icon = "info" }: { title: string; body?: string; cta?: React.ReactNode; icon?: IconName }) {
  return (
    <div className="empty">
      <span className="empty-ic" aria-hidden="true">
        <Icon name={icon} />
      </span>
      <p className="empty-title">{title}</p>
      {body && <p>{body}</p>}
      {cta}
    </div>
  );
}

function Track({ p, t }: { p: DashProgram; t: T }) {
  const total = p.totalUsdc || 1;
  return (
    <div className="track" role="img" aria-label={p.stages.map((s) => `${s.title}: ${t(PHASE[s.status].en, PHASE[s.status].id)}`).join("; ")}>
      {p.stages.map((s, i) => (
        <span
          key={i}
          className={`seg ${s.status === "released" ? "seg-released" : signable(s.status) || s.status === "approved" ? "seg-pending" : s.status === "held" ? "seg-pending" : "seg-locked"}`}
          style={{ ["--w" as string]: ((s.amountUsdc / total) * 100).toFixed(2) }}
          title={s.title}
        />
      ))}
    </div>
  );
}

function Signers({ p, s, me, dark, t }: { p: DashProgram; s: DashStage; me: string; dark?: boolean; t: T }) {
  return (
    <ol className={`signers${dark ? "" : " signers-light"}`} aria-label={t("Approvals", "Persetujuan")}>
      {p.stewards.map((a, i) => {
        const signed = s.signerAddresses.includes(a);
        const cls = signed ? "is-done" : s.status === "released" || s.status === "approved" ? "is-optional" : "";
        return (
          <li key={a} className={`signer ${cls}${a === me && !signed ? " is-you" : ""}`}>
            <span className="sig-mark" aria-hidden="true">
              <Icon name="check" />
            </span>
            <span className="sig-text">
              <span className="sig-role">
                {t(`Steward ${i + 1}`, `Pengurus ${i + 1}`)}
                {a === me && <em> {t("you", "Anda")}</em>}
              </span>
              <span className="sig-meta">
                <span className="mono">{shortId(a)}</span> ·{" "}
                {signed ? t("Signed", "Sudah tanda tangan") : s.status === "released" || s.status === "approved" ? t("Not needed", "Tidak perlu") : t("Waiting", "Menunggu")}
              </span>
            </span>
          </li>
        );
      })}
      <li className="sig-rule">
        {p.approvalsTarget} {t("of", "dari")} {p.stewards.length} {t("required", "dibutuhkan")}
      </li>
    </ol>
  );
}

function StageRows({ p, t }: { p: DashProgram; t: T }) {
  return (
    <ol className="stages">
      {p.stages.map((s, i) => (
        <li key={i} className={`stage${signable(s.status) ? " is-current" : ""}`}>
          <span className="stage-no">{i + 1}</span>
          <span className="stage-name">
            <Link href={`/board/programs/${p.id}#stage-${i + 1}`}>{s.title}</Link>
            <span className="subtle">{s.note || (s.requestedAt ? "" : t("Requested with an invoice when the work is ready", "Diajukan dengan nota saat pekerjaan siap"))}</span>
          </span>
          <span className="pips" aria-label={`${s.signers} ${t("of", "dari")} ${p.approvalsTarget}`}>
            {Array.from({ length: p.approvalsTarget }, (_, k) => (
              <i key={k} className={k < s.signers || s.status === "released" || s.status === "approved" ? "on" : ""} />
            ))}
            <b>
              {s.status === "released" || s.status === "approved" ? p.approvalsTarget : s.signers}/{p.approvalsTarget}
            </b>
          </span>
          <span className="stage-amt mono">{formatFiat(s.amountFiat, p.currency)}</span>
          <Pill s={s} t={t} />
          <span className="stage-when subtle">
            {s.status === "objections" || s.status === "approval" || s.status === "held"
              ? t(`${s.objections} of ${s.donors} donors objected`, `${s.objections} dari ${s.donors} donatur keberatan`)
              : s.releasedAt
                ? `${t("Released", "Cair")} ${s.releasedAt.slice(0, 10)}`
                : ""}
          </span>
        </li>
      ))}
    </ol>
  );
}

// ---------- Overview ----------

export function BoardOverview() {
  const board = useBoard();
  const { t, locale } = useLang();
  const { data, me, feed } = board;
  const mine = waitingForMe(board);
  const ps = data.programs;
  const heldOne = ps.flatMap((p) => p.stages.flatMap((s, i) => (s.status === "held" ? [{ p, s, i }] : [])))[0];
  const signedOne = ps.flatMap((p) => p.stages.flatMap((s, i) => (signable(s.status) && s.signerAddresses.includes(me) ? [{ p, s, i }] : [])))[0];
  const unreported = ps.flatMap((p) => p.stages.flatMap((s, i) => (s.status === "released" && !s.report ? [{ p, s, i }] : [])))[0];
  const ready = ps.flatMap((p) =>
    p.stages.flatMap((s, i) => (s.status === "waiting" && (i === 0 || (p.stages[i - 1].status === "released" && p.stages[i - 1].report)) ? [{ p, s, i }] : [])),
  )[0];
  const held = ps.reduce((n, p) => n + heldOf(p), 0);
  const released = ps.reduce((n, p) => n + p.stages.reduce((m, s) => m + (s.status === "released" ? s.amountUsdc : 0), 0), 0);
  const paid = paidByCurrency(data.payouts);
  const openObj = ps.reduce((n, p) => n + p.stages.reduce((m, s) => m + (signable(s.status) || s.status === "held" ? s.objections : 0), 0), 0);

  let attention: React.ReactNode;
  if (mine.length) {
    const { p, s, index } = mine[0];
    const left = p.approvalsTarget - s.signers;
    attention = (
      <section className="attention" aria-labelledby="att-title">
        <div className="att-main">
          <p className="att-label">
            <span className="pulse" aria-hidden="true" />
            {t("Waiting for your signature", "Menunggu tanda tangan Anda")}
          </p>
          <h2 id="att-title">
            {p.name} · {t("Stage", "Tahap")} {index + 1} · {s.title}
          </h2>
          <p className="att-amount mono">{formatFiat(s.amountFiat, p.currency)}</p>
          <p className="att-copy">
            {left === 1
              ? t(
                  "Yours is the last signature needed. Once you sign, the escrow releases this stage and the payout starts. It cannot be pulled back.",
                  "Tinggal tanda tangan Anda. Setelah Anda tanda tangani, escrow mencairkan tahap ini dan pembayaran dimulai. Tidak bisa ditarik kembali.",
                )
              : t(`${left} signatures are still needed, including yours.`, `Masih perlu ${left} tanda tangan, termasuk dari Anda.`)}
          </p>
          {s.note && <p className="att-note">“{s.note}”</p>}
          <dl className="att-facts">
            <div>
              <dt>{t("Invoice", "Nota")}</dt>
              <dd>
                {s.invoiceUrl ? (
                  <DocLink items={[{ url: s.invoiceUrl, name: `${p.name} · ${t("Stage", "Tahap")} ${index + 1}` }]}>{t("Open the invoice", "Buka nota")}</DocLink>
                ) : (
                  "-"
                )}
                <br />
                <span className="subtle">
                  {t("requested by", "diajukan oleh")} <span className="mono">{s.requestedBy ? shortId(s.requestedBy) : "-"}</span>
                </span>
              </dd>
            </div>
            <div>
              <dt>{t("Donor objections", "Keberatan donatur")}</dt>
              <dd>
                {s.objections} {t("of", "dari")} {s.donors}
                <br />
                <span className="subtle">
                  {t("held at", "ditahan di")} {holdThreshold(s.donors)}
                </span>
              </dd>
            </div>
            <div>
              <dt>{t("Paid to", "Dibayar ke")}</dt>
              <dd>
                <span className="mono">{shortId(p.payoutAccount)}</span>
                <br />
                <span className="subtle">{t(`payout account, then ${currencyWord(p.currency)}`, `rekening pembayaran, lalu ${currencyWord(p.currency)}`)}</span>
              </dd>
            </div>
          </dl>
          <div className="att-actions">
            <Link className="btn btn-invert" href="/board/approvals">
              <Icon name="lock" />
              <span>{t("Review and sign in Freighter", "Periksa dan tanda tangani di Freighter")}</span>
            </Link>
            <Link className="btn btn-ghost-inv" href={`/board/programs/${p.id}#stage-${index + 1}`}>
              {t("Open program", "Buka program")}
            </Link>
          </div>
        </div>
        <Signers p={p} s={s} me={me} dark t={t} />
      </section>
    );
  } else if (heldOne) {
    const { p, s, i } = heldOne;
    attention = (
      <section className="attention attention-warn" aria-labelledby="att-title">
        <div className="att-main">
          <p className="att-label">{t("Held by donor objections", "Ditahan karena keberatan donatur")}</p>
          <h2 id="att-title">
            {p.name} · {t("Stage", "Tahap")} {i + 1} · {s.title}
          </h2>
          <p className="att-copy">
            {t(
              `${s.objections} of ${s.donors} donors objected, a third or more. Stewards cannot approve this stage.`,
              `${s.objections} dari ${s.donors} donatur keberatan, sepertiga atau lebih. Pengurus tidak bisa menyetujui tahap ini.`,
            )}
          </p>
          <div className="att-actions">
            <Link className="btn btn-invert" href="/board/objections">
              {t("See objections", "Lihat keberatan")}
            </Link>
          </div>
        </div>
        <Signers p={p} s={s} me={me} dark t={t} />
      </section>
    );
  } else if (signedOne) {
    const { p, s, i } = signedOne;
    const left = p.approvalsTarget - s.signers;
    attention = (
      <section className="attention attention-calm" aria-labelledby="att-title">
        <div className="att-main">
          <p className="att-label">{t("You signed", "Anda sudah menandatangani")}</p>
          <h2 id="att-title">
            {p.name} · {t("Stage", "Tahap")} {i + 1} · {s.title}
          </h2>
          <p className="att-amount mono">{formatFiat(s.amountFiat, p.currency)}</p>
          <p className="att-copy">
            {t(`Waiting for ${left} more signature(s). Nothing else needs you right now.`, `Menunggu ${left} tanda tangan lagi. Tidak ada lagi yang perlu Anda kerjakan sekarang.`)}
          </p>
          <div className="att-actions">
            <Link className="btn btn-ghost-inv" href={`/board/programs/${p.id}#stage-${i + 1}`}>
              {t("Open program", "Buka program")}
            </Link>
          </div>
        </div>
        <Signers p={p} s={s} me={me} dark t={t} />
      </section>
    );
  } else if (unreported) {
    const { p, s, i } = unreported;
    attention = (
      <section className="attention attention-warn" aria-labelledby="att-title">
        <div className="att-main">
          <p className="att-label">{t("Report needed", "Laporan dibutuhkan")}</p>
          <h2 id="att-title">
            {p.name} · {t("Stage", "Tahap")} {i + 1} · {s.title}
          </h2>
          <p className="att-amount mono">{formatFiat(s.amountFiat, p.currency)}</p>
          <p className="att-copy">
            {t(
              "Released and paid. Post the paid receipt and photos of the work so donors can see them; the next stage can be requested after that.",
              "Sudah cair dan dibayar. Kirim kwitansi lunas dan foto pengerjaan agar donatur bisa melihatnya; tahap berikutnya bisa diajukan setelah itu.",
            )}
          </p>
          <div className="att-actions">
            <Link className="btn btn-invert" href={`/board/programs/${p.id}#stage-${i + 1}`}>
              {t("Add report", "Isi laporan")}
            </Link>
          </div>
        </div>
      </section>
    );
  } else if (ready) {
    const { p, s, i } = ready;
    attention = (
      <section className="attention attention-calm" aria-labelledby="att-title">
        <div className="att-main">
          <p className="att-label">{t("Ready when the work is", "Siap saat pekerjaannya siap")}</p>
          <h2 id="att-title">
            {p.name} · {t("Stage", "Tahap")} {i + 1} · {s.title}
          </h2>
          <p className="att-amount mono">{formatFiat(s.amountFiat, p.currency)}</p>
          <p className="att-copy">
            {t(
              "Request this stage with the invoice or quote. Donors can object while the stewards sign.",
              "Ajukan tahap ini dengan nota atau penawaran. Donatur bisa mengajukan keberatan selama pengurus menandatangani.",
            )}
          </p>
          <div className="att-actions">
            <Link className="btn btn-invert" href={`/board/programs/${p.id}#stage-${i + 1}`}>
              {t("Request release", "Ajukan pencairan")}
            </Link>
          </div>
        </div>
      </section>
    );
  } else {
    attention = (
      <section className="attention attention-calm" aria-labelledby="att-title">
        <div className="att-main">
          <p className="att-label">{t("All clear", "Semua beres")}</p>
          <h2 id="att-title">{ps.length ? t("Nothing needs your signature", "Tidak ada yang perlu Anda tanda tangani") : t("You are not on a program yet", "Anda belum menjadi pengurus program")}</h2>
          <p className="att-copy">
            {ps.length
              ? t("New requests show up here first.", "Pengajuan baru akan muncul di sini lebih dulu.")
              : t("Register your house of worship and its first program. You need the addresses of 3 stewards.", "Daftarkan rumah ibadah dan program pertamanya. Anda butuh alamat 3 pengurus.")}
          </p>
          <div className="att-actions">
            <Link className="btn btn-invert" href="/programs/new">
              {t("Start a program", "Buat program")}
            </Link>
          </div>
        </div>
      </section>
    );
  }

  return (
    <>
      {attention}
      <section className="figures" aria-label={t("Money at a glance", "Ringkasan dana")}>
        <Link className="figure" href="/board/programs">
          <p className="fig-label">{t("Held in escrow", "Ditahan di escrow")}</p>
          <p className="fig-value mono">{formatUsdc(held)}</p>
          <p className="fig-note">{t("Locked until 2 of 3 stewards sign", "Terkunci sampai 2 dari 3 pengurus tanda tangan")}</p>
        </Link>
        <Link className="figure" href="/board/payouts">
          <p className="fig-label">{t("Released", "Sudah cair")}</p>
          <p className="fig-value mono">{formatUsdc(released)}</p>
          <p className="fig-note">
            {formatPaid(paid)} {allRupiah(paid) ? t("paid in rupiah", "dibayar dalam rupiah") : t("paid in local currency", "dibayar dalam mata uang lokal")}
          </p>
        </Link>
        <Link className="figure" href="/board/donations">
          <p className="fig-label">{t("Raised", "Terkumpul")}</p>
          <p className="fig-value mono">{formatUsdc(ps.reduce((n, p) => n + p.raisedUsdc, 0))}</p>
          <p className="fig-note">
            {ps.reduce((n, p) => n + p.donations, 0)} {t("donations", "donasi")} · {ps.length} {t("programs", "program")}
          </p>
        </Link>
        <Link className="figure" href="/board/objections">
          <p className="fig-label">{t("Open objections", "Keberatan terbuka")}</p>
          <p className="fig-value mono">{openObj}</p>
          <p className="fig-note">{t("Anonymous, ZK-verified", "Anonim, diverifikasi ZK")}</p>
        </Link>
      </section>
      {ps.map((p) => (
        <section className="panel" key={p.id}>
          <header className="panel-head">
            <div>
              <h2>
                <Link href={`/board/programs/${p.id}`}>{p.name}</Link>
              </h2>
              <p className="panel-sub">
                {faith(p.worshipType).label} · {p.city} · {formatUsdc(p.raisedUsdc)} {t("of", "dari")} {formatUsdc(p.totalUsdc)}
              </p>
            </div>
            <Link className="btn btn-quiet btn-sm" href={`/programs/${p.id}`}>
              {t("Public page", "Halaman publik")}
            </Link>
          </header>
          <Track p={p} t={t} />
          <StageRows p={p} t={t} />
        </section>
      ))}
      {feed.length > 0 && (
        <section className="panel">
          <header className="panel-head">
            <h2>{t("Recent activity", "Aktivitas terbaru")}</h2>
            <Link className="link-quiet" href="/board/activity">
              {t("All activity", "Semua aktivitas")} →
            </Link>
          </header>
          <Feed events={feed.slice(0, 6)} t={t} locale={locale} />
        </section>
      )}
    </>
  );
}

// ---------- Programs ----------

export function BoardPrograms() {
  const { data } = useBoard();
  const { t } = useLang();
  return (
    <>
      <div className="page-head row">
        <div>
          <p className="eyebrow">{t("Programs", "Program")}</p>
          <h1>{t("Your programs", "Program Anda")}</h1>
          <p className="lead">
          {t("Released stage by stage after 2 of 3 stewards sign.", "Dicairkan per tahap setelah 2 dari 3 pengurus tanda tangan.")}
          <InfoTip label={t("More about this", "Penjelasan")}>{t(
              "Each program's money waits in its own escrow and is released one stage at a time, after 2 of 3 stewards sign.",
              "Dana tiap program menunggu di escrow-nya sendiri dan dicairkan per tahap, setelah 2 dari 3 pengurus menandatangani.",
            )}</InfoTip>
        </p>
        </div>
        <Link className="btn btn-primary" href="/programs/new">
          <Icon name="plus" />
          {t("New program", "Program baru")}
        </Link>
      </div>
      {data.programs.length ? (
        data.programs.map((p) => (
          <section className="panel" key={p.id}>
            <header className="panel-head">
              <div>
                <h2>
                  <Link href={`/board/programs/${p.id}`}>{p.name}</Link>
                </h2>
                <p className="panel-sub">
                  {faith(p.worshipType).label} · {p.city} · {p.description}
                </p>
              </div>
              {p.raisedUsdc >= p.totalUsdc ? (
                <span className="pill pill-released">{t("Fully funded", "Dana penuh")}</span>
              ) : (
                <span className="pill pill-pending">{t("Raising", "Menggalang")}</span>
              )}
            </header>
            <div className="program-progress">
              <span className="bar bar-lg">
                <span style={{ width: `${p.totalUsdc ? Math.min(100, (p.raisedUsdc / p.totalUsdc) * 100) : 0}%` }} />
              </span>
              <p>
                <span className="mono">{formatUsdc(p.raisedUsdc)}</span>{" "}
                <span className="subtle">
                  {t("of", "dari")} {formatUsdc(p.totalUsdc)} ({formatFiat(p.targetFiat, p.currency)}) · {p.donations} {t("donations", "donasi")}
                </span>
              </p>
            </div>
            <StageRows p={p} t={t} />
            <div className="panel-foot">
              <a className="subtle" href={expert.contract(p.escrowContractId)} target="_blank" rel="noreferrer">
                {t("Escrow", "Escrow")} <span className="mono">{shortId(p.escrowContractId)}</span>
              </a>
              <Link className="btn btn-quiet btn-sm" href={`/board/programs/${p.id}`}>
                {t("Manage stages", "Kelola tahap")}
              </Link>
            </div>
          </section>
        ))
      ) : (
        <Empty
          title={t("No programs yet", "Belum ada program")}
          body={t("Programs you are a steward of show up here.", "Program yang Anda urus akan muncul di sini.")}
          cta={
            <Link className="btn btn-primary btn-sm" href="/programs/new">
              {t("Start a program", "Buat program")}
            </Link>
          }
        />
      )}
    </>
  );
}

export function BoardProgram({ id }: { id: string }) {
  const { views, data } = useBoard();
  const { t } = useLang();
  const view = views.find((v) => v.program.id === id);
  const p = data.programs.find((x) => x.id === id);
  if (!view || !p) {
    return (
      <Empty
        title={t("Not one of your programs", "Bukan program Anda")}
        body={t("Only a program's 3 stewards manage it here. Anyone can see it on its public page.", "Hanya 3 pengurus sebuah program yang mengelolanya di sini. Semua orang bisa melihatnya di halaman publik.")}
        cta={
          <Link className="btn btn-quiet btn-sm" href={`/programs/${id}`}>
            {t("Public page", "Halaman publik")}
          </Link>
        }
      />
    );
  }
  const pr = view.program;
  return (
    <>
      <p className="crumbs">
        <Link href="/board/programs">{t("Programs", "Program")}</Link> / {pr.name}
      </p>
      <div className="page-head row">
        <div>
          <p className="eyebrow">
            {faith(pr.worshipType).label} · {pr.city}
          </p>
          <h1>{pr.name}</h1>
          <p className="lead">{pr.description}</p>
        </div>
        <Link className="btn btn-quiet" href={`/programs/${pr.id}`}>
          <Icon name="eye" />
          {t("Public page", "Halaman publik")}
        </Link>
      </div>
      <section className="figures figures-3">
        <div className="figure">
          <p className="fig-label">{t("In escrow", "Di escrow")}</p>
          <p className="fig-value mono">{view.escrow ? formatUsdc(view.escrow.balanceUsdc) : t("Unavailable", "Tidak terbaca")}</p>
        </div>
        <div className="figure">
          <p className="fig-label">{t("Raised", "Terkumpul")}</p>
          <p className="fig-value mono">{formatUsdc(p.raisedUsdc)}</p>
          <p className="fig-note">
            {t("of", "dari")} {formatUsdc(p.totalUsdc)} · {p.donations} {t("donations", "donasi")}
          </p>
        </div>
        <div className="figure">
          <p className="fig-label">{t("Approval rule", "Aturan persetujuan")}</p>
          <p className="fig-value mono">
            {pr.approvalsTarget} / {pr.stewards.length}
          </p>
          <p className="fig-note">
            <a href={expert.account(pr.approverAccount)} target="_blank" rel="noreferrer">
              {t("Approver account", "Akun penyetuju")} <span className="mono">{shortId(pr.approverAccount)}</span>
            </a>
          </p>
        </div>
      </section>
      <section className="panel program-embed">
        <header className="panel-head">
          <h2>
            {t("Stages", "Tahap")}
            <InfoTip label={t("How stages work", "Cara kerja tahap")}>
              {t(
                "Request a stage with its invoice, then 2 of 3 stewards sign in Freighter. Donors can object anonymously while the request is open.",
                "Ajukan tahap dengan notanya, lalu 2 dari 3 pengurus menandatangani di Freighter. Donatur bisa mengajukan keberatan anonim selama pengajuan terbuka.",
              )}
            </InfoTip>
          </h2>
        </header>

        <ol className="flex flex-col gap-3">
          {pr.stages.map((s, i) => (
            <StageCard
              key={i}
              programId={pr.id}
              index={i}
              stage={s}
              currency={pr.currency}
              view={view.stages[i]}
              stewards={pr.stewards}
              approvalsTarget={pr.approvalsTarget}
              payoutAccount={pr.payoutAccount}
              canRequest={i === 0 || view.stages[i - 1].state?.status === "released"}
            />
          ))}
        </ol>
      </section>
    </>
  );
}

// ---------- Approvals ----------

export function BoardApprovals() {
  const board = useBoard();
  const { t, locale } = useLang();
  const { views, data, me } = board;
  const open = data.programs.flatMap((p) => p.stages.flatMap((s, i) => (signable(s.status) || s.status === "held" ? [{ p, s, i }] : [])));
  return (
    <>
      <div className="page-head">
        <p className="eyebrow">{t("Approvals", "Persetujuan")}</p>
        <h1>{t("Stages waiting for signatures", "Tahap yang menunggu tanda tangan")}</h1>
        <p className="lead">
          {t("Requested stages waiting for 2 of 3 signatures.", "Tahap yang diajukan, menunggu 2 dari 3 tanda tangan.")}
          <InfoTip label={t("More about this", "Penjelasan")}>{t(
            "Signing is a Stellar transaction from the 2-of-3 approver account. Stellar itself rejects it with fewer than 2 signatures.",
            "Tanda tangan adalah transaksi Stellar dari akun penyetuju 2-dari-3. Stellar sendiri menolaknya jika kurang dari 2 tanda tangan.",
          )}</InfoTip>
        </p>
      </div>
      {open.length ? (
        <ul className="alist">
          {open.map(({ p, s, i }) => {
            const v = views.find((x) => x.program.id === p.id)!;
            const st = v.stages[i].state!;
            return (
              <li className="aitem" key={`${p.id}-${i}`} id={`approve-${p.id}-${i + 1}`}>
                <div className="aitem-main">
                  <p className="aitem-kind">
                    {t("Stage release", "Pencairan tahap")} · {fmtDate(st.requestedAt, locale)}
                  </p>
                  <h3>
                    <Link href={`/board/programs/${p.id}#stage-${i + 1}`}>{p.name}</Link> · {t("Stage", "Tahap")} {i + 1} · {s.title}
                  </h3>
                  <p className="aitem-amt mono">
                    {formatFiat(s.amountFiat, p.currency)} <span className="subtle">· {formatUsdc(s.amountUsdc)}</span>
                  </p>
                  <dl className="kv kv-inline">
                    <div>
                      <dt>{t("Requested by", "Diajukan oleh")}</dt>
                      <dd className="mono">
                        {shortId(st.requestedBy)}
                        {st.requestedBy === me && ` (${t("you", "Anda")})`}
                      </dd>
                    </div>
                    <div>
                      <dt>{t("Invoice", "Nota")}</dt>
                      <dd>
                        <DocLink items={[{ url: st.invoice.url, name: `${p.name} · ${t("Stage", "Tahap")} ${i + 1}: ${st.invoice.name}` }]}>{st.invoice.name}</DocLink>
                      </dd>
                    </div>
                    <div>
                      <dt>{t("Objections", "Keberatan")}</dt>
                      <dd>
                        {s.objections} / {holdThreshold(s.donors)}
                      </dd>
                    </div>
                  </dl>
                  {st.note && <p className="hold-line">“{st.note}”</p>}
                  {s.status === "held" && (
                    <div className="banner banner-bad">
                      <Icon name="info" />
                      <p>
                        {t(
                          "Held: a third or more of donors objected, so this stage cannot be approved.",
                          "Ditahan: sepertiga atau lebih donatur keberatan, jadi tahap ini tidak bisa disetujui.",
                        )}
                      </p>
                    </div>
                  )}
                  <div className="program-embed">
                    <ApprovePanel
                      programId={p.id}
                      index={i}
                      stage={v.program.stages[i]}
                      currency={v.program.currency}
                      steward={me}
                      approvalsTarget={p.approvalsTarget}
                      payoutAccount={p.payoutAccount}
                      invoiceUrl={st.invoice.url}
                      pending={st.approval}
                      held={s.status === "held"}
                    />
                  </div>
                </div>
                <Signers p={p} s={s} me={me} t={t} />
              </li>
            );
          })}
        </ul>
      ) : (
        <Empty
          title={t("Nothing to sign", "Tidak ada yang perlu ditandatangani")}
          body={t("Requested stages show up here for every steward of the program.", "Tahap yang diajukan muncul di sini untuk setiap pengurus program.")}
        />
      )}
    </>
  );
}

// ---------- Donations ----------

export function BoardDonations() {
  const { data } = useBoard();
  const { t, locale } = useLang();
  const [only, setOnly] = useState("");
  const all = data.programs.flatMap((p) => p.donationList.map((d) => ({ ...d, p })));
  const list = all.filter((x) => !only || x.p.id === only).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const total = list.reduce((n, x) => n + x.amountUsdc, 0);
  return (
    <>
      <div className="page-head">
        <p className="eyebrow">{t("Donations", "Donasi")}</p>
        <h1>{t("Every donation, on chain", "Semua donasi, tercatat di chain")}</h1>
        <p className="lead">
          {t("Amounts and transactions only, never who gave.", "Hanya jumlah dan transaksi, tanpa identitas pemberi.")}
          <InfoTip label={t("More about this", "Penjelasan")}>{t(
            "Donor names, wallets and receipt codes are never shown to stewards. A donor checks their own gift with the code on their receipt.",
            "Nama, dompet dan kode kuitansi donatur tidak pernah ditampilkan ke pengurus. Donatur mengecek donasinya sendiri dengan kode di kuitansinya.",
          )}</InfoTip>
        </p>
      </div>
      <section className="figures figures-3">
        <div className="figure">
          <p className="fig-label">{t("Donations", "Donasi")}</p>
          <p className="fig-value mono">{list.length}</p>
        </div>
        <div className="figure">
          <p className="fig-label">{t("Total", "Total")}</p>
          <p className="fig-value mono">{formatUsdc(total)}</p>
        </div>
        <div className="figure">
          <p className="fig-label">{t("Average", "Rata-rata")}</p>
          <p className="fig-value mono">{formatUsdc(list.length ? total / list.length : 0)}</p>
        </div>
      </section>
      <section className="panel">
        <div className="filters">
          <label className="sr" htmlFor="f-prog">
            {t("Program", "Program")}
          </label>
          <select id="f-prog" className="field select" value={only} onChange={(e) => setOnly(e.target.value)}>
            <option value="">{t("All programs", "Semua program")}</option>
            {data.programs.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          <p className="filter-n">
            {list.length} {t("shown", "ditampilkan")}
          </p>
        </div>
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>{t("Program", "Program")}</th>
                <th className="num">{t("Amount", "Jumlah")}</th>
                <th className="hide-sm">Stellar</th>
                <th className="num">{t("Date", "Tanggal")}</th>
              </tr>
            </thead>
            <tbody>
              {list.length ? (
                list.map((x) => (
                  <tr key={x.txHash}>
                    <td>{x.p.name}</td>
                    <td className="num mono">{formatUsdc(x.amountUsdc)}</td>
                    <td className="hide-sm">
                      <a className="mono" href={expert.tx(x.txHash)} target="_blank" rel="noreferrer">
                        {shortId(x.txHash)}
                      </a>
                    </td>
                    <td className="num subtle">{fmtDate(x.createdAt, locale)}</td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={4} className="empty-cell">
                    {t("No donations yet.", "Belum ada donasi.")}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}

// ---------- Payouts ----------

export function BoardPayouts() {
  const { data } = useBoard();
  const { t, locale } = useLang();
  // Rupiah wording while every program is Indonesian; "local currency" once another currency is in the mix.
  const rp = data.programs.every((p) => p.currency === "IDR");
  const next = data.programs.flatMap((p) => p.stages.flatMap((s, i) => (s.status !== "released" ? [{ p, s, i }] : [])));
  return (
    <>
      <div className="page-head">
        <p className="eyebrow">{t("Payouts", "Pencairan")}</p>
        <h1>{rp ? t("Released stages, paid in rupiah", "Tahap yang cair, dibayar dalam rupiah") : t("Released stages, paid in local currency", "Tahap yang cair, dibayar dalam mata uang lokal")}</h1>
        <p className="lead">
          {rp ? t("Released USDC, paid out in rupiah.", "USDC yang cair, dibayarkan dalam rupiah.") : t("Released USDC, paid out in local currency.", "USDC yang cair, dibayarkan dalam mata uang lokal.")}
          <InfoTip label={t("More about this", "Penjelasan")}>{rp ? t(
            "The escrow releases USDC to the payout account, which converts it to rupiah. While the provider's sandbox is down the rupiah leg is simulated (MOCK); the USDC transfers are real.",
            "Escrow mencairkan USDC ke rekening pembayaran, yang mengubahnya ke rupiah. Selama sandbox penyedia mati, bagian rupiah disimulasikan (MOCK); transfer USDC-nya nyata.",
          ) : t(
            "The escrow releases USDC to the payout account, which converts it to the program's local currency. While the provider's sandbox is down, and in countries it does not serve, that leg is simulated (MOCK); the USDC transfers are real.",
            "Escrow mencairkan USDC ke rekening pembayaran, yang mengubahnya ke mata uang lokal program. Selama sandbox penyedia mati, dan di negara yang belum dilayaninya, bagian itu disimulasikan (MOCK); transfer USDC-nya nyata.",
          )}</InfoTip>
        </p>
      </div>
      <section className="panel">
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>{t("Date", "Tanggal")}</th>
                <th>{t("For", "Untuk")}</th>
                <th className="num">{t("Amount", "Jumlah")}</th>
                <th>{t("Proof", "Bukti")}</th>
              </tr>
            </thead>
            <tbody>
              {data.payouts.length ? (
                data.payouts.map((x) => (
                  <tr key={`${x.programId}-${x.stageTitle}`}>
                    <td className="mono">{fmtDate(x.date, locale)}</td>
                    <td>
                      {x.programName}
                      <span className="usdc">
                        {x.stageTitle} · {x.status}
                        {x.usdcUsd !== null && ` · USDC/USD ${x.usdcUsd.toFixed(4)}`}
                      </span>
                    </td>
                    <td className="num mono">
                      {formatFiat(x.fiatAmount, x.fiatCurrency)}
                      <span className="usdc">{formatUsdc(x.settlementUsdc)}</span>
                    </td>
                    <td>
                      {x.mock && <span className="pill pill-locked">MOCK</span>}{" "}
                      {x.releaseTxHash && (
                        <a href={expert.tx(x.releaseTxHash)} target="_blank" rel="noreferrer">
                          {t("release", "pencairan")}
                        </a>
                      )}
                      {x.depositTxHash && (
                        <>
                          {" · "}
                          <a href={expert.tx(x.depositTxHash)} target="_blank" rel="noreferrer">
                            {t("payout", "pembayaran")}
                          </a>
                        </>
                      )}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={4} className="empty-cell">
                    {t("No stage has been released yet.", "Belum ada tahap yang cair.")}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
      {next.length > 0 && (
        <section className="panel">
          <header className="panel-head">
            <h2>{t("Still to come", "Berikutnya")}</h2>
          </header>
          <ul className="next-list">
            {next.map(({ p, s, i }) => (
              <li key={`${p.id}-${i}`}>
                <Link href={`/board/programs/${p.id}#stage-${i + 1}`}>
                  <span>
                    <b>{p.name}</b> · {t("stage", "tahap")} {i + 1}: {s.title}
                  </span>
                  <span className="mono">{formatFiat(s.amountFiat, p.currency)}</span>
                  <Pill s={s} t={t} />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

// ---------- Objections ----------

export function BoardObjections() {
  const { data, objections } = useBoard();
  const { t, locale } = useLang();
  const stages = data.programs.flatMap((p) => p.stages.flatMap((s, i) => (s.status !== "waiting" ? [{ p, s, i }] : [])));
  return (
    <>
      <div className="page-head">
        <p className="eyebrow">{t("Objections", "Keberatan")}</p>
        <h1>{t("Anonymous objections from donors", "Keberatan anonim dari donatur")}</h1>
        <p className="lead">
          {t("Proven with zero-knowledge, one per donor per stage.", "Dibuktikan dengan zero-knowledge, satu per donatur per tahap.")}
          <InfoTip label={t("More about this", "Penjelasan")}>{t(
            "A donor proves with a zero-knowledge proof that they gave to this program, without saying which donation is theirs. One objection per donor per stage. At a third of donors, the stage is held.",
            "Donatur membuktikan dengan zero-knowledge proof bahwa ia menyumbang ke program ini, tanpa menyebut donasi yang mana. Satu keberatan per donatur per tahap. Pada sepertiga donatur, tahap ditahan.",
          )}</InfoTip>
        </p>
      </div>
      {stages.length ? (
        stages.map(({ p, s, i }) => {
          const need = holdThreshold(s.donors);
          const list = objections.filter((o) => o.programId === p.id && o.stage === i);
          return (
            <section className="panel" key={`${p.id}-${i}`}>
              <header className="panel-head">
                <div>
                  <h2>
                    {p.name} · {t("Stage", "Tahap")} {i + 1}
                  </h2>
                  <p className="panel-sub">{s.title}</p>
                </div>
                <Pill s={s} t={t} />
              </header>
              <div className="obj-meter">
                <span className="bar">
                  <span className="obj-fill" style={{ width: `${Math.min(100, (s.objections / need) * 100)}%` }} />
                </span>
                <p className="obj-count">
                  <span className="mono">
                    {s.objections} / {need}
                  </span>{" "}
                  <span className="subtle">
                    {t(`to hold · ${s.donors} registered donors`, `untuk menahan · ${s.donors} donatur terdaftar`)}
                  </span>
                </p>
              </div>
              {list.length > 0 && (
                <ol className="feed">
                  {list.map((o) => (
                    <li className="ev" key={o.txHash}>
                      <span className="ev-dot ev-warn" />
                      <p className="ev-what">
                        {t("Anonymous objection, verified on chain", "Keberatan anonim, terverifikasi di chain")} ({o.countAfter})
                      </p>
                      <p className="ev-when">
                        {fmtDate(o.at, locale, true)} ·{" "}
                        <a href={expert.tx(o.txHash)} target="_blank" rel="noreferrer">
                          {t("proof on Stellar", "bukti di Stellar")}
                        </a>
                      </p>
                    </li>
                  ))}
                </ol>
              )}
            </section>
          );
        })
      ) : (
        <Empty title={t("No stage requested yet", "Belum ada tahap yang diajukan")} body={t("Objections open when a stage is requested.", "Masa keberatan dibuka saat tahap diajukan.")} />
      )}
    </>
  );
}

// ---------- Activity ----------

function Feed({ events, t, locale }: { events: FeedEvent[]; t: T; locale: string }) {
  return (
    <ol className="feed">
      {events.map((e, k) => {
        const ref = e.stage !== null ? `${e.programName} · ${t("stage", "tahap")} ${e.stage + 1}` : e.programName;
        let what: React.ReactNode = "";
        let kind = "";
        let tx: string | null = null;
        switch (e.type) {
          case "program":
            what = t(`Program created: ${e.programName}`, `Program dibuat: ${e.programName}`);
            break;
          case "donation":
            kind = "in";
            what = t(`Donation of ${formatUsdc(e.amountUsdc)} to ${ref}`, `Donasi ${formatUsdc(e.amountUsdc)} ke ${ref}`);
            tx = e.txHash;
            break;
          case "requested":
            what = (
              <>
                <span className="mono">{shortId(e.by)}</span> {t("requested release of", "mengajukan pencairan")} {ref} ({formatFiat(e.amountFiat, e.currency)})
              </>
            );
            break;
          case "approved":
            what = t(`${ref} approved by ${e.signers} stewards`, `${ref} disetujui ${e.signers} pengurus`);
            tx = e.txHash;
            break;
          case "released":
            kind = "out";
            what = t(`${formatUsdc(e.amountUsdc)} released from escrow for ${ref}`, `${formatUsdc(e.amountUsdc)} dicairkan dari escrow untuk ${ref}`);
            tx = e.txHash;
            break;
          case "report":
            what = t(`Report posted for ${ref}`, `Laporan dikirim untuk ${ref}`);
            break;
          case "payout":
            kind = "out";
            what = t(
              `${formatFiat(e.fiatAmount, e.fiatCurrency)} paid out in ${currencyWord(e.fiatCurrency)} for ${ref}`,
              `${formatFiat(e.fiatAmount, e.fiatCurrency)} dibayarkan dalam ${currencyWord(e.fiatCurrency)} untuk ${ref}`,
            ) + (e.mock ? " (MOCK)" : "");
            tx = e.txHash;
            break;
        }
        return (
          <li className="ev" key={k}>
            <span className={`ev-dot${kind ? ` ev-${kind}` : ""}`} />
            <p className="ev-what">{what}</p>
            <p className="ev-when">
              {fmtDate(e.at, locale, true)}
              {tx && (
                <>
                  {" · "}
                  <a className="mono" href={expert.tx(tx)} target="_blank" rel="noreferrer">
                    tx {tx.slice(0, 8)}
                  </a>
                </>
              )}
            </p>
          </li>
        );
      })}
    </ol>
  );
}

export function BoardActivity() {
  const { feed } = useBoard();
  const { t, locale } = useLang();
  return (
    <>
      <div className="page-head">
        <p className="eyebrow">{t("Activity log", "Riwayat")}</p>
        <h1>{t("Everything that happened, newest first", "Semua yang terjadi, terbaru dulu")}</h1>
      </div>
      <section className="panel">{feed.length ? <Feed events={feed} t={t} locale={locale} /> : <Empty title={t("Nothing yet", "Belum ada apa-apa")} />}</section>
    </>
  );
}

// ---------- Stewards ----------

export function BoardStewards() {
  const { data, me } = useBoard();
  const { t } = useLang();
  // One account serves one house, so every program here shares the same board.
  const board = data.programs[0] ?? null;
  return (
    <>
      <div className="page-head">
        <p className="eyebrow">{t("Stewards", "Pengurus")}</p>
        <h1>{t("Who can release the money", "Siapa yang bisa mencairkan dana")}</h1>
        <p className="lead">
          {t("Only 2 of 3 stewards together can release money.", "Hanya 2 dari 3 pengurus bersama yang bisa mencairkan dana.")}
          <InfoTip label={t("More about this", "Penjelasan")}>{t(
            "Each program's approver is a Stellar account whose only signers are its 3 stewards, each with weight 1 and every threshold at 2. No single steward can approve alone. The app stores addresses only, never names.",
            "Penyetuju tiap program adalah akun Stellar yang penandatangannya hanya 3 pengurus, masing-masing berbobot 1 dan semua ambang 2. Tidak ada pengurus yang bisa menyetujui sendirian. Aplikasi hanya menyimpan alamat, tidak pernah nama.",
          )}</InfoTip>
        </p>
      </div>
      {board && (
        <section className="panel">
          <header className="panel-head">
            <div>
              <h2>{t("Your board", "Dewan pengurus Anda")}</h2>
              <p className="panel-sub">
                {faith(board.worshipType).label} · {board.city} · {t("Collective trust, 2 of 3", "Amanah kolektif, 2 dari 3")}
              </p>
            </div>
          </header>
          <ul className="lrows">
            {board.stewards.map((a, i) => (
              <li className="lrow" key={a}>
                <span className="avatar avatar-sm" aria-hidden="true">
                  P{i + 1}
                </span>
                <span>
                  {t(`Steward ${i + 1}`, `Pengurus ${i + 1}`)}
                  {a === me && <em className="subtle"> · {t("you", "Anda")}</em>}
                </span>
                <a className="mono" href={expert.account(a)} target="_blank" rel="noreferrer">
                  {shortId(a)}
                </a>
              </li>
            ))}
          </ul>
          <p className="hint">
            {t(
              "One steward account serves one house of worship. A steward who also serves elsewhere needs a separate account there.",
              "Satu akun pengurus hanya untuk satu rumah ibadah. Pengurus yang juga mengurus tempat lain perlu akun terpisah di sana.",
            )}
          </p>
        </section>
      )}
      {data.programs.length > 0 && (
        <section className="panel">
          <header className="panel-head">
            <div>
              <h2>{t("Approver accounts", "Akun penyetuju")}</h2>
              <p className="panel-sub">{t("One 2-of-3 multisig account per program, signed only by the board above.", "Satu akun multisig 2-dari-3 per program, hanya ditandatangani dewan di atas.")}</p>
            </div>
          </header>
          <ul className="lrows">
            {data.programs.map((p) => (
              <li className="lrow" key={p.id}>
                <span className="avatar avatar-sm" aria-hidden="true">
                  2/3
                </span>
                <Link href={`/board/programs/${p.id}`}>{p.name}</Link>
                <a className="mono" href={expert.account(p.approverAccount)} target="_blank" rel="noreferrer">
                  {shortId(p.approverAccount)}
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
