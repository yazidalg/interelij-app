"use client";

import { useEffect, useState } from "react";
import { Icon } from "@/components/proto/icon";
import type { T } from "@/lib/i18n";
import { PLACES, rankPlaces, searchPlaces, townShort, type Place } from "@/lib/places";

// Search-as-you-type for a home town: the built-in towns answer instantly, then every Indonesian city and regency
// from /api/places (OpenStreetMap) joins in. Ranked like search suggestions: starts with what you typed first,
// then a word that starts with it, then contains it, then close spellings.

function useTownSuggestions(q: string): { list: Place[]; loading: boolean } {
  const [remote, setRemote] = useState<{ q: string; places: Place[] }>({ q: "", places: [] });
  const s = q.trim();
  useEffect(() => {
    if (s.length < 2) return;
    let live = true;
    const id = setTimeout(() => {
      fetch(`/api/places?q=${encodeURIComponent(s)}`)
        .then((r) => (r.ok ? r.json() : { places: [] }))
        .then((j: { places: Place[] }) => live && setRemote({ q: s, places: j.places }))
        .catch(() => live && setRemote({ q: s, places: [] }));
    }, 250);
    return () => {
      live = false;
      clearTimeout(id);
    };
  }, [s]);
  if (s.length < 2) return { list: [], loading: false };
  const fresh = remote.q === s;
  return { list: fresh ? rankPlaces(s, [...PLACES, ...remote.places]) : searchPlaces(s), loading: !fresh };
}

/** The typed part in bold where the name starts with it, as search boxes do. */
function Name({ name, q }: { name: string; q: string }) {
  const short = townShort(name);
  const prefix = name.slice(0, name.length - short.length);
  const n = q.trim().length;
  return short.toLowerCase().startsWith(q.trim().toLowerCase()) ? (
    <span>
      {prefix}
      <b>{short.slice(0, n)}</b>
      {short.slice(n)}
    </span>
  ) : (
    <span>{name}</span>
  );
}

export function TownSearch({ placeholder, onPick, t }: { placeholder: string; onPick: (p: Place) => void; t: T }) {
  const [q, setQ] = useState("");
  const [active, setActive] = useState(0);
  const { list: matches, loading } = useTownSuggestions(q);
  const choose = (p: Place) => {
    onPick(p);
    setQ("");
  };
  return (
    <div className="town-search rise" role="combobox" aria-controls="town-list" aria-expanded={q.trim().length >= 2} aria-haspopup="listbox">
      <Icon name="search" />
      <label className="sr" htmlFor="town">
        {t("Search your town", "Cari kotamu")}
      </label>
      <input
        id="town"
        type="search"
        autoComplete="off"
        placeholder={placeholder}
        aria-controls="town-list"
        aria-autocomplete="list"
        value={q}
        // On phones the search sits at the bottom of a tall hero, so its suggestions would open below the fold
        // and under the sticky header once scrolled: bring it near the top while typing.
        onFocus={(e) => {
          if (window.matchMedia("(max-width: 760px)").matches) e.currentTarget.scrollIntoView({ block: "start", behavior: "smooth" });
        }}
        onChange={(e) => {
          setQ(e.target.value);
          setActive(0);
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") setActive((a) => Math.min(a + 1, matches.length - 1));
          if (e.key === "ArrowUp") setActive((a) => Math.max(a - 1, 0));
          if (e.key === "Enter" && matches[active]) {
            e.preventDefault();
            choose(matches[active]);
          }
          if (e.key === "Escape") setQ("");
        }}
      />
      <ul className="town-list" id="town-list" role="listbox" hidden={q.trim().length < 2}>
        {matches.map((p, i) => (
          <li key={`${p.name}|${p.province}`} role="option" aria-selected={i === active}>
            <button type="button" onClick={() => choose(p)} onMouseEnter={() => setActive(i)}>
              <Name name={p.name} q={q} />
              <span>{p.province}</span>
            </button>
          </li>
        ))}
        {!matches.length && !loading && <li className="town-none">{t("No town found. Try the regency name.", "Kota tidak ditemukan. Coba nama kabupatennya.")}</li>}
        {loading && <li className="town-none">{t("Searching every town in Indonesia…", "Mencari di semua kota di Indonesia…")}</li>}
      </ul>
    </div>
  );
}
