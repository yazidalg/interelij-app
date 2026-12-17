"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore, type KeyboardEvent, type ReactNode, type TouchEvent } from "react";
import { openDocs } from "@/components/doc-viewer";
import dynamic from "next/dynamic";
import { Icon, Ring } from "@/components/proto/icon";
import { countryOf } from "@/lib/asean";
import { expert, shortId } from "@/lib/config";
import { formatFiat } from "@/lib/asean";
import { buildDashboard, type DashProgram } from "@/lib/dashboard";
import { saveProfile, useDonorProfile } from "@/lib/donor-profile";
import { houseLinkHref, houseMapHref, houseProgramHref, type HouseLinkKey } from "@/lib/house";
import { fmtDate, useLang, type T } from "@/lib/i18n";
import { townShort } from "@/lib/places";
import { faith } from "@/lib/program";
import type { HouseView } from "@/lib/server/houses";
import { StewardAvatar } from "@/components/proto/steward-avatar";
import { HouseFinance, HouseHistory } from "./house-finance";

// Leaflet touches window on import: load the city map only in the browser.
const ProgramMap = dynamic(() => import("@/app/give/_components/program-map").then((m) => m.ProgramMap), { ssr: false });

// Public page of a house of worship, laid out like a community chapter page (gdg.community.dev): the name and
// place, a row of round contact links, one call to action on a grey band, a section menu, then flat sections:
// About, location (map), running programs, finished programs, stewards, photos, house history. Two tabs: Program (the
// program a link points to, with Donate) and About (all of the above); the URL hashes stay #keuangan and #profil.

type Tab = "profil" | "keuangan";

// The open tab lives in the URL hash (#keuangan), so it can be shared and the back button returns to the profile.
const onHash = (cb: () => void) => {
  window.addEventListener("hashchange", cb);
  return () => window.removeEventListener("hashchange", cb);
};
const hashTab = (): Tab => (window.location.hash === "#keuangan" ? "keuangan" : "profil");
const openTab = (next: Tab) => {
  window.location.hash = next;
};

/** Simple round glyphs for the contact row (24px grid, stroked). */
const GLYPH: Record<HouseLinkKey, ReactNode> = {
  maps: <path d="M12 21s-6-5.6-6-11a6 6 0 0 1 12 0c0 5.4-6 11-6 11Zm0-8.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z" />,
  whatsapp: <path d="M4 20l1.3-3.9A8 8 0 1 1 8 18.8L4 20Zm5-11.5c0 3.5 3 6.5 6.5 6.5l1-1.5-2-1-1 1c-1.2-.5-2.5-1.8-3-3l1-1-1-2L9 8.5Z" />,
  phone: <path d="M6.5 3.5h3l1.5 4-2 1.5a10 10 0 0 0 6 6l1.5-2 4 1.5v3a2 2 0 0 1-2 2A16 16 0 0 1 4.5 5.5a2 2 0 0 1 2-2Z" />,
  email: <path d="M3.5 6.5h17v11h-17zM3.5 7l8.5 6.5L20.5 7" />,
  website: <path d="M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm-9 9h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3Z" />,
  instagram: <path d="M7.5 3.5h9a4 4 0 0 1 4 4v9a4 4 0 0 1-4 4h-9a4 4 0 0 1-4-4v-9a4 4 0 0 1 4-4Zm4.5 5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7Zm5-1.6v.2" />,
  facebook: <path d="M14 21v-8h3l.5-3.5H14V7.8c0-1 .4-1.8 1.8-1.8h1.8V3a24 24 0 0 0-2.6-.1c-2.6 0-4.3 1.6-4.3 4.4v2.2H7.8V13h2.9v8" />,
  youtube: <path d="M3.5 8.2c.2-1.6 1.3-2.6 2.9-2.7C8 5.4 10 5.3 12 5.3s4 .1 5.6.2c1.6.1 2.7 1.1 2.9 2.7.2 1.3.2 2.5.2 3.8s0 2.5-.2 3.8c-.2 1.6-1.3 2.6-2.9 2.7-1.6.1-3.6.2-5.6.2s-4-.1-5.6-.2c-1.6-.1-2.7-1.1-2.9-2.7C3.3 14.5 3.3 13.3 3.3 12s0-2.5.2-3.8ZM10 9v6l5-3-5-3Z" />,
  tiktok: <path d="M13.5 3.5v11.2a3.2 3.2 0 1 1-3.2-3.2M13.5 3.5c.4 2.6 2.2 4.3 4.8 4.5" />,
};
const CONTACTS: [HouseLinkKey, string, string][] = [
  ["maps", "Location", "Lokasi"],
  ["whatsapp", "WhatsApp", "WhatsApp"],
  ["phone", "Phone", "Telepon"],
  ["email", "Email", "Email"],
  ["website", "Website", "Website"],
  ["instagram", "Instagram", "Instagram"],
  ["facebook", "Facebook", "Facebook"],
  ["youtube", "YouTube", "YouTube"],
  ["tiktok", "TikTok", "TikTok"],
];

const done = (p: DashProgram) => p.stages.length > 0 && p.stages.every((s) => s.status === "released");

/** A program as a round card, like the event cards: picture, date, state, title, amount. */
function ProgramCard({ p, house, t, locale }: { p: DashProgram; house: string; t: T; locale: string }) {
  const href = houseProgramHref(house, p.id);
  const pct = p.totalUsdc ? Math.min(100, Math.round((p.raisedUsdc / p.totalUsdc) * 100)) : 0;
  const released = p.stages.filter((s) => s.status === "released").length;
  return (
    <li className="hp-card">
      <Link className="hp-card-img" href={href} aria-hidden="true" tabIndex={-1}>
        <Ring />
      </Link>
      <p className="hp-card-date">{fmtDate(p.createdAt, locale)}</p>
      <p className="hp-card-state">
        {done(p)
          ? t("All stages released", "Semua tahap cair")
          : t(`${pct}% raised · ${released} of ${p.stages.length} released`, `${pct}% terkumpul · ${released} dari ${p.stages.length} cair`)}
      </p>
      <Link className="hp-card-title" href={href}>
        {p.name}
      </Link>
      <p className="hp-card-place">
        {formatFiat(p.totalUsdc ? (p.raisedUsdc * p.targetFiat) / p.totalUsdc : 0, p.currency)} {t("of", "dari")} {formatFiat(p.targetFiat, p.currency)}
      </p>
    </li>
  );
}

function ProgramGrid({ list, house, empty, t, locale }: { list: DashProgram[]; house: string; empty: string; t: T; locale: string }) {
  const [shown, setShown] = useState(4);
  if (!list.length) return <p className="hp-empty">{empty}</p>;
  return (
    <>
      <ul className="hp-grid">
        {list.slice(0, shown).map((p) => (
          <ProgramCard key={p.id} p={p} house={house} t={t} locale={locale} />
        ))}
      </ul>
      {list.length > shown && (
        <p className="hp-center">
          <button className="btn btn-primary" type="button" onClick={() => setShown(shown + 4)}>
            {t("Load more", "Muat lagi")}
          </button>
        </p>
      )}
    </>
  );
}

export function HousePublic({ house }: { house: HouseView }) {
  const { t, locale } = useLang();
  const profile = useDonorProfile();
  const tab = useSyncExternalStore(onHash, hashTab, () => "profil" as Tab);
  // Arriving from a link inside the app (a card's "Details", a program link to #keuangan), the router sets the URL
  // with pushState, which fires no hashchange: read the hash again whenever the route's query changes.
  const search = useSearchParams().toString();
  useEffect(() => {
    window.dispatchEvent(new HashChangeEvent("hashchange"));
  }, [search]);
  const go = (next: Tab) => {
    if (next !== tab) openTab(next);
  };
  const [copied, setCopied] = useState(false);
  const p = house.profile;
  const f = faith(house.worshipType);
  const country = countryOf(house.country);
  const programs = buildDashboard(house.views).programs;
  const running = programs.filter((x) => !done(x));
  const finished = programs.filter(done);
  const donations = programs.reduce((s, x) => s + x.donations, 0);
  // In the house's currency, at each program's target rate (as on the program and its cards).
  const raisedText = formatFiat(
    programs.reduce((s, x) => s + (x.totalUsdc ? (x.raisedUsdc * x.targetFiat) / x.totalUsdc : 0), 0),
    programs[0]?.currency ?? "IDR",
  );
  const links = p?.links ?? {};
  const mapHref = houseMapHref(links, p?.address ?? "", house.city);
  const contacts = CONTACTS.filter(([k]) => (k === "maps" ? mapHref : links[k]));
  const photos = house.views.flatMap((v) => v.stages.flatMap((s) => s.report?.photos ?? []));
  const ids = programs.map((x) => x.id);
  const following = ids.length > 0 && ids.every((x) => profile.follows.includes(x));
  const follow = () =>
    saveProfile({ follows: following ? profile.follows.filter((x) => !ids.includes(x)) : [...new Set([...profile.follows, ...ids])] });
  const editor = p ? house.stewards.indexOf(p.updatedBy) : -1;

  // Phones: swipe sideways on the content to switch tabs.
  const touch = useRef<{ x: number; y: number } | null>(null);
  const onTouchStart = (e: TouchEvent) => {
    touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
  };
  const onTouchEnd = (e: TouchEvent) => {
    const start = touch.current;
    touch.current = null;
    if (!start) return;
    const dx = e.changedTouches[0].clientX - start.x;
    const dy = e.changedTouches[0].clientY - start.y;
    if (Math.abs(dx) < 70 || Math.abs(dy) > 50) return;
    go(dx < 0 ? "keuangan" : "profil");
  };
  const onTabKey = (e: KeyboardEvent) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    const next = tab === "profil" ? "keuangan" : "profil";
    go(next);
    document.getElementById(`tab-${next}`)?.focus();
  };
  const jump = (id: string) => {
    if (tab !== "profil") openTab("profil");
    requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" }));
  };

  return (
    <div className="hp">
      {p?.photo && (
        <button type="button" className="house-cover" onClick={() => openDocs([{ url: p.photo!.url, name: house.name }], 0)} aria-label={t("Open the photo", "Buka foto")}>
          {/* eslint-disable-next-line @next/next/no-img-element -- steward upload from storage */}
          <img src={p.photo.url} alt={house.name} />
        </button>
      )}

      <header className="hp-head">
        <h1>
          {house.name} - {townShort(house.city)}, {country ? t(country.name.en, country.name.id) : house.country}
        </h1>
        <p className="hp-meta">
          {f.label} · {t(`${donations} donations`, `${donations} donasi`)} · {t(`${raisedText} raised`, `${raisedText} terkumpul`)}
        </p>
        {p?.address && <p className="hp-address">{p.address}</p>}
        {contacts.length > 0 && (
          <ul className="hp-social">
            {contacts.map(([k, en, id]) => {
              const href = k === "maps" ? mapHref! : houseLinkHref(k, links[k]!);
              const external = k !== "phone" && k !== "email";
              return (
                <li key={k}>
                  <a href={href} aria-label={t(en, id)} title={t(en, id)} {...(external ? { target: "_blank", rel: "noreferrer" } : {})}>
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                      {GLYPH[k]}
                    </svg>
                  </a>
                </li>
              );
            })}
          </ul>
        )}
      </header>

      {/* Follow and Share for the whole house belong to About; the Program tab has its own, for the program. */}
      {tab === "profil" && (
        <div className="hp-band">
          <button className="btn btn-primary" type="button" onClick={follow} aria-pressed={following}>
            {following ? t("Following", "Diikuti") : t("Follow", "Ikuti")}
          </button>
          <button
            className="btn btn-quiet"
            type="button"
            onClick={() => navigator.clipboard.writeText(window.location.href.split("#")[0]).then(() => setCopied(true), () => setCopied(false))}
          >
            {copied ? t("Link copied", "Tautan tersalin") : t("Share", "Bagikan")}
          </button>
        </div>
      )}

      <nav className="hp-nav" aria-label={t("On this page", "Di halaman ini")}>
        <div className="house-tabs" role="tablist" aria-label={t("House of worship", "Rumah ibadah")} onKeyDown={onTabKey}>
          {(
            [
              ["keuangan", "Program", "Program"],
              ["profil", "About", "Tentang"],
            ] as [Tab, string, string][]
          ).map(([k, en, id]) => (
            <button
              key={k}
              id={`tab-${k}`}
              type="button"
              role="tab"
              aria-selected={tab === k}
              aria-controls={`panel-${k}`}
              tabIndex={tab === k ? 0 : -1}
              className={`house-tab${tab === k ? " is-on" : ""}`}
              onClick={() => go(k)}
            >
              {t(en, id)}
            </button>
          ))}
        </div>
        {tab === "profil" && (
          <ul className="hp-anchors">
            <li>
              <button type="button" onClick={() => jump("tentang")}>
                {t("About", "Tentang")}
              </button>
            </li>
            <li>
              <button type="button" onClick={() => jump("lokasi")}>
                {t("Location", "Lokasi")}
              </button>
            </li>
            <li>
              <button type="button" onClick={() => jump("berjalan")}>
                {t("Running programs", "Program berjalan")}
              </button>
            </li>
            <li>
              <button type="button" onClick={() => jump("selesai")}>
                {t("Finished programs", "Program selesai")}
              </button>
            </li>
            <li>
              <button type="button" onClick={() => jump("pengurus")}>
                {t("Stewards", "Pengurus")}
              </button>
            </li>
            <li>
              <button type="button" onClick={() => jump("riwayat")}>
                {t("History", "Riwayat")}
              </button>
            </li>
            {photos.length > 0 && (
              <li>
                <button type="button" onClick={() => jump("foto")}>
                  {t("Photos", "Foto")}
                </button>
              </li>
            )}
          </ul>
        )}
      </nav>

      <div className="house-panel" role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`} onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
        {tab === "keuangan" ? (
          <HouseFinance house={house} onHistory={() => jump("riwayat")} />
        ) : (
          <>
            <section className="hp-sec" id="tentang">
              <h2>{t("About", "Tentang")}</h2>
              {p?.about ? (
                <p className="house-about">{p.about}</p>
              ) : (
                <p className="hp-empty">{t("The stewards have not written about this house of worship yet.", "Pengurus belum menulis tentang rumah ibadah ini.")}</p>
              )}
            </section>

            <section className="hp-sec" id="lokasi">
              <h2>{t("Location", "Lokasi")}</h2>
              <div className="hp-map">
                {p?.address ? (
                  <iframe
                    title={t(`Map of ${house.name}`, `Peta ${house.name}`)}
                    src={`https://www.google.com/maps?q=${encodeURIComponent(`${p.address}, ${house.city}`)}&output=embed`}
                    loading="lazy"
                    referrerPolicy="no-referrer-when-downgrade"
                  />
                ) : (
                  <ProgramMap programs={programs} home={null} t={t} />
                )}
              </div>
              <p className="hp-address-line">
                <Icon name="pin" />
                <span>{p?.address ? `${p.address}, ${house.city}` : t(`${house.city} (the stewards have not added the address)`, `${house.city} (pengurus belum menambahkan alamat)`)}</span>
                {mapHref && (
                  <a className="btn btn-quiet btn-sm" href={mapHref} target="_blank" rel="noreferrer">
                    {t("Open in maps", "Buka di peta")}
                  </a>
                )}
              </p>
            </section>

            <section className="hp-sec" id="berjalan">
              <h2>{t("Running programs", "Program berjalan")}</h2>
              <ProgramGrid
                list={running}
                house={house.id}
                empty={t("There are no running programs. Please check again soon.", "Belum ada program yang berjalan. Cek lagi nanti.")}
                t={t}
                locale={locale}
              />
            </section>

            <section className="hp-sec" id="selesai">
              <h2>{t("Finished programs", "Program selesai")}</h2>
              <ProgramGrid list={finished} house={house.id} empty={t("No program has finished yet.", "Belum ada program yang selesai.")} t={t} locale={locale} />
            </section>

            <section className="hp-sec" id="pengurus">
              <h2>{t("Stewards", "Pengurus")}</h2>
              <ul className="hp-grid hp-people">
                {house.stewards.map((s, i) => (
                  <li key={s} className="hp-card">
                    <StewardAvatar address={s} size={64} className="hp-avatar-img" />
                    <p className="hp-person">{t(`Steward ${i + 1}`, `Pengurus ${i + 1}`)}</p>
                    <p className="hp-role mono">{shortId(s)}</p>
                    <a className="hp-view" href={expert.account(s)} target="_blank" rel="noreferrer">
                      {t("View profile", "Lihat profil")}
                    </a>
                  </li>
                ))}
              </ul>
              <p className="hp-note">
                {t(
                  "Every program here is released stage by stage, only after 2 of these 3 stewards sign on Stellar. The app keeps their addresses, never their names.",
                  "Setiap program di sini dicairkan per tahap, hanya setelah 2 dari 3 pengurus ini menandatangani di Stellar. Aplikasi menyimpan alamat mereka, tidak pernah nama.",
                )}
                {p &&
                  ` ${t(
                    `Profile updated by Steward ${editor + 1} on ${fmtDate(p.updatedAt, locale)}.`,
                    `Profil diperbarui oleh Pengurus ${editor + 1} pada ${fmtDate(p.updatedAt, locale)}.`,
                  )}`}
              </p>
            </section>

            {photos.length > 0 && (
              <section className="hp-sec" id="foto">
                <h2>{t("Photos", "Foto")}</h2>
                <ul className="hp-photos">
                  {photos.map((ph, i) => (
                    <li key={ph.url + i}>
                      <button
                        type="button"
                        onClick={() => openDocs(photos.map((x, j) => ({ url: x.url, name: `${t("Work photo", "Foto pengerjaan")} ${j + 1}` })), i)}
                        aria-label={`${t("Work photo", "Foto pengerjaan")} ${i + 1}`}
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element -- report upload from storage */}
                        <img src={ph.url} alt="" loading="lazy" />
                      </button>
                    </li>
                  ))}
                </ul>
                <p className="hp-note">{t("From the stewards' reports after each release.", "Dari laporan pengurus setelah tiap pencairan.")}</p>
              </section>
            )}

            <section className="hp-sec" id="riwayat">
              <h2>{t("House history", "Riwayat rumah ibadah")}</h2>
              <HouseHistory house={house} />
            </section>
          </>
        )}
      </div>
    </div>
  );
}
