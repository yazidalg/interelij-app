// Places for the donor app, from the team prototype (dashboard/app.js and seed.js): Indonesian regencies and cities
// (approximate centres) for picking a home town, and the cities where the diaspora works, for the "bridge home".
// Programs only store a city name, so a program is placed on the map at its city centre when the name matches.

export type Place = { name: string; province: string; lat: number; lng: number };

export const PLACES: Place[] = (
  [
    ["Kota Tarakan", "Kalimantan Utara", 3.3, 117.633],
    ["Tanjung Selor", "Kalimantan Utara", 2.837, 117.367],
    ["Nunukan", "Kalimantan Utara", 4.136, 117.667],
    ["Malinau", "Kalimantan Utara", 3.585, 116.65],
    ["Kota Samarinda", "Kalimantan Timur", -0.502, 117.153],
    ["Kota Balikpapan", "Kalimantan Timur", -1.265, 116.831],
    ["Kota Banjarmasin", "Kalimantan Selatan", -3.319, 114.59],
    ["Kota Pontianak", "Kalimantan Barat", -0.026, 109.342],
    ["Kota Palangka Raya", "Kalimantan Tengah", -2.21, 113.92],
    ["Kota Makassar", "Sulawesi Selatan", -5.147, 119.432],
    ["Kota Manado", "Sulawesi Utara", 1.474, 124.842],
    ["Kabupaten Toraja Utara", "Sulawesi Selatan", -2.97, 119.9],
    ["Kota Palu", "Sulawesi Tengah", -0.899, 119.87],
    ["Kota Kendari", "Sulawesi Tenggara", -3.997, 122.513],
    ["Kabupaten Bone", "Sulawesi Selatan", -4.54, 120.33],
    ["Kabupaten Lombok Timur", "Nusa Tenggara Barat", -8.65, 116.53],
    ["Kota Mataram", "Nusa Tenggara Barat", -8.583, 116.117],
    ["Kota Kupang", "Nusa Tenggara Timur", -10.178, 123.607],
    ["Kota Denpasar", "Bali", -8.65, 115.217],
    ["Kabupaten Buleleng", "Bali", -8.112, 115.088],
    ["Kabupaten Cilacap", "Jawa Tengah", -7.727, 109.009],
    ["Kabupaten Indramayu", "Jawa Barat", -6.327, 108.32],
    ["Kabupaten Cirebon", "Jawa Barat", -6.76, 108.48],
    ["Kabupaten Kendal", "Jawa Tengah", -6.92, 110.2],
    ["Kabupaten Ponorogo", "Jawa Timur", -7.865, 111.462],
    ["Kabupaten Blitar", "Jawa Timur", -8.1, 112.16],
    ["Kabupaten Banyuwangi", "Jawa Timur", -8.219, 114.369],
    ["Kota Surabaya", "Jawa Timur", -7.257, 112.752],
    ["Kota Semarang", "Jawa Tengah", -6.967, 110.417],
    ["Kota Yogyakarta", "DI Yogyakarta", -7.797, 110.37],
    ["Kota Bandung", "Jawa Barat", -6.917, 107.619],
    ["Jakarta", "DKI Jakarta", -6.2, 106.817],
    ["Kota Medan", "Sumatera Utara", 3.595, 98.672],
    ["Kabupaten Samosir", "Sumatera Utara", 2.64, 98.8],
    ["Kota Padang", "Sumatera Barat", -0.95, 100.353],
    ["Kota Pekanbaru", "Riau", 0.507, 101.448],
    ["Kota Batam", "Kepulauan Riau", 1.045, 104.031],
    ["Kota Palembang", "Sumatera Selatan", -2.976, 104.775],
    ["Kota Banda Aceh", "Aceh", 5.548, 95.323],
    ["Kota Ambon", "Maluku", -3.695, 128.181],
    ["Kota Jayapura", "Papua", -2.533, 140.717],
    ["Kota Sorong", "Papua Barat Daya", -0.876, 131.255],
  ] as const
).map(([name, province, lat, lng]) => ({ name, province, lat, lng }));

export const DIASPORA: { name: string; country: string; lat: number; lng: number }[] = (
  [
    ["Tawau", "Malaysia", 4.2448, 117.8912],
    ["Kota Kinabalu", "Malaysia", 5.9804, 116.0735],
    ["Sandakan", "Malaysia", 5.8394, 118.1172],
    ["Kuala Lumpur", "Malaysia", 3.14, 101.69],
    ["Bandar Seri Begawan", "Brunei", 4.9031, 114.9398],
    ["Singapore", "Singapore", 1.35, 103.82],
    ["Taipei", "Taiwan", 25.03, 121.56],
    ["Hong Kong", "Hong Kong", 22.32, 114.17],
    ["Seoul", "South Korea", 37.57, 126.98],
    ["Riyadh", "Saudi Arabia", 24.71, 46.68],
    ["Jeddah", "Saudi Arabia", 21.49, 39.19],
    ["Dubai", "United Arab Emirates", 25.2, 55.27],
  ] as const
).map(([name, country, lat, lng]) => ({ name, country, lat, lng }));

/** "Kota Tarakan" and "Kabupaten Bone" read as "Tarakan" and "Bone". */
export const townShort = (n: string) => String(n || "").replace(/^(Kota|Kabupaten)\s+/i, "").trim();

const norm = (s: string) => townShort(s).toLowerCase().replace(/[^a-z]/g, "");

/** The place a program city name refers to, if it is in the list. */
export function placeOf(city: string): Place | null {
  const c = norm(city);
  if (!c) return null;
  return PLACES.find((p) => norm(p.name) === c) ?? PLACES.find((p) => c.includes(norm(p.name)) || norm(p.name).includes(c)) ?? null;
}

/** Lower case, no "Kota"/"Kabupaten", letters and spaces only: what town matching compares. */
const plain = (s: string) => townShort(s).toLowerCase().replace(/[^a-z ]/g, "").trim();

/** Edit distance with an early exit, for tolerating a typo or two. */
function distance(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let best = i;
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      best = Math.min(best, cur[j]);
    }
    if (best > max) return max + 1;
    prev = cur;
  }
  return prev[b.length];
}

/**
 * How well a town matches what was typed, like search suggestions: name starts with it, then a word starts with it,
 * then contains it, then the start of the name is a typo away. Lower is better; null means no match.
 */
export function matchScore(q: string, p: Place): number | null {
  const s = plain(q);
  if (s.length < 2) return null;
  const n = plain(p.name);
  if (n.startsWith(s)) return 0 + n.length / 100;
  if (n.split(" ").some((w) => w.startsWith(s))) return 1 + n.length / 100;
  if (n.includes(s) || `${n} ${p.province.toLowerCase()}`.includes(s)) return 2 + n.length / 100;
  if (s.length >= 3) {
    const d = distance(s, n.slice(0, s.length), s.length >= 6 ? 2 : 1);
    if (d <= (s.length >= 6 ? 2 : 1)) return 3 + d;
  }
  return null;
}

/** Ranked suggestions from a list of places (the built-in towns, or those merged with the live search). */
export function rankPlaces(q: string, list: Place[], limit = 8): Place[] {
  const seen = new Set<string>();
  return list
    .flatMap((p) => {
      const score = matchScore(q, p);
      return score === null ? [] : [{ p, score }];
    })
    .sort((a, b) => a.score - b.score)
    .map(({ p }) => p)
    .filter((p) => {
      const id = `${plain(p.name)}|${p.province.toLowerCase()}`;
      return seen.has(id) ? false : (seen.add(id), true);
    })
    .slice(0, limit);
}

export const searchPlaces = (q: string): Place[] => rankPlaces(q, PLACES, 6);

/** Great-circle distance in km. */
export function km(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const r = Math.PI / 180;
  const h = Math.sin(((b.lat - a.lat) * r) / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(((b.lng - a.lng) * r) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}
