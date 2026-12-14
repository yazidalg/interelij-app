import type { NextRequest } from "next/server";
import { countryOf } from "@/lib/asean";
import type { Place } from "@/lib/places";

// Town search: every city and regency of one ASEAN country (`?country=MY`, Indonesia by default), from Photon
// (OpenStreetMap's search-as-you-type API, komoot.io), restricted to that country's box and country code and to
// cities, towns and regencies (no villages). Results carry coordinates, so the map and distances work for any town.
// Cached in memory per country and query; failures return [].

const KEEP = new Set(["city", "town", "county", "municipality"]);
const cache = new Map<string, Place[]>();

type Feature = {
  geometry: { coordinates: [number, number] };
  properties: { name?: string; state?: string; countrycode?: string; osm_key?: string; osm_value?: string; type?: string };
};

export async function GET(request: NextRequest) {
  const q = (request.nextUrl.searchParams.get("q") ?? "").trim().slice(0, 40);
  const country = countryOf((request.nextUrl.searchParams.get("country") ?? "ID").toUpperCase());
  if (!country) return Response.json({ error: "Unknown country" }, { status: 400 });
  if (q.length < 2) return Response.json({ places: [] });
  const key = `${country.code}|${q.toLowerCase()}`;
  const hit = cache.get(key);
  if (hit) return Response.json({ places: hit });

  let places: Place[] = [];
  try {
    const url = `https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&limit=20&bbox=${country.bbox.join(",")}&layer=city&layer=county`;
    const res = await fetch(url, { signal: AbortSignal.timeout(4000), headers: { "user-agent": "interelij-app (Stellar hackathon)" } });
    if (res.ok) {
      const { features } = (await res.json()) as { features: Feature[] };
      const seen = new Set<string>();
      places = features
        .filter(({ properties: p }) => p.countrycode === country.code && p.name && (KEEP.has(p.osm_value ?? "") || (p.osm_key === "boundary" && p.type === "county")))
        .map(({ properties: p, geometry }) => ({ name: p.name!, province: p.state ?? "", country: country.code, lng: geometry.coordinates[0], lat: geometry.coordinates[1] }))
        .filter((p) => {
          const id = `${p.name}|${p.province}`.toLowerCase();
          return seen.has(id) ? false : (seen.add(id), true);
        })
        .slice(0, 10);
    }
  } catch (e) {
    console.error("town search failed", e);
    return Response.json({ places: [] });
  }
  if (cache.size > 500) cache.clear();
  cache.set(key, places);
  return Response.json({ places }, { headers: { "cache-control": "public, max-age=86400" } });
}
