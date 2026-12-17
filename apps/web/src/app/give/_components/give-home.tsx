"use client";

import Link from "next/link";
import { useState } from "react";
import { Icon, Ring } from "@/components/proto/icon";
import type { DashboardData } from "@/lib/dashboard";
import { greeting, saveProfile, useDonorProfile } from "@/lib/donor-profile";
import type { FeedEvent } from "@/lib/feed";
import { useLang, type T } from "@/lib/i18n";
import { DIASPORA, km, placeOf, townShort } from "@/lib/places";
import { formatUsdc } from "@/lib/program";
import { BridgeGlobe } from "./bridge-globe";
import { NewsItem, isNews } from "./news-item";
import { ProgramMap } from "./program-map";
import { ProgramRow } from "./program-row";
import { TownSearch } from "./town-search";
import { receiptStatus, useReceipts } from "./use-receipts";

// Donor home, as in the prototype: home town hero, money on the way, programs near home with a map, the "bridge"
// from where the donor works, news, and a door for boards. Every number comes from the escrows and our records.

const TARAKAN = "https://commons.wikimedia.org/wiki/Special:FilePath/AmalBeachTarakan.jpg?width=2000";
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
  const ht = profile.hometown;

  const withDist = data.programs.map((p) => {
    const at = placeOf(p.city, p.country);
    return { p, d: ht && at ? km(ht, at) : null };
  });
  const near = ht ? withDist.filter((x) => x.d !== null && x.d <= NEAR_KM).sort((a, b) => a.d! - b.d!) : withDist;
  const running = (receipts ?? []).filter((r) => r.result && receiptStatus(r.result) !== "paid").slice(0, 3);
  const supported = new Set([...profile.follows, ...(receipts ?? []).flatMap((r) => (r.result ? [r.result.program.id] : []))]);
  const news = feed.filter((e) => isNews(e) && (supported.size === 0 || supported.has(e.programId))).slice(0, 4);
  const living = DIASPORA.find((c) => c.name === profile.livingIn);
  const photo = !ht || townShort(ht.name) === "Tarakan" ? TARAKAN : null;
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
      <section className={`hero-photo${photo ? "" : " no-photo"}`}>
        <div className="hero-clip">
          {photo ? (
            <div className="hero-bg" style={{ backgroundImage: `url('${photo}')` }} />
          ) : (
            <div className="hero-bg hero-brand">
              <Ring />
            </div>
          )}
        </div>
        <div className="hero-in">
          <p className="hero-greet rise">{greeting(profile, t("Hello", "Halo"))}</p>
          <h1 className="rise">
            {ht ? (
              <>
                {t("Your home town,", "Kampung halamanmu,")}
                <br />
                <span>{townShort(ht.name)}.</span>
              </>
            ) : (
              <>
                {t("Where is home", "Di mana kampung")}
                <br />
                <span>{t("for you?", "halamanmu?")}</span>
              </>
            )}
          </h1>
          <p className="hero-sub rise">
            {ht
              ? near.length
                ? t(
                    `${near.length} program(s) nearby. Every gift is held per stage and released only when 2 of 3 stewards sign.`,
                    `${near.length} program di sekitarnya. Setiap donasi ditahan per tahap dan baru cair saat 2 dari 3 pengurus setuju.`,
                  )
                : t("No house of worship near here is registered yet.", "Belum ada rumah ibadah di sekitar sini yang terdaftar.")
              : t(
                  "Pick your town to see the houses of worship there. Money is held per stage and released only after the stewards approve.",
                  "Pilih kotamu untuk melihat rumah ibadah di sana. Uang ditahan per tahap dan baru cair setelah pengurus menyetujui.",
                )}
          </p>
          <TownSearch
            t={t}
            placeholder={ht ? t("Change town…", "Ganti kota…") : t("Search a regency or city, e.g. Tarakan", "Cari kabupaten atau kota, mis. Tarakan")}
            onPick={(place) => saveProfile({ hometown: place })}
          />
        </div>
        {photo && <p className="hero-credit">{t("Amal Beach, Tarakan", "Pantai Amal, Tarakan")} · Wikimedia Commons</p>}
      </section>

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
          <h2>{ht ? t("Near your home town", "Di sekitar kampung halamanmu") : t("Houses of worship on intereliJ", "Rumah ibadah di intereliJ")}</h2>
          <Link className="link-quiet" href="/give/explore">
            {t("Explore all", "Jelajah semua")} →
          </Link>
        </header>
        <div className="split">
          <div className="split-list">
            {near.length ? (
              near.map(({ p, d }) => <ProgramRow key={p.id} p={p} dist={d} t={t} onFocus={(on) => setHot(on ? p.id : null)} />)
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
            <ProgramMap programs={near.map((x) => x.p)} home={ht} hot={hot} t={t} onPick={(place) => saveProfile({ hometown: place })} />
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
