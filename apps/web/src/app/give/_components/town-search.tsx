"use client";

import { useState } from "react";
import { Icon } from "@/components/proto/icon";
import type { T } from "@/lib/i18n";
import { searchPlaces, type Place } from "@/lib/places";

export function TownSearch({ placeholder, onPick, t }: { placeholder: string; onPick: (p: Place) => void; t: T }) {
  const [q, setQ] = useState("");
  const [active, setActive] = useState(0);
  const matches = searchPlaces(q);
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
        }}
      />
      <ul className="town-list" id="town-list" role="listbox" hidden={q.trim().length < 2}>
        {matches.length ? (
          matches.map((p, i) => (
            <li key={p.name} role="option" aria-selected={i === active}>
              <button type="button" onClick={() => choose(p)}>
                <b>{p.name}</b>
                <span>{p.province}</span>
              </button>
            </li>
          ))
        ) : (
          <li className="town-none">{t("No town found. Try the regency name.", "Kota tidak ditemukan. Coba nama kabupatennya.")}</li>
        )}
      </ul>
    </div>
  );
}
