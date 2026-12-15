import type { CountryCode } from "./asean";

// Places for the donor app: Indonesian regencies and cities from the team prototype (dashboard/app.js and seed.js),
// plus the capital and major cities of the other ASEAN countries (approximate centres), for picking a home town and
// a program's city; and the cities where the diaspora works, for the "bridge home". Programs only store a city name
// and a country, so a program is placed on the map at its city centre when the name matches.

/** `province` is the first-level region (state, province, region) the town is in. */
export type Place = { name: string; province: string; country: CountryCode; lat: number; lng: number };

type Row = readonly [name: string, province: string, lat: number, lng: number];
const rows = (country: CountryCode, list: readonly Row[]): Place[] =>
  list.map(([name, province, lat, lng]) => ({ name, province, country, lat, lng }));

export const PLACES: Place[] = [
  ...rows("ID", [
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
  ]),
  ...rows("MY", [
    ["Kuala Lumpur", "Wilayah Persekutuan", 3.139, 101.687],
    ["Shah Alam", "Selangor", 3.073, 101.519],
    ["George Town", "Pulau Pinang", 5.414, 100.329],
    ["Ipoh", "Perak", 4.598, 101.09],
    ["Johor Bahru", "Johor", 1.493, 103.741],
    ["Melaka", "Melaka", 2.19, 102.25],
    ["Kota Bharu", "Kelantan", 6.125, 102.238],
    ["Kuching", "Sarawak", 1.554, 110.359],
    ["Kota Kinabalu", "Sabah", 5.98, 116.074],
    ["Sandakan", "Sabah", 5.839, 118.117],
    ["Tawau", "Sabah", 4.245, 117.891],
  ]),
  ...rows("SG", [["Singapore", "Singapore", 1.352, 103.82]]),
  ...rows("PH", [
    ["Manila", "Metro Manila", 14.599, 120.984],
    ["Quezon City", "Metro Manila", 14.676, 121.044],
    ["Baguio", "Benguet", 16.402, 120.596],
    ["Iloilo City", "Iloilo", 10.72, 122.562],
    ["Cebu City", "Cebu", 10.316, 123.885],
    ["Cagayan de Oro", "Misamis Oriental", 8.454, 124.632],
    ["Davao City", "Davao del Sur", 7.191, 125.455],
    ["Zamboanga City", "Zamboanga del Sur", 6.921, 122.079],
  ]),
  ...rows("TH", [
    ["Bangkok", "Bangkok", 13.756, 100.502],
    ["Chiang Mai", "Chiang Mai", 18.788, 98.985],
    ["Nakhon Ratchasima", "Nakhon Ratchasima", 14.98, 102.098],
    ["Khon Kaen", "Khon Kaen", 16.432, 102.824],
    ["Udon Thani", "Udon Thani", 17.416, 102.787],
    ["Phuket", "Phuket", 7.88, 98.392],
    ["Hat Yai", "Songkhla", 7.009, 100.475],
    ["Pattani", "Pattani", 6.87, 101.25],
  ]),
  ...rows("VN", [
    ["Hà Nội", "Hà Nội", 21.029, 105.854],
    ["Hải Phòng", "Hải Phòng", 20.845, 106.688],
    ["Huế", "Thừa Thiên Huế", 16.464, 107.591],
    ["Đà Nẵng", "Đà Nẵng", 16.054, 108.202],
    ["Nha Trang", "Khánh Hòa", 12.239, 109.197],
    ["Thành phố Hồ Chí Minh", "Thành phố Hồ Chí Minh", 10.823, 106.63],
    ["Cần Thơ", "Cần Thơ", 10.045, 105.747],
  ]),
  ...rows("BN", [
    ["Bandar Seri Begawan", "Brunei-Muara", 4.903, 114.94],
    ["Tutong", "Tutong", 4.803, 114.649],
    ["Kuala Belait", "Belait", 4.583, 114.231],
  ]),
  ...rows("KH", [
    ["Phnom Penh", "Phnom Penh", 11.556, 104.928],
    ["Siem Reap", "Siem Reap", 13.363, 103.856],
    ["Battambang", "Battambang", 13.096, 103.202],
    ["Kampong Cham", "Kampong Cham", 11.993, 105.464],
    ["Sihanoukville", "Preah Sihanouk", 10.609, 103.53],
  ]),
  ...rows("LA", [
    ["Vientiane", "Vientiane Prefecture", 17.976, 102.633],
    ["Luang Prabang", "Luang Prabang", 19.886, 102.135],
    ["Savannakhet", "Savannakhet", 16.556, 104.75],
    ["Pakse", "Champasak", 15.12, 105.799],
  ]),
  ...rows("MM", [
    ["Naypyidaw", "Naypyidaw Union Territory", 19.763, 96.079],
    ["Yangon", "Yangon", 16.841, 96.174],
    ["Mandalay", "Mandalay", 21.959, 96.089],
    ["Bago", "Bago", 17.335, 96.481],
    ["Mawlamyine", "Mon", 16.491, 97.628],
    ["Taunggyi", "Shan", 20.789, 97.038],
  ]),
];

/** The built-in towns of one country. */
export const placesIn = (country: CountryCode): Place[] => PLACES.filter((p) => p.country === country);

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

/**
 * Countries a donor can say they live in (the profile's "Living in" list). Only the code is sent with a donation,
 * and only aggregate totals per country are ever shown. lat/lng: where the globe draws the country's arc from.
 */
export const DONOR_COUNTRIES = {
  MY: { en: "Malaysia", id: "Malaysia", lat: 3.14, lng: 101.69 },
  BN: { en: "Brunei", id: "Brunei", lat: 4.9031, lng: 114.9398 },
  SG: { en: "Singapore", id: "Singapura", lat: 1.35, lng: 103.82 },
  TW: { en: "Taiwan", id: "Taiwan", lat: 25.03, lng: 121.56 },
  HK: { en: "Hong Kong", id: "Hong Kong", lat: 22.32, lng: 114.17 },
  KR: { en: "South Korea", id: "Korea Selatan", lat: 37.57, lng: 126.98 },
  SA: { en: "Saudi Arabia", id: "Arab Saudi", lat: 24.71, lng: 46.68 },
  AE: { en: "United Arab Emirates", id: "Uni Emirat Arab", lat: 25.2, lng: 55.27 },
} as const;
export type DonorCountry = keyof typeof DONOR_COUNTRIES;
export const isDonorCountry = (c: unknown): c is DonorCountry => typeof c === "string" && Object.hasOwn(DONOR_COUNTRIES, c);

/** Country code of a "Living in" city from DIASPORA, or null. */
export function donorCountryOf(livingIn: string): DonorCountry | null {
  const d = DIASPORA.find((x) => x.name === livingIn);
  if (!d) return null;
  const hit = (Object.keys(DONOR_COUNTRIES) as DonorCountry[]).find((k) => DONOR_COUNTRIES[k].en === d.country);
  return hit ?? null;
}

/** "Kota Tarakan" and "Kabupaten Bone" read as "Tarakan" and "Bone". Malaysia's Kota Kinabalu and Kota Bharu keep "Kota". */
export const townShort = (n: string) => String(n || "").replace(/^(Kota|Kabupaten)\s+(?!(Kinabalu|Bharu)\b)/i, "").trim();

/** Lower case without accents, so "Đà Nẵng", "Da Nang" and "da nang" compare equal. Đ has no decomposition. */
export const fold = (s: string) =>
  s.normalize("NFD").replace(/\p{M}/gu, "").replace(/đ/gi, "d").toLowerCase();

const norm = (s: string) => fold(townShort(s)).replace(/[^a-z0-9]/g, "");

/** The place a program city name refers to, if it is in the list; only that country's towns when it is given. */
export function placeOf(city: string, country?: string): Place | null {
  const c = norm(city);
  if (!c) return null;
  const list = country ? PLACES.filter((p) => p.country === country) : PLACES;
  return list.find((p) => norm(p.name) === c) ?? list.find((p) => c.includes(norm(p.name)) || norm(p.name).includes(c)) ?? null;
}

/** Lower case without accents, no "Kota"/"Kabupaten", letters, digits and spaces only: what town matching compares. */
const plain = (s: string) => fold(townShort(s)).replace(/[^a-z0-9 ]/g, "").replace(/\s+/g, " ").trim();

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
  if (n.includes(s) || `${n} ${plain(p.province)}`.includes(s)) return 2 + n.length / 100;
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
      const id = `${plain(p.name)}|${plain(p.province)}|${p.country}`;
      return seen.has(id) ? false : (seen.add(id), true);
    })
    .slice(0, limit);
}

/** Built-in suggestions, from one country's towns when it is given. */
export const searchPlaces = (q: string, country?: CountryCode): Place[] => rankPlaces(q, country ? placesIn(country) : PLACES, 6);

/** Great-circle distance in km. */
export function km(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const r = Math.PI / 180;
  const h = Math.sin(((b.lat - a.lat) * r) / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(((b.lng - a.lng) * r) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}
