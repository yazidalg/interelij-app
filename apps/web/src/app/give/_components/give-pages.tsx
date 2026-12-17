"use client";

import Link from "next/link";
import { useState, type SubmitEvent } from "react";
import { Icon, Ring } from "@/components/proto/icon";
import { useDonorWallet } from "@/components/wallet/donor-wallet";
import { shortId } from "@/lib/config";
import type { DashboardData } from "@/lib/dashboard";
import { RELIGIONS, forgetProfile, greeting, readPhoto, saveProfile, useDonorProfile } from "@/lib/donor-profile";
import type { FeedEvent } from "@/lib/feed";
import { useLang } from "@/lib/i18n";
import { DIASPORA, km, placeOf } from "@/lib/places";
import { FAITHS, WORSHIP_TYPES, formatUsdc, type WorshipType } from "@/lib/program";
import { normalizeReceiptCode } from "@/lib/receipt";
import { MapToggles, StatusPill, showMap } from "./give-home";
import { NewsDetail } from "./news-detail";
import { NewsItem, isNews } from "./news-item";
import { ProgramMap } from "./program-map";
import { ProgramRow } from "./program-row";
import { receiptStatus, useReceipts } from "./use-receipts";
import { InfoTip } from "@/components/proto/info-tip";

// Explore, My donations, News and Profile from the prototype's donor app, on real data.

export function GiveExplore({ data }: { data: DashboardData }) {
  const { t } = useLang();
  const profile = useDonorProfile();
  const [q, setQ] = useState("");
  const [only, setOnly] = useState<WorshipType | "">("");
  const [hot, setHot] = useState<string | null>(null);
  const ht = profile.hometown;
  const s = q.trim().toLowerCase();
  const list = data.programs
    .filter((p) => (!only || p.worshipType === only) && (!s || `${p.name} ${p.city} ${p.description}`.toLowerCase().includes(s)))
    .map((p) => {
      const at = placeOf(p.city, p.country);
      return { p, d: ht && at ? km(ht, at) : null };
    })
    .sort((a, b) => (a.d ?? Infinity) - (b.d ?? Infinity));
  return (
    <>
      <div className="page-head">
        <p className="eyebrow">{t("Explore", "Jelajah")}</p>
        <h1>{t("Every house of worship, every faith", "Semua rumah ibadah, semua agama")}</h1>
      </div>
      <div className="explore-bar">
        <label className="search search-inline">
          <Icon name="search" />
          <span className="sr">{t("Search", "Cari")}</span>
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("Name or city", "Nama atau kota")} autoComplete="off" />
        </label>
        {/* Chips on wide screens, a dropdown on phones (proto-app.css). */}
        <label className="sr" htmlFor="faith-select">
          {t("Faith", "Agama")}
        </label>
        <select id="faith-select" className="field select faith-select" value={only} onChange={(e) => setOnly(e.target.value as WorshipType | "")}>
          <option value="">{t("All faiths", "Semua agama")}</option>
          {WORSHIP_TYPES.filter((w) => w !== "other").map((w) => (
            <option key={w} value={w}>
              {FAITHS[w].label} · {t(FAITHS[w].en, FAITHS[w].id)}
            </option>
          ))}
        </select>
        <div className="faith-chips" role="group" aria-label={t("Faith", "Agama")}>
          {(["", ...WORSHIP_TYPES.filter((w) => w !== "other")] as const).map((k) => (
            <button key={k || "all"} className={`chip-toggle${only === k ? " is-on" : ""}`} type="button" aria-pressed={only === k} onClick={() => setOnly(k)}>
              {k ? FAITHS[k].label : t("All", "Semua")}
            </button>
          ))}
        </div>
      </div>
      <p className="filter-n" aria-live="polite">
        {list.length} {t("found", "ditemukan")}
      </p>
      <div className="split">
        <div className="split-list">
          {list.length ? (
            list.map(({ p, d }) => <ProgramRow key={p.id} p={p} dist={d} t={t} onFocus={(on) => setHot(on ? p.id : null)} />)
          ) : (
            <div className="empty">
              <span className="empty-ic" aria-hidden="true">
            <Icon name="search" />
          </span>
          <p className="empty-title">{t("Nothing matches", "Tidak ada yang cocok")}</p>
              <p>
                {only
                  ? t(`No ${FAITHS[only].label} program is registered yet.`, `Belum ada program ${FAITHS[only].label} yang terdaftar.`)
                  : t("Try another name, city or faith.", "Coba nama, kota atau agama lain.")}
              </p>
            </div>
          )}
        </div>
        <div className="split-map">
          <ProgramMap programs={list.map((x) => x.p)} home={ht} hot={hot} t={t} />
          <button className="btn btn-quiet map-close" type="button" onClick={() => showMap(false)}>
            <Icon name="programs" />
            {t("List", "Daftar")}
          </button>
        </div>
      </div>
      <MapToggles t={t} />
    </>
  );
}

export function GiveMine() {
  const { t, locale } = useLang();
  const wallet = useDonorWallet();
  const profile = useDonorProfile();
  const receipts = useReceipts();
  const [code, setCode] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const ok = (receipts ?? []).filter((r) => r.result);
  const total = ok.reduce((n, r) => n + r.result!.donation.amountUsdc, 0);
  // Released share of each donation: the stages already paid, in proportion to their size.
  const paid = ok.reduce((n, { result: r }) => {
    const all = r!.stages.reduce((s, x) => s + x.amountUsdc, 0) || 1;
    const out = r!.stages.reduce((s, x) => s + (x.status === "released" ? x.amountUsdc : 0), 0);
    return n + r!.donation.amountUsdc * (out / all);
  }, 0);

  const add = (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    const c = normalizeReceiptCode(code);
    if (!c) return setErr(t("A receipt code looks like IJ-7K3F.", "Kode kuitansi berbentuk seperti IJ-7K3F."));
    setErr(null);
    setCode("");
    if (!profile.codes.includes(c)) saveProfile({ codes: [...profile.codes, c] });
  };

  const months: { k: string; items: NonNullable<typeof receipts> }[] = [];
  for (const r of receipts ?? []) {
    const k = r.result ? r.result.donation.createdAt.slice(0, 7) : "zz";
    if (!months.length || months[months.length - 1].k !== k) months.push({ k, items: [] });
    months[months.length - 1].items.push(r);
  }
  const monthLabel = (k: string) =>
    k === "zz" ? t("Not found", "Tidak ditemukan") : new Intl.DateTimeFormat(locale, { month: "long", year: "numeric" }).format(new Date(`${k}-15`));

  return (
    <>
      <div className="page-head">
        <p className="eyebrow">{t("My donations", "Donasiku")}</p>
        <h1>{t("Where your money is now", "Posisi uangmu sekarang")}</h1>
      </div>
      <div className="wallet-row">
        <div className="wcard">
          <div className="wcard-shine" />
          <div className="wcard-top">
            <span className="wcard-brand">
              <Ring />
              intereliJ
            </span>
            <span className="wcard-net">Stellar</span>
          </div>
          {wallet.contractId ? (
            <>
              <p className="wcard-label">{t("Given", "Sudah diberikan")}</p>
              <p className="wcard-total mono">{formatUsdc(total)}</p>
              <div className="wcard-foot">
                <span className="mono">{shortId(wallet.contractId)}</span>
                <span>
                  {ok.length} {t("receipts", "kuitansi")}
                </span>
              </div>
            </>
          ) : (
            <>
              {/* First visit: send them to a house of worship; the wallet is set up there, when they give. */}
              <p className="wcard-label">{t("No gifts yet", "Belum ada donasi")}</p>
              <p className="wcard-empty">
                {t("Find a house of worship to support. Your gifts show up here, with where the money is.", "Cari rumah ibadah untuk dibantu. Donasimu muncul di sini, lengkap dengan posisi uangnya.")}
              </p>
              <Link className="btn wcard-btn" href="/give/explore">
                <Icon name="donations" />
                {t("Find a house of worship", "Cari rumah ibadah")}
              </Link>
              <button className="link-btn" type="button" onClick={wallet.connect} disabled={wallet.status !== "idle"}>
                {wallet.status === "working" ? t("Waiting for fingerprint or face…", "Menunggu sidik jari atau wajah…") : t("I've given before on this device", "Saya pernah berdonasi di perangkat ini")}
              </button>
            </>
          )}
          {wallet.error && (
            <p role="alert" className="wcard-empty">
              {wallet.error}
            </p>
          )}
        </div>
        <div className="wallet-side">
          <p className="lbl">{t("Where it is", "Posisinya")}</p>
          <div className="split-bar" role="img" aria-label={`${formatUsdc(paid)} / ${formatUsdc(total)}`}>
            <span style={{ width: `${total ? (paid / total) * 100 : 0}%` }} />
          </div>
          <ul className="legend-list">
            <li>
              <span className="key key-released" />
              {t("Paid out for the work", "Sudah dibayarkan untuk pekerjaan")}
              <b className="mono">{formatUsdc(paid)}</b>
            </li>
            <li>
              <span className="key key-locked" />
              {t("Held safely, waiting for the stewards", "Ditahan aman, menunggu pengurus")}
              <b className="mono">{formatUsdc(total - paid)}</b>
            </li>
          </ul>
          <p className="hint">{t("Your name isn’t linked to any of these. Only the codes are.", "Namamu tidak terhubung ke semua ini. Hanya kodenya.")}</p>
          <form className="stage-actions" onSubmit={add}>
            <label className="sr" htmlFor="add-code">
              {t("Receipt code", "Kode kuitansi")}
            </label>
            <input id="add-code" className="field mono" placeholder={t("e.g. IJ-7K3F", "mis. IJ-7K3F")} value={code} onChange={(e) => setCode(e.target.value)} autoComplete="off" spellCheck={false} />
            <button className="btn btn-quiet btn-sm" type="submit">
              <Icon name="plus" />
              {t("Add a code", "Tambah kode")}
            </button>
          </form>
          {err && <p className="form-err">{err}</p>}
        </div>
      </div>
      {receipts === null ? (
        <p className="muted-p">{t("Checking your receipts on Stellar…", "Mengecek kuitansimu di Stellar…")}</p>
      ) : receipts.length ? (
        months.map((m) => (
          <section className="month" key={m.k}>
            <h2 className="month-h">{monthLabel(m.k)}</h2>
            <ul className="tx-list">
              {m.items.map((r) =>
                r.result ? (
                  <li className="tx" key={r.code}>
                    <span className={`tx-ic tx-${receiptStatus(r.result)}`}>
                      <Icon name={receiptStatus(r.result) === "escrow" ? "lock" : "check"} />
                    </span>
                    <Link className="tx-main" href={`/lookup?code=${r.code}`}>
                      <b>{r.result.program.name}</b>
                      <span className="subtle">
                        {r.result.program.city} · <span className="mono">{r.code}</span>
                      </span>
                    </Link>
                    <span className="tx-right">
                      <span className="mono">{formatUsdc(r.result.donation.amountUsdc)}</span>
                      <span className="tx-status">
                        <StatusPill status={receiptStatus(r.result)} t={t} />
                      </span>
                    </span>
                  </li>
                ) : (
                  <li className="tx" key={r.code}>
                    <span className="tx-ic">?</span>
                    <span className="tx-main">
                      <b className="mono">{r.code}</b>
                      <span className="subtle">{r.error}</span>
                    </span>
                    <button className="link-btn danger" type="button" onClick={() => saveProfile({ codes: profile.codes.filter((c) => c !== r.code) })}>
                      {t("Remove", "Hapus")}
                    </button>
                  </li>
                ),
              )}
            </ul>
          </section>
        ))
      ) : (
        <div className="empty">
          <span className="empty-ic" aria-hidden="true">
            <Icon name="donations" />
          </span>
          <p className="empty-title">{t("No receipts yet", "Belum ada kuitansi")}</p>
          <p>
            {t(
              "Your first donation shows up here, with where the money is at every step.",
              "Donasi pertamamu akan muncul di sini, lengkap dengan posisi uangnya di setiap tahap.",
            )}
          </p>
          <Link className="btn btn-primary btn-sm" href="/give">
            {t("Find a place to support", "Cari tempat untuk dibantu")}
          </Link>
        </div>
      )}
    </>
  );
}

export function GiveNews({ data, feed }: { data: DashboardData; feed: FeedEvent[] }) {
  const { t, locale } = useLang();
  const profile = useDonorProfile();
  const receipts = useReceipts();
  const [picked, setPicked] = useState(0);
  // Phones show the detail as a full-screen sheet only after a tap; wide screens always show it on the right.
  const [sheet, setSheet] = useState(false);
  const supported = new Set([...profile.follows, ...(receipts ?? []).flatMap((r) => (r.result ? [r.result.program.id] : []))]);
  const news = feed.filter((e) => isNews(e) && (supported.size === 0 || supported.has(e.programId)));
  return (
    <>
      <div className="page-head">
        <p className="eyebrow">{t("News", "Kabar")}</p>
        <h1>{supported.size ? t("From the places you support", "Dari tempat yang kamu bantu") : t("From every house of worship", "Dari semua rumah ibadah")}</h1>
        <p className="lead">
          {t("Requests, approvals and payouts.", "Pengajuan, persetujuan dan pencairan.")}
          <InfoTip label={t("More about this", "Penjelasan")}>
            {supported.size
              ? t("From programs you donated to or follow.", "Dari program yang kamu bantu atau ikuti.")
              : t("Donate to or follow a program to see only its news here.", "Donasi ke atau ikuti program agar hanya kabarnya yang tampil di sini.")}
          </InfoTip>
        </p>
      </div>
      {news.length ? (
        <div className={`news-split${sheet ? " sheet-open" : ""}`}>
          <ol className="news-list news-wide">
            {news.map((e, i) => (
              <NewsItem
                key={i}
                e={e}
                t={t}
                locale={locale}
                selected={i === Math.min(picked, news.length - 1)}
                onSelect={() => {
                  setPicked(i);
                  setSheet(true);
                }}
              />
            ))}
          </ol>
          <aside className="news-aside">
            {(() => {
              const e = news[Math.min(picked, news.length - 1)];
              return <NewsDetail e={e} program={data.programs.find((p) => p.id === e.programId) ?? null} t={t} locale={locale} onClose={() => setSheet(false)} />;
            })()}
          </aside>
        </div>
      ) : (
        <div className="empty">
          <span className="empty-ic" aria-hidden="true">
            <Icon name="activity" />
          </span>
          <p className="empty-title">{t("No news yet", "Belum ada kabar")}</p>
        </div>
      )}
    </>
  );
}

export function GiveProfile() {
  const { t, lang } = useLang();
  const wallet = useDonorWallet();
  const p = useDonorProfile();
  const [saved, setSaved] = useState(false);
  const [photoErr, setPhotoErr] = useState<string | null>(null);
  const pickPhoto = async (file: File | undefined) => {
    if (!file) return;
    try {
      saveProfile({ photo: await readPhoto(file) });
      setPhotoErr(null);
    } catch {
      setPhotoErr(t("That file isn’t a photo we can read.", "File itu bukan foto yang bisa dibaca."));
    }
  };
  const save = (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    saveProfile({ name: String(f.get("name") ?? "").slice(0, 30), religion: String(f.get("religion") ?? ""), livingIn: String(f.get("livingIn") ?? "") });
    setSaved(true);
  };
  return (
    <>
      <div className="page-head">
        <p className="eyebrow">{t("Profile", "Profil")}</p>
        <h1>{t("All optional", "Semuanya opsional")}</h1>
        <p className="lead">
          {t("Kept on this device only.", "Hanya tersimpan di perangkat ini.")}
          <InfoTip label={t("More about this", "Penjelasan")}>{t(
            "Used only on this device, to greet you and show places near home. None of it goes on the blockchain or to stewards.",
            "Hanya dipakai di perangkat ini, untuk menyapamu dan menampilkan tempat di dekat rumah. Tidak ada yang masuk blockchain atau terlihat oleh pengurus.",
          )}</InfoTip>
        </p>
      </div>
      <section className="panel profile-photo">
        <span className="avatar avatar-lg" aria-hidden="true">
          {p.photo ? (
            // eslint-disable-next-line @next/next/no-img-element -- a local data URL, nothing to optimise
            <img src={p.photo} alt="" />
          ) : (
            (p.name || "?").slice(0, 1).toUpperCase()
          )}
        </span>
        <div>
          <p className="lbl">{t("Profile photo", "Foto profil")}</p>
          <p className="hint">{t("Kept on this device only. Never uploaded or shown to stewards.", "Hanya disimpan di perangkat ini. Tidak pernah diunggah atau ditampilkan ke pengurus.")}</p>
          <div className="stage-actions">
            <label className="btn btn-quiet btn-sm">
              <Icon name="user" />
              {p.photo ? t("Change photo", "Ganti foto") : t("Add photo", "Tambah foto")}
              <input type="file" accept="image/*" hidden onChange={(e) => pickPhoto(e.target.files?.[0]).finally(() => (e.target.value = ""))} />
            </label>
            {p.photo && (
              <button className="btn btn-quiet btn-sm" type="button" onClick={() => saveProfile({ photo: "" })}>
                {t("Remove photo", "Hapus foto")}
              </button>
            )}
          </div>
          {photoErr && <p className="form-err">{photoErr}</p>}
        </div>
      </section>
      <form className="panel profile-form" onSubmit={save} key={`${p.name}|${p.religion}|${p.livingIn}`} onChange={() => setSaved(false)}>
        <label className="lbl" htmlFor="pf-n">
          {t("What should we call you?", "Mau dipanggil apa?")}
        </label>
        <input id="pf-n" className="field" name="name" defaultValue={p.name} maxLength={30} autoComplete="off" />
        <label className="lbl" htmlFor="pf-r">
          {t("Religion (for the greeting)", "Agama (untuk sapaan)")}
        </label>
        <select id="pf-r" className="field select" name="religion" defaultValue={p.religion}>
          {RELIGIONS.map(([k, en, id]) => (
            <option key={k} value={k}>
              {lang === "id" ? id : en}
            </option>
          ))}
        </select>
        <p className="hint">
          {t("Greeting now", "Sapaan sekarang")}: <b>{greeting(p, t("Hello", "Halo"))}</b>
        </p>
        <label className="lbl" htmlFor="pf-l">
          {t("Where you live now", "Tempat tinggal sekarang")}
        </label>
        <select id="pf-l" className="field select" name="livingIn" defaultValue={p.livingIn}>
          <option value="">{t("Not set", "Belum diisi")}</option>
          {DIASPORA.map((c) => (
            <option key={c.name} value={c.name}>
              {c.name}, {c.country}
            </option>
          ))}
        </select>
        <p className="lbl">{t("Home town", "Kampung halaman")}</p>
        <p>
          {p.hometown ? (
            <>
              {p.hometown.name}
              {p.hometown.province && `, ${p.hometown.province}`} · <Link href="/give">{t("change on the home page", "ganti di beranda")}</Link>
            </>
          ) : (
            <Link href="/give">{t("Pick on the home page", "Pilih di beranda")}</Link>
          )}
        </p>
        <div className="copy-row end">
          {saved && <span className="hint">{t("Saved on this device.", "Tersimpan di perangkat ini.")}</span>}
          <button className="btn btn-primary" type="submit">
            {t("Save", "Simpan")}
          </button>
        </div>
      </form>
      <section className="panel">
        <h2 className="form-h">{t("Wallet and data", "Dompet dan data")}</h2>
        <p className="muted-p">
          {wallet.contractId ? (
            <>
              {t("Passkey wallet", "Dompet passkey")} <span className="mono">{shortId(wallet.contractId)}</span>
            </>
          ) : (
            t("No wallet on this device yet.", "Belum ada dompet di perangkat ini.")
          )}
        </p>
        <div className="stage-actions">
          {wallet.contractId && (
            <button className="btn btn-quiet btn-sm" type="button" onClick={wallet.disconnect}>
              {t("Log out of the wallet", "Keluar dari dompet")}
            </button>
          )}
          <button className="btn btn-quiet btn-sm" type="button" onClick={forgetProfile}>
            {t("Remove my profile from this device", "Hapus profilku dari perangkat ini")}
          </button>
        </div>
        <p className="hint">
          {t(
            "Receipt secrets stay in this browser too. Keep the backup you saved when donating: it is the only way to object later.",
            "Rahasia kuitansi juga tersimpan di browser ini. Simpan cadangan yang kamu catat saat berdonasi: itu satu-satunya cara untuk mengajukan keberatan nanti.",
          )}
        </p>
      </section>
    </>
  );
}
