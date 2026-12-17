"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type PointerEvent } from "react";
import { BridgeGlobe } from "@/app/give/_components/bridge-globe";
import { NewsDetail } from "@/app/give/_components/news-detail";
import { NewsItem, isNews } from "@/app/give/_components/news-item";
import { formatFiat } from "@/lib/asean";
import { buildDashboard } from "@/lib/dashboard";
import { buildFeed } from "@/lib/feed";
import { fmtDate, useLang, type T } from "@/lib/i18n";
import { DONOR_COUNTRIES, placeOf } from "@/lib/places";
import { formatUsdc } from "@/lib/program";
import { stagePhase } from "@/lib/stage-phase";
import type { HouseView } from "@/lib/server/houses";
import { ProgramSection } from "./program-section";

// The "Finance" tab of a house page: USDC in and released over time, the latest requests, releases and reports
// (opening into the full list with details, like News), and where the money came from by donor country.

// Validated pair (dataviz validate_palette.js, light surface): every check passes, CVD ΔE ≥ 17.
const IN = "#008ea3";
const OUT = "#c47a10";

/** A donation into an escrow ("in") or a stage released out of one ("out"). */
/** `fiat`: the same amount in the program's currency, at the rate its target was set at. */
type Flow = { at: number; kind: "in" | "out"; usdc: number; fiat: number; label: string };
/** The balance held in escrow right after a moment (and the flow that made it, if any). */
type Point = { at: number; balance: number; flow: Flow | null };

export const PERIODS = ["today", "week", "month", "year", "5y", "all"] as const;
export type Period = (typeof PERIODS)[number];
const PERIOD_LABEL: Record<Period, [string, string]> = {
  today: ["Today", "Hari ini"],
  week: ["This week", "Minggu ini"],
  month: ["This month", "Bulan ini"],
  year: ["This year", "Tahun ini"],
  "5y": ["Last 5 years", "5 tahun terakhir"],
  all: ["All time", "Semua waktu"],
};

/** Start of the period in the viewer's local time (weeks start on Monday). */
export function periodStart(period: Period, now = new Date()): number {
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  if (period === "today") return d.getTime();
  if (period === "week") return d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  if (period === "month") return d.setDate(1);
  if (period === "year") return new Date(d.getFullYear(), 0, 1).getTime();
  if (period === "5y") return new Date(now.getFullYear() - 5, now.getMonth(), now.getDate()).getTime();
  return -Infinity;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/** Every donation and released stage of the house, oldest first. */
function flowsOf(house: HouseView): Flow[] {
  const flows: Flow[] = [];
  for (const v of house.views) {
    const per = v.program.fiatPerUsdc;
    for (const d of v.donations) flows.push({ at: Date.parse(d.createdAt), kind: "in", usdc: d.amountUsdc, fiat: d.amountUsdc * per, label: v.program.name });
    v.stages.forEach((st, i) => {
      if (st.status === "released" && st.state?.releasedAt) {
        flows.push({ at: Date.parse(st.state.releasedAt), kind: "out", usdc: v.program.stages[i].amountUsdc, fiat: v.program.stages[i].amountFiat, label: `${v.program.name}: ${v.program.stages[i].title}` });
      }
    });
  }
  return flows.sort((a, b) => a.at - b.at);
}

/** The escrow balance over the period: what it held when the period began, a point at every flow, then now. */
function balancePoints(house: HouseView, flows: Flow[], from: number): Point[] {
  const first = Math.min(...house.views.map((v) => Date.parse(v.program.createdAt)), flows[0]?.at ?? Date.now());
  const start = Math.max(from, first);
  const step = (f: Flow) => (f.kind === "in" ? f.usdc : -f.usdc);
  let balance = flows.filter((f) => f.at < start).reduce((n, f) => n + step(f), 0);
  const points: Point[] = [{ at: start, balance: round2(balance), flow: null }];
  for (const f of flows.filter((x) => x.at >= start)) {
    balance += step(f);
    points.push({ at: f.at, balance: round2(balance), flow: f });
  }
  points.push({ at: Math.max(Date.now(), points[points.length - 1].at), balance: round2(balance), flow: null });
  return points;
}

/** 0, then round steps up to just above the top value. */
function ticks(max: number): number[] {
  if (max <= 0) return [0, 1];
  const raw = max / 3;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((x) => x >= raw) ?? raw;
  const out = [];
  for (let v = 0; v < max + step; v += step) out.push(Math.round(v * 100) / 100);
  return out;
}

function useWidth<E extends HTMLElement>() {
  const ref = useRef<E>(null);
  const [w, setW] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(Math.round(e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

/**
 * Smooth path through the points (monotone cubic, Fritsch-Carlson): it passes through every point exactly and never
 * swings above or below its neighbours, so the curve shows no peak or dip that did not happen.
 */
function smoothPath(pts: [number, number][]): string {
  const n = pts.length;
  if (n < 2) return n ? `M${pts[0][0]},${pts[0][1]}` : "";
  const dx = pts.slice(1).map((p, i) => p[0] - pts[i][0]);
  const slope = pts.slice(1).map((p, i) => (dx[i] ? (p[1] - pts[i][1]) / dx[i] : 0));
  const m = pts.map((_, i) => (i === 0 ? slope[0] : i === n - 1 ? slope[n - 2] : slope[i - 1] * slope[i] <= 0 ? 0 : (slope[i - 1] + slope[i]) / 2));
  for (let i = 0; i < n - 1; i++) {
    if (!slope[i]) {
      m[i] = 0;
      m[i + 1] = 0;
      continue;
    }
    const a = m[i] / slope[i];
    const b = m[i + 1] / slope[i];
    const h = Math.hypot(a, b);
    if (h > 3) {
      m[i] = (3 / h) * a * slope[i];
      m[i + 1] = (3 / h) * b * slope[i];
    }
  }
  const f = (v: number) => v.toFixed(1);
  let d = `M${f(pts[0][0])},${f(pts[0][1])}`;
  for (let i = 0; i < n - 1; i++) {
    const t = dx[i] / 3;
    d += `C${f(pts[i][0] + t)},${f(pts[i][1] + m[i] * t)} ${f(pts[i + 1][0] - t)},${f(pts[i + 1][1] - m[i + 1] * t)} ${f(pts[i + 1][0])},${f(pts[i + 1][1])}`;
  }
  return d;
}

/** Line of the escrow balance: up with every donation, down with every release. Hover or tap for details. */
function BalanceChart({ points, t, locale }: { points: Point[]; t: T; locale: string }) {
  const [wrap, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const H = 260;
  const pad = { l: 44, r: 16, t: 16, b: 30 };
  const w = Math.max(width, 280);
  const x0 = points[0].at;
  const x1 = points[points.length - 1].at;
  const yTicks = ticks(Math.max(...points.map((p) => p.balance)));
  const yMax = yTicks[yTicks.length - 1] || 1;
  const x = (at: number) => pad.l + ((at - x0) / Math.max(1, x1 - x0)) * (w - pad.l - pad.r);
  const y = (v: number) => H - pad.b - (v / yMax) * (H - pad.t - pad.b);
  // A smooth wave: the balance stays level until a donation or release, then eases up or down to its new value.
  // A held point just before each change keeps the curve from drifting early; points on one pixel are merged.
  const xy: [number, number][] = [];
  for (const p of points) {
    const px = x(p.at);
    const py = y(p.balance);
    const prev = xy[xy.length - 1];
    if (prev && px - prev[0] < 0.5) {
      prev[1] = py;
      continue;
    }
    if (prev && py !== prev[1]) {
      const ease = Math.min((px - prev[0]) / 2, 36);
      if (px - ease - prev[0] >= 0.5) xy.push([px - ease, prev[1]]);
    }
    xy.push([px, py]);
  }
  const line = smoothPath(xy);
  const area = `${line}L${x(x1).toFixed(1)},${y(0)}L${x(x0).toFixed(1)},${y(0)}Z`;
  const xLabels = [x0, (x0 + x1) / 2, x1];
  const last = points[points.length - 1];

  const onMove = (e: PointerEvent<SVGRectElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - box.left + pad.l;
    let best = 0;
    for (let i = 1; i < points.length; i++) if (Math.abs(x(points[i].at) - px) < Math.abs(x(points[best].at) - px)) best = i;
    setHover(best);
  };
  const h = hover === null ? null : points[hover];

  return (
    <div className="flow-chart" ref={wrap}>
      <ul className="chart-legend">
        <li>
          <span className="swatch swatch-line" style={{ background: IN }} />
          {t("Balance in escrow", "Saldo di escrow")}
        </li>
        <li>
          <span className="swatch swatch-dot" style={{ background: IN }} />
          {t("Donation in", "Donasi masuk")}
        </li>
        <li>
          <span className="swatch swatch-dot" style={{ background: OUT }} />
          {t("Release", "Pencairan")}
        </li>
      </ul>
      {width > 0 && (
        <svg
          viewBox={`0 0 ${w} ${H}`}
          style={{ width: w, height: H }}
          role="img"
          aria-label={t(`Balance in escrow over time, now ${formatUsdc(last.balance)}.`, `Saldo di escrow dari waktu ke waktu, sekarang ${formatUsdc(last.balance)}.`)}
        >
          {yTicks.map((v) => (
            <g key={v}>
              <line x1={pad.l} x2={w - pad.r} y1={y(v)} y2={y(v)} className="grid" />
              <text x={pad.l - 8} y={y(v) + 4} className="tick" textAnchor="end">
                {v}
              </text>
            </g>
          ))}
          {xLabels.map((at, i) => (
            <text key={i} x={x(at)} y={H - 8} className="tick" textAnchor={i === 0 ? "start" : i === 2 ? "end" : "middle"}>
              {fmtDate(new Date(at).toISOString(), locale)}
            </text>
          ))}
          <defs>
            <linearGradient id="hf-fill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={IN} stopOpacity={0.28} />
              <stop offset="100%" stopColor={IN} stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <path d={area} fill="url(#hf-fill)" stroke="none" />
          <path d={line} fill="none" stroke={IN} strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round" />
          {points.map((p, i) =>
            p.flow ? <circle key={i} cx={x(p.at)} cy={y(p.balance)} r={hover === i ? 6 : 4} fill={p.flow.kind === "in" ? IN : OUT} className="dot" /> : null,
          )}
          {h && <line x1={x(h.at)} x2={x(h.at)} y1={pad.t} y2={H - pad.b} className="crosshair" />}
          <rect
            x={pad.l}
            y={0}
            width={w - pad.l - pad.r}
            height={H - pad.b}
            fill="transparent"
            onPointerMove={onMove}
            onPointerDown={onMove}
            onPointerLeave={() => setHover(null)}
          />
        </svg>
      )}
      {h && (
        <div className="chart-tip" style={{ left: Math.min(Math.max(x(h.at), 100), w - 100) }}>
          <p className="tip-date">{fmtDate(new Date(h.at).toISOString(), locale, true)}</p>
          {h.flow && (
            <p>
              <span className="swatch swatch-dot" style={{ background: h.flow.kind === "in" ? IN : OUT }} />
              {h.flow.kind === "in" ? t("Donation", "Donasi") : t("Release", "Pencairan")}{" "}
              <b className="mono">
                {h.flow.kind === "in" ? "+" : "−"}
                {formatUsdc(h.flow.usdc)}
              </b>
            </p>
          )}
          <p>
            {t("Balance", "Saldo")} <b className="mono">{formatUsdc(h.balance)}</b>
          </p>
          {h.flow && <p className="tip-date">{h.flow.label}</p>}
        </div>
      )}
      <details className="chart-table">
        <summary>{t("See as a table", "Lihat sebagai tabel")}</summary>
        <table>
          <thead>
            <tr>
              <th>{t("Date", "Tanggal")}</th>
              <th>{t("What", "Kejadian")}</th>
              <th>{t("Balance", "Saldo")}</th>
            </tr>
          </thead>
          <tbody>
            {points
              .filter((p) => p.flow)
              .map((p, i) => (
                <tr key={i}>
                  <td>{fmtDate(new Date(p.at).toISOString(), locale, true)}</td>
                  <td>
                    {p.flow!.kind === "in" ? t("Donation", "Donasi") : t("Release", "Pencairan")} {p.flow!.kind === "in" ? "+" : "−"}
                    {formatUsdc(p.flow!.usdc)}
                  </td>
                  <td className="mono">{formatUsdc(p.balance)}</td>
                </tr>
              ))}
          </tbody>
        </table>
      </details>
    </div>
  );
}

function CountryBars({ house, t }: { house: HouseView; t: T }) {
  const max = Math.max(...house.countries.map((c) => c.usdc), house.unknownUsdc, 1);
  return (
    <ol className="country-bars">
      {house.countries.map((c, i) => {
        const name = t(DONOR_COUNTRIES[c.code].en, DONOR_COUNTRIES[c.code].id);
        return (
          <li key={c.code} title={`${name}: ${formatUsdc(c.usdc)}`}>
            <span className="cb-rank">{i + 1}</span>
            <span className="cb-name">{name}</span>
            <span className="cb-track">
              <span className="cb-bar" style={{ width: `${(c.usdc / max) * 100}%` }} />
            </span>
            <span className="cb-value mono">{formatUsdc(c.usdc)}</span>
          </li>
        );
      })}
      {house.unknownUsdc > 0 && (
        <li className="cb-unknown" title={t(
            "Donors who did not share a country, and countries with too few donations to show without pointing at one donor",
            "Donatur yang tidak menyertakan negara, dan negara dengan terlalu sedikit donasi untuk ditampilkan tanpa menunjuk satu donatur",
          )}>
          <span className="cb-rank" />
          <span className="cb-name">{t("Not shared or too few", "Tidak disebutkan atau terlalu sedikit")}</span>
          <span className="cb-track">
            <span className="cb-bar" style={{ width: `${(house.unknownUsdc / max) * 100}%` }} />
          </span>
          <span className="cb-value mono">{formatUsdc(house.unknownUsdc)}</span>
        </li>
      )}
    </ol>
  );
}

/**
 * All-time track record: requests made, stages released, the share of decided requests that were approved (a stage
 * held by donor objections counts as not approved; requests still running are left out), and releases reported.
 */
export function trackRecord(house: HouseView) {
  const phases = house.views.flatMap((v) => v.stages.map((st) => ({ phase: stagePhase(st), reported: !!st.report })));
  const requested = phases.filter((x) => x.phase !== "waiting").length;
  const released = phases.filter((x) => x.phase === "released");
  const approved = phases.filter((x) => x.phase === "approved" || x.phase === "released").length;
  const held = phases.filter((x) => x.phase === "held").length;
  const decided = approved + held;
  return {
    requested,
    released: released.length,
    running: requested - decided,
    approvedPct: decided ? Math.round((approved / decided) * 100) : null,
    approved,
    decided,
    reported: released.filter((x) => x.reported).length,
  };
}

function TrackRecord({ house, t }: { house: HouseView; t: T }) {
  const r = trackRecord(house);
  return (
    <section className="panel">
      <header className="panel-head">
        <div>
          <h2>{t("Track record", "Rekam jejak")}</h2>
          <p className="panel-sub">{t("All time, every program of this house.", "Semua waktu, semua program rumah ibadah ini.")}</p>
        </div>
      </header>
      <div className="record-grid">
        <div className="record">
          <p className="fig-label">{t("Requests", "Pengajuan")}</p>
          <p className="record-value mono">{r.requested}</p>
          <p className="fig-note">{r.running ? t(`${r.running} still running`, `${r.running} masih berjalan`) : t("Stages asked for with an invoice", "Tahap yang diajukan dengan nota")}</p>
        </div>
        <div className="record">
          <p className="fig-label">{t("Releases", "Pencairan")}</p>
          <p className="record-value mono">{r.released}</p>
          <p className="fig-note">{t("Stages paid out", "Tahap yang sudah cair")}</p>
        </div>
        <div className="record">
          <p className="fig-label">{t("Approved", "Disetujui")}</p>
          <p className="record-value mono">{r.approvedPct === null ? "-" : `${r.approvedPct}%`}</p>
          {r.approvedPct !== null && (
            <span className="bar" aria-hidden="true">
              <span style={{ width: `${r.approvedPct}%` }} />
            </span>
          )}
          <p className="fig-note">
            {r.decided
              ? t(`${r.approved} of ${r.decided} decided requests`, `${r.approved} dari ${r.decided} pengajuan yang sudah diputuskan`)
              : t("No request decided yet", "Belum ada pengajuan yang diputuskan")}
          </p>
        </div>
        <div className="record">
          <p className="fig-label">{t("Reported", "Dilaporkan")}</p>
          <p className="record-value mono">{r.released ? `${r.reported}/${r.released}` : "-"}</p>
          <p className="fig-note">{t("Releases with a paid receipt and photos", "Pencairan dengan kwitansi dan foto")}</p>
        </div>
      </div>
    </section>
  );
}

/** The Program tab: the program in the link (?program=), else the newest still running, with a picker when the
 *  house runs several. House-wide figures live in HouseHistory, on the About tab. */
export function HouseFinance({ house, onHistory }: { house: HouseView; onHistory?: () => void }) {
  const { t, locale } = useLang();
  const router = useRouter();
  const params = useSearchParams();
  const asked = params.get("program");
  const running = house.views.find((v) => v.stages.some((s) => s.status !== "released"));
  const view = house.views.find((v) => v.program.id === asked) ?? running ?? house.views[0];
  const pick = (id: string) => router.replace(`?program=${encodeURIComponent(id)}#keuangan`, { scroll: false });
  // Links to a program (old /programs/... links, a card's "Donate") say what to scroll to: ?focus=donate, stage-2.
  useEffect(() => {
    // "donate" opens the donate sheet (ProgramSection); the page itself scrolls to the program.
    const focus = params.get("focus");
    const target = focus && focus !== "donate" ? focus : params.get("program") ? "program" : null;
    if (!target) return;
    const go = () => document.getElementById(target)?.scrollIntoView({ behavior: "smooth", block: "start" });
    const timer = setTimeout(go, 150);
    return () => clearTimeout(timer);
  }, [params]);
  if (!view) return <p className="muted-p">{t("No program yet.", "Belum ada program.")}</p>;
  return (
      <section className="prog-block" id="program">
        <header className="prog-block-head">
          <div>
            <h2 className="sr">{t("Program", "Program")}</h2>
          </div>
          {house.views.length > 1 && (
            <label className="prog-pick">
              <span className="sr">{t("Program", "Program")}</span>
              <select className="field select" value={view.program.id} onChange={(e) => pick(e.target.value)}>
                {house.views.map((v) => (
                  <option key={v.program.id} value={v.program.id}>
                    {v.program.name} · {fmtDate(v.program.createdAt, locale)}
                  </option>
                ))}
              </select>
            </label>
          )}
        </header>
        <ProgramSection key={view.program.id} view={view} onHistory={onHistory} />
      </section>
  );
}

/** House-wide history for the About tab: totals by period, track record, money over time, the latest requests,
 *  releases and reports (with the full list), and where the money comes from. */
export function HouseHistory({ house }: { house: HouseView }) {
  const { t, locale } = useLang();
  const [period, setPeriod] = useState<Period>("all");
  const flows = useMemo(() => flowsOf(house), [house]);
  const from = periodStart(period);
  const points = useMemo(() => balancePoints(house, flows, from), [house, flows, from]);
  const inPeriod = flows.filter((f) => f.at >= from);
  const raisedInPeriod = round2(inPeriod.filter((f) => f.kind === "in").reduce((n, f) => n + f.usdc, 0));
  const releasedInPeriod = round2(inPeriod.filter((f) => f.kind === "out").reduce((n, f) => n + f.usdc, 0));
  // Rupiah (or the house's currency) first, USDC under it: one house, one country, one currency.
  const currency = house.views[0]?.program.currency ?? "IDR";
  const raisedFiat = inPeriod.filter((f) => f.kind === "in").reduce((n, f) => n + f.fiat, 0);
  const releasedFiat = inPeriod.filter((f) => f.kind === "out").reduce((n, f) => n + f.fiat, 0);
  const programs = useMemo(() => buildDashboard(house.views).programs, [house]);
  const news = useMemo(() => buildFeed(house.views).filter(isNews), [house]);
  const [all, setAll] = useState(false);
  const [picked, setPicked] = useState(0);
  const [sheet, setSheet] = useState(false);
  const place = placeOf(house.city, house.country);
  const open = (i: number) => {
    setPicked(i);
    setAll(true);
    setSheet(true);
  };

  if (all && news.length) {
    const e = news[Math.min(picked, news.length - 1)];
    return (
      <section className="house-history">
        <div className="history-head">
          <button className="btn btn-quiet btn-sm" type="button" onClick={() => setAll(false)}>
            ‹ {t("Back to the house history", "Kembali ke riwayat")}
          </button>
          <p className="hint">{t(`${news.length} entries, newest first`, `${news.length} catatan, terbaru di atas`)}</p>
        </div>
        <div className={`news-split${sheet ? " sheet-open" : ""}`}>
          <ol className="news-list news-wide">
            {news.map((n, i) => (
              <NewsItem key={i} e={n} t={t} locale={locale} selected={n === e} onSelect={() => open(i)} />
            ))}
          </ol>
          <aside className="news-aside">
            <NewsDetail e={e} program={programs.find((p) => p.id === e.programId) ?? null} t={t} locale={locale} onClose={() => setSheet(false)} />
          </aside>
        </div>
      </section>
    );
  }

  return (
    <>

      <section className="period-totals">
        <div className="period-head">
          <label className="sr" htmlFor="hf-period">
            {t("Period", "Periode")}
          </label>
          <select id="hf-period" className="field select period-select" value={period} onChange={(e) => setPeriod(e.target.value as Period)}>
            {PERIODS.map((p) => (
              <option key={p} value={p}>
                {t(...PERIOD_LABEL[p])}
              </option>
            ))}
          </select>
        </div>
        <div className="total-pair">
          <div className="total-card">
            <p className="fig-label">
              <span className="swatch" style={{ background: IN }} />
              {t("Raised", "Dana terkumpul")}
            </p>
            <p className="total-value mono">{formatFiat(raisedFiat, currency)}</p>
            <p className="fig-note">{formatUsdc(raisedInPeriod)}</p>
          </div>
          <div className="total-card">
            <p className="fig-label">
              <span className="swatch" style={{ background: OUT }} />
              {t("Released", "Dana tercairkan")}
            </p>
            <p className="total-value mono">{formatFiat(releasedFiat, currency)}</p>
            <p className="fig-note">{formatUsdc(releasedInPeriod)}</p>
          </div>
        </div>
      </section>

      <TrackRecord house={house} t={t} />

      <section className="panel">
        <header className="panel-head">
          <div>
            <h2>{t("Money over time", "Arus dana")}</h2>
            <p className="panel-sub">
              {t("Balance in escrow, USDC: up with each donation, down with each release", "Saldo di escrow, USDC: naik tiap donasi, turun tiap pencairan")} · {t(...PERIOD_LABEL[period])}
            </p>
          </div>
        </header>
        {points.length > 2 ? (
          <BalanceChart points={points} t={t} locale={locale} />
        ) : (
          <p className="muted-p">{t("Nothing moved in this period.", "Tidak ada pergerakan dana pada periode ini.")}</p>
        )}
      </section>

      <section className="panel">
        <header className="panel-head">
          <div>
            <h2>{t("Latest requests, releases and reports", "Pengajuan, pencairan dan laporan terbaru")}</h2>
            <p className="panel-sub">{t("Tap one to see its details.", "Ketuk salah satu untuk melihat detailnya.")}</p>
          </div>
          {news.length > 0 && (
            <button className="btn btn-quiet btn-sm" type="button" onClick={() => open(0)}>
              {t(`See all (${news.length})`, `Lihat semua (${news.length})`)}
            </button>
          )}
        </header>
        {news.length ? (
          <ol className="news-list news-wide">
            {news.slice(0, 4).map((n, i) => (
              <NewsItem key={i} e={n} t={t} locale={locale} selected={false} onSelect={() => open(i)} />
            ))}
          </ol>
        ) : (
          <p className="muted-p">{t("Nothing yet.", "Belum ada.")}</p>
        )}
      </section>

      <section className="panel">
        <header className="panel-head">
          <div>
            <h2>{t("Where the money comes from", "Asal dana")}</h2>
            <p className="panel-sub">{t("USDC by the country donors live in, largest first.", "USDC menurut negara tempat donatur tinggal, terbesar di atas.")}</p>
          </div>
        </header>
        <div className="house-origin">
          <div>
            {house.countries.length || house.unknownUsdc > 0 ? <CountryBars house={house} t={t} /> : <p className="muted-p">{t("No donations yet.", "Belum ada donasi.")}</p>}
            <p className="hint">
              {t(
                "Donors choose whether to share their country; only these totals are shown, never which donation came from where.",
                "Donatur memilih apakah menyertakan negaranya; yang tampil hanya total ini, tidak pernah donasi mana dari mana.",
              )}
            </p>
          </div>
          <div className="house-globe">
            <BridgeGlobe
              places={[]}
              home={place}
              from={null}
              sources={house.countries.map((c) => DONOR_COUNTRIES[c.code])}
              label={t("Globe with arcs from donor countries to this house of worship", "Globe dengan garis dari negara penyumbang ke rumah ibadah ini")}
              t={t}
            />
          </div>
        </div>
      </section>
    </>
  );
}
