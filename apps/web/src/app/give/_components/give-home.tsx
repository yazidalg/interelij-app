"use client";

import Link from "next/link";
import { useState } from "react";
import { HowProtected } from "@/components/proto/how-protected";
import { Icon } from "@/components/proto/icon";
import type { DashboardData } from "@/lib/dashboard";
import { greeting, saveProfile, useDonorProfile } from "@/lib/donor-profile";
import type { FeedEvent } from "@/lib/feed";
import { useLang, type T } from "@/lib/i18n";
import { DIASPORA, km, placeOf, townShort } from "@/lib/places";
import { FAITHS, WORSHIP_TYPES, formatUsdc, type WorshipType } from "@/lib/program";
import { BridgeGlobe } from "./bridge-globe";
import { NewsItem, isNews } from "./news-item";
import { ProgramMap } from "./program-map";
import { ProgramLine } from "./program-row";
import { TownSearch } from "./town-search";
import { receiptStatus, useReceipts } from "./use-receipts";

// Donor home, list first: a short header with the home town search, how a gift is protected, then the programs as
// a list (search, faith filter, status, progress) beside the map. Money on the way, news, the "bridge" from where
// the donor works and a door for boards follow. Every number comes from the escrows and our records.

const NEAR_KM = 150;

/** Phones show the map full screen (the prototype's body.map-open). */
export function showMap(on: boolean) {
  document.querySelector(".ij-proto.donor")?.classList.toggle("map-open", on);
  window.dispatchEvent(new Event("resize"));
}

export function MapToggles({ t }: { t: T }) {
  return (
    <button className="map-fab" type="button" onClick={() => showMap(true)}>
      <Icon name="pin" />
      {t("Show map", "Tampilkan peta")}
    </button>
  );
}

export function GiveHome({ data, feed }: { data: DashboardData; feed: FeedEvent[] }) {
  const { t, locale } = useLang();
  const profile = useDonorProfile();
  const receipts = useReceipts();
  const [hot, setHot] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [only, setOnly] = useState<WorshipType | "">("");
  const ht = profile.hometown;

  const withDist = data.programs.map((p) => {
    const at = placeOf(p.city, p.country);
    return { p, d: ht && at ? km(ht, at) : null };
  });
  const near = ht ? withDist.filter((x) => x.d !== null && x.d <= NEAR_KM).sort((a, b) => a.d! - b.d!) : withDist;
  // The list's own search and faith filter, on top of "near home".
  const q = query.trim().toLowerCase();
  const shown = near.filter(
    ({ p }) => (!only || p.worshipType === only) && (!q || p.name.toLowerCase().includes(q) || p.city.toLowerCase().includes(q)),
  );
  const running = (receipts ?? []).filter((r) => r.result && receiptStatus(r.result) !== "paid").slice(0, 3);
  const supported = new Set([...profile.follows, ...(receipts ?? []).flatMap((r) => (r.result ? [r.result.program.id] : []))]);
  const news = feed.filter((e) => isNews(e) && (supported.size === 0 || supported.has(e.programId))).slice(0, 4);
  const living = DIASPORA.find((c) => c.name === profile.livingIn);
  // Dots on the globe: the towns of registered programs, one per town.
  const globePlaces = [
    ...new Map(
      data.programs.flatMap((p) => {
        const at = placeOf(p.city, p.country);
        return at ? [[`${p.country}|${p.city}`, at] as const] : [];
      }),
    ).values(),
  ];

  return (
    <>
      <header className="give-head">
        <p className="eyebrow">{greeting(profile, t("Hello", "Halo"))}</p>
        <h1>
          {ht ? (
            <>
              {t("Your home town,", "Kampung halamanmu,")} <span>{townShort(ht.name)}.</span>
            </>
          ) : (
            <>
              {t("Where is home", "Di mana kampung")} <span>{t("for you?", "halamanmu?")}</span>
            </>
          )}
        </h1>
        <p className="lead">
          {ht
            ? near.length
              ? t(
                  `${near.length} program(s) nearby. Every gift is held per stage and released only when 2 of 3 stewards sign.`,
                  `${near.length} program di sekitarnya. Setiap donasi ditahan per tahap dan baru cair saat 2 dari 3 pengurus setuju.`,
                )
              : t("No house of worship near here is registered yet.", "Belum ada rumah ibadah di sekitar sini yang terdaftar.")
            : t(
                "Pick your town to see the houses of worship there. Every rupiah is traced, and nobody sees who gave.",
                "Pilih kotamu untuk melihat rumah ibadah di sana. Setiap rupiah tercatat, dan tidak ada yang tahu siapa pemberinya.",
              )}
        </p>
        <TownSearch
          t={t}
          placeholder={ht ? t("Change town…", "Ganti kota…") : t("Search a regency or city, e.g. Tarakan", "Cari kabupaten atau kota, mis. Tarakan")}
          onPick={(place) => saveProfile({ hometown: place })}
        />
        <HowProtected compact className="mt-2" />
      </header>

      {running.length > 0 && (
        <section className="home-sec">
          <header className="home-sec-head">
            <h2>{t("On the way", "Sedang berjalan")}</h2>
            <Link className="link-quiet" href="/give/mine">
              {t("My donations", "Donasiku")} →
            </Link>
          </header>
          <ul className="run-list">
            {running.map(({ code, result: r }) => (
              <li key={code}>
                <Link href={`/programs/${r!.program.id}`}>
                  <span className="mono">{code}</span>
                  <span>
                    <b>{r!.program.name}</b>
                    <span className="subtle">{r!.program.city}</span>
                  </span>
                  <span className="mono">{formatUsdc(r!.donation.amountUsdc)}</span>
                  <StatusPill status={receiptStatus(r!)} t={t} />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="home-sec" id="near">
        <header className="home-sec-head">
          <h2>{ht ? t(`Programs near ${townShort(ht.name)}`, `Program di sekitar ${townShort(ht.name)}`) : t("Houses of worship on intereliJ", "Rumah ibadah di intereliJ")}</h2>
          <Link className="link-quiet" href="/give/explore">
            {t("Explore all", "Jelajah semua")} →
          </Link>
        </header>
        <div className="list-tools">
          <label className="list-search">
            <Icon name="search" />
            <span className="sr">{t("Search programs", "Cari program")}</span>
            <input className="field" type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("Name or town", "Nama atau kota")} />
          </label>
          <label>
            <span className="sr">{t("Faith", "Agama")}</span>
            <select className="field select" value={only} onChange={(e) => setOnly(e.target.value as WorshipType | "")}>
              <option value="">{t("Every faith", "Semua agama")}</option>
              {WORSHIP_TYPES.map((w) => (
                <option key={w} value={w}>
                  {FAITHS[w].label}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="split">
          <div className="split-list">
            {shown.length ? (
              <>
                <ul className="plines">
                  {shown.map(({ p, d }) => (
                    <ProgramLine key={p.id} p={p} dist={d} t={t} onFocus={(on) => setHot(on ? p.id : null)} />
                  ))}
                </ul>
                <p className="list-count">
                  {shown.length === near.length
                    ? t(`Showing all ${shown.length} program(s)`, `Menampilkan semua ${shown.length} program`)
                    : t(`Showing ${shown.length} of ${near.length} program(s)`, `Menampilkan ${shown.length} dari ${near.length} program`)}
                </p>
              </>
            ) : near.length ? (
              <div className="empty">
                <span className="empty-ic" aria-hidden="true">
                  <Icon name="search" />
                </span>
                <p className="empty-title">{t("Nothing matches", "Tidak ada yang cocok")}</p>
                <button
                  className="btn btn-quiet btn-sm"
                  type="button"
                  onClick={() => {
                    setQuery("");
                    setOnly("");
                  }}
                >
                  {t("Clear the search", "Hapus pencarian")}
                </button>
              </div>
            ) : (
              <div className="empty">
                <span className="empty-ic" aria-hidden="true">
                  <Icon name="pin" />
                </span>
                <p className="empty-title">
                  {ht
                    ? t(`No house of worship near ${townShort(ht.name)} is registered yet`, `Belum ada rumah ibadah di sekitar ${townShort(ht.name)} yang terdaftar`)
                    : t("No programs yet", "Belum ada program")}
                </p>
                <p>
                  {t(
                    "Know the stewards of your local mosque, church or temple? Send them the registration page.",
                    "Kenal pengurus masjid, gereja atau pura di kampungmu? Kirimkan halaman pendaftaran ke mereka.",
                  )}
                </p>
                <Link className="btn btn-quiet btn-sm" href="/programs/new">
                  {t("Registration page", "Halaman pendaftaran")}
                </Link>
              </div>
            )}
          </div>
          <div className="split-map">
            <ProgramMap programs={shown.map((x) => x.p)} home={ht} hot={hot} t={t} onPick={(place) => saveProfile({ hometown: place })} />
            <p className="map-hint">
              <Icon name="pin" className="inline-ic" />
              {t("Tap the map to set your home town", "Ketuk peta untuk mengatur kampung halaman")}
            </p>
            <button className="btn btn-quiet map-close" type="button" onClick={() => showMap(false)}>
              <Icon name="programs" />
              {t("List", "Daftar")}
            </button>
          </div>
        </div>
        <MapToggles t={t} />
      </section>

      <section className="home-sec">
        <header className="home-sec-head">
          <h2>{supported.size ? t("News from places you support", "Kabar dari tempat yang kamu bantu") : t("Latest news", "Kabar terbaru")}</h2>
          <Link className="link-quiet" href="/give/news">
            {t("All news", "Semua kabar")} →
          </Link>
        </header>
        {news.length ? (
          <ol className="news-list news-grid">
            {news.map((e, i) => (
              <NewsItem key={i} e={e} t={t} locale={locale} />
            ))}
          </ol>
        ) : (
          <div className="empty">
            <span className="empty-ic" aria-hidden="true">
              <Icon name="activity" />
            </span>
            <p className="empty-title">{t("No news yet", "Belum ada kabar")}</p>
          </div>
        )}
      </section>

      <section className="home-sec bridge">
        <div className="bridge-text">
          <p className="eyebrow">{t("Your bridge", "Jembatanmu")}</p>
          {living && ht ? (
            <>
              <h2>
                {living.name} <span className="bridge-arrow">→</span> {townShort(ht.name)}
              </h2>
              <p className="bridge-km">
                <span className="mono">{Math.round(km(living, ht)).toLocaleString(locale)}</span> km
              </p>
              <p className="muted-p">
                {t(
                  "Your donation crosses this distance on Stellar in seconds, waits in escrow, and reaches the store in rupiah only after the stewards approve.",
                  "Donasimu menyeberangi jarak ini di Stellar dalam hitungan detik, menunggu di escrow, dan sampai ke toko dalam rupiah setelah pengurus menyetujui.",
                )}
              </p>
              <button className="link-btn" type="button" onClick={() => saveProfile({ livingIn: "" })}>
                {t("Change where I live", "Ganti tempat tinggalku")}
              </button>
            </>
          ) : (
            <>
              <h2>{t("Where are you working now?", "Sekarang merantau di mana?")}</h2>
              <p className="muted-p">{t("Optional. It only draws your bridge home on this device.", "Opsional. Hanya untuk menggambar jembatanmu ke kampung, di perangkat ini.")}</p>
              <label className="sr" htmlFor="living">
                {t("City you live in", "Kota tempat tinggal")}
              </label>
              <select id="living" className="field select" disabled={!ht} value="" onChange={(e) => saveProfile({ livingIn: e.target.value })}>
                <option value="">{ht ? t("Pick a city", "Pilih kota") : t("Pick your home town first", "Pilih kampung halaman dulu")}</option>
                {DIASPORA.map((c) => (
                  <option key={c.name} value={c.name}>
                    {c.name}, {c.country}
                  </option>
                ))}
              </select>
            </>
          )}
        </div>
        <div className="bridge-globe">
          <BridgeGlobe places={globePlaces} home={ht} from={living ?? null} t={t} />
          <p className="globe-hint">{t("Drag to turn the globe", "Geser untuk memutar globe")}</p>
        </div>
      </section>

      <section className="home-cta">
        <div>
          <h2>{t("On the board of a house of worship?", "Pengurus rumah ibadah?")}</h2>
          <p className="muted-p">
            {t(
              "Open a program, split it into stages and let your congregation abroad give with confidence.",
              "Buka program, bagi menjadi tahap, dan biarkan umat di perantauan berdonasi dengan tenang.",
            )}
          </p>
        </div>
        <Link className="btn btn-primary" href="/board">
          {t("Register or sign in", "Daftar atau masuk")}
        </Link>
      </section>
    </>
  );
}

export function StatusPill({ status, t }: { status: "paid" | "partly" | "escrow"; t: T }) {
  return status === "paid" ? (
    <span className="pill pill-released">{t("Paid out", "Sudah dibayar")}</span>
  ) : status === "partly" ? (
    <span className="pill pill-pending">{t("Partly paid", "Sebagian dibayar")}</span>
  ) : (
    <span className="pill pill-locked">{t("In escrow", "Di escrow")}</span>
  );
}
