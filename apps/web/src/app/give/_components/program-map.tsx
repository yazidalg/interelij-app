"use client";

import "leaflet/dist/leaflet.css";
import { useEffect, useRef } from "react";
import type { Map as LMap, Marker } from "leaflet";
import type { DashProgram } from "@/lib/dashboard";
import type { T } from "@/lib/i18n";
import { faith } from "@/lib/program";
import { PLACES, km, placeOf, type Place } from "@/lib/places";
import { pctOf } from "./program-row";

/** Southeast Asia, from Myanmar to the Philippines and Indonesia, when there is no home town to centre on. */
const ASEAN_VIEW: [number, number] = [8, 110];

// Map with a pin per program (OpenStreetMap tiles, as in the prototype). Programs store only a city name, so the
// pin sits at that city's centre; programs in a city that is not in the list are left off the map, not guessed.

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export function located(programs: DashProgram[]) {
  return programs.flatMap((p, i) => {
    const at = placeOf(p.city, p.country);
    // Spread programs in the same city a little so every pin stays clickable.
    return at ? [{ p, lat: at.lat + ((i % 3) - 1) * 0.012, lng: at.lng + ((Math.floor(i / 3) % 3) - 1) * 0.012 }] : [];
  });
}

export function ProgramMap({
  programs,
  home,
  onPick,
  hot,
  t,
}: {
  programs: DashProgram[];
  home: Place | null;
  /** When set, tapping the map picks the nearest listed town as the home town. */
  onPick?: (place: Place) => void;
  /** Program id to highlight (hovered card). */
  hot?: string | null;
  t: T;
}) {
  const el = useRef<HTMLDivElement>(null);
  const mapRef = useRef<LMap | null>(null);
  const pins = useRef<Record<string, Marker>>({});
  const pick = useRef(onPick);
  useEffect(() => {
    pick.current = onPick;
  });

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const L = (await import("leaflet")).default;
      if (cancelled || !el.current) return;
      mapRef.current?.remove();
      const map = L.map(el.current, { zoomControl: true, scrollWheelZoom: false }).setView(home ? [home.lat, home.lng] : ASEAN_VIEW, home ? 10 : 4);
      mapRef.current = map;
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
        attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      }).addTo(map);
      const spots = located(programs);
      pins.current = {};
      for (const { p, lat, lng } of spots) {
        const icon = L.divIcon({ className: "ppin-wrap", html: `<span class="ppin">${pctOf(p)}%</span>`, iconSize: undefined });
        const m = L.marker([lat, lng], { icon, title: p.name, riseOnHover: true }).addTo(map);
        m.bindTooltip(`${esc(p.name)} · ${esc(faith(p.worshipType).label)}`, { direction: "top", offset: [0, -14] });
        m.on("click", () => {
          const card = document.querySelector<HTMLElement>(`[data-pid="${p.id}"]`);
          card?.scrollIntoView({ behavior: "smooth", block: "center" });
          card?.focus({ preventScroll: true });
        });
        pins.current[p.id] = m;
      }
      if (home) L.circle([home.lat, home.lng], { radius: 6000, color: "#06525c", weight: 1, dashArray: "4 4", fillColor: "#06525c", fillOpacity: 0.05 }).addTo(map);
      if (spots.length > 1) map.fitBounds(spots.map((s) => [s.lat, s.lng] as [number, number]), { padding: [60, 60], maxZoom: 13 });
      else if (spots.length === 1) map.setView([spots[0].lat, spots[0].lng], 13);
      map.on("click", (e) => {
        if (!pick.current) return;
        const near = PLACES.map((p) => ({ p, d: km(p, { lat: e.latlng.lat, lng: e.latlng.lng }) })).sort((a, b) => a.d - b.d)[0];
        if (near && near.d < 80) pick.current(near.p);
      });
      setTimeout(() => map.invalidateSize(), 60);
    })();
    return () => {
      cancelled = true;
      mapRef.current?.remove();
      mapRef.current = null;
    };
  }, [programs, home]);

  useEffect(() => {
    for (const [id, m] of Object.entries(pins.current)) m.getElement()?.querySelector(".ppin")?.classList.toggle("is-on", id === hot);
  }, [hot]);

  return <div className="map-box" ref={el} role="region" aria-label={t("Map of programs", "Peta program")} />;
}
