// A house of worship's public profile. There is no house record behind the money: a house is its board, the same
// stewards on every program (one steward account serves one house, see houseConflict). Its id is a short hash of
// the sorted steward addresses, computed the same way in the browser and on the server.

export type HousePhoto = { url: string; name: string; contentType: string; sha256: string };

/** Public contacts of the house (its office, not a steward's own), each optional. Stored normalized. */
export const HOUSE_LINKS = ["maps", "whatsapp", "phone", "email", "website", "instagram", "facebook", "youtube", "tiktok"] as const;
export type HouseLinkKey = (typeof HOUSE_LINKS)[number];
export type HouseLinks = Partial<Record<HouseLinkKey, string>>;

/** What the stewards write about their house. Faith, city and the board come from its programs and stay locked. */
export type HouseProfile = {
  id: string;
  stewards: string[];
  name: string;
  address: string;
  about: string;
  photo: HousePhoto | null;
  links: HouseLinks;
  updatedAt: string;
  updatedBy: string;
};

export const HOUSE_LIMITS = { name: 120, address: 200, about: 1500 } as const;

/** FNV-1a over a string, 32 bits, from a given offset basis. */
function fnv1a(s: string, basis: number): number {
  let h = basis >>> 0;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h;
}

/** Stable id of the house a board serves, independent of the stewards' order: "h" + 13 base-36 characters. */
export function houseId(stewards: readonly string[]): string {
  const key = [...stewards].sort().join(",");
  const hi = fnv1a(key, 0x811c9dc5);
  const lo = fnv1a(key, 0x050c5d1f);
  return "h" + hi.toString(36).padStart(7, "0") + lo.toString(36).padStart(6, "0").slice(-6);
}

export const isHouseId = (id: string) => /^h[0-9a-z]{13}$/.test(id);

const oneLine = (v: unknown) => String(v ?? "").replace(/\s+/g, " ").trim();

/** Trims and checks the editable fields. Throws RangeError with a message for the steward. */
export function cleanHouseFields(input: { name?: unknown; address?: unknown; about?: unknown }) {
  const name = oneLine(input.name);
  const address = oneLine(input.address);
  const about = String(input.about ?? "")
    .replace(/\r\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  if (name.length < 3) throw new RangeError("The name needs at least 3 characters");
  if (name.length > HOUSE_LIMITS.name) throw new RangeError(`The name can be at most ${HOUSE_LIMITS.name} characters`);
  if (address.length > HOUSE_LIMITS.address) throw new RangeError(`The address can be at most ${HOUSE_LIMITS.address} characters`);
  if (about.length > HOUSE_LIMITS.about) throw new RangeError(`The description can be at most ${HOUSE_LIMITS.about} characters`);
  return { name, address, about };
}

const SOCIAL: Partial<Record<HouseLinkKey, { host: RegExp; base: string }>> = {
  instagram: { host: /(^|\.)instagram\.com$/, base: "https://www.instagram.com/" },
  facebook: { host: /(^|\.)(facebook|fb)\.com$/, base: "https://www.facebook.com/" },
  youtube: { host: /(^|\.)(youtube\.com|youtu\.be)$/, base: "https://www.youtube.com/@" },
  tiktok: { host: /(^|\.)tiktok\.com$/, base: "https://www.tiktok.com/@" },
};
const MAPS_HOST = /(^|\.)(google\.[a-z.]+|goo\.gl|maps\.app\.goo\.gl|openstreetmap\.org|osm\.org)$/;

/** An https URL, or null. */
function httpsUrl(v: string): URL | null {
  try {
    const u = new URL(/^[a-z][a-z0-9+.-]*:/i.test(v) ? v : `https://${v}`);
    return u.protocol === "https:" || u.protocol === "http:" ? (((u.protocol = "https:"), u)) : null;
  } catch {
    return null;
  }
}

/** Phone digits in international form for Indonesia by default: "0812..." becomes "62812...". */
function phoneDigits(v: string): string | null {
  const digits = v.replace(/[^\d+]/g, "").replace(/^\+/, "");
  if (!/^\d{8,15}$/.test(digits)) return null;
  return digits.startsWith("0") ? `62${digits.slice(1)}` : digits;
}

/** Normalizes one contact. Throws RangeError naming the field when it is not usable; "" clears it. */
export function cleanHouseLink(key: HouseLinkKey, raw: unknown): string {
  const v = String(raw ?? "").trim();
  if (!v) return "";
  const bad = (what: string) => new RangeError(what);
  switch (key) {
    case "whatsapp":
    case "phone": {
      const d = phoneDigits(v);
      if (!d) throw bad(`${key === "whatsapp" ? "WhatsApp" : "Phone"} must be a phone number, like 0812 3456 7890`);
      return `+${d}`;
    }
    case "email":
      if (!/^[^\s@]{1,64}@[^\s@]+\.[a-z]{2,}$/i.test(v) || v.length > 120) throw bad("Email is not a valid address");
      return v.toLowerCase();
    case "maps": {
      const u = httpsUrl(v);
      if (!u || !MAPS_HOST.test(u.hostname)) throw bad("Location must be a Google Maps or OpenStreetMap link");
      return u.toString();
    }
    case "website": {
      const u = httpsUrl(v);
      if (!u || !u.hostname.includes(".")) throw bad("Website must be a web address, like masjid-alikhlas.id");
      return u.toString();
    }
    default: {
      const s = SOCIAL[key]!;
      const handle = v.replace(/^@/, "");
      if (/^[\w.]{1,60}$/.test(handle) && !handle.includes("..")) return s.base + handle;
      const u = httpsUrl(v);
      if (!u || !s.host.test(u.hostname)) throw bad(`${key[0].toUpperCase()}${key.slice(1)} must be a ${key} link or @name`);
      return u.toString();
    }
  }
}

/** Every contact field, normalized; empty ones are left out. */
export function cleanHouseLinks(input: Partial<Record<HouseLinkKey, unknown>>): HouseLinks {
  const out: HouseLinks = {};
  for (const k of HOUSE_LINKS) {
    const v = cleanHouseLink(k, input[k]);
    if (v) out[k] = v.slice(0, 300);
  }
  return out;
}

/** Where a contact opens: WhatsApp chat, phone call, mail, or the link itself. */
export function houseLinkHref(key: HouseLinkKey, value: string): string {
  if (key === "whatsapp") return `https://wa.me/${value.replace(/\D/g, "")}`;
  if (key === "phone") return `tel:${value}`;
  if (key === "email") return `mailto:${value}`;
  return value;
}

/** Map link: the stewards' own, else a search for the address and city. Null without either. */
export function houseMapHref(links: HouseLinks, address: string, city: string): string | null {
  if (links.maps) return links.maps;
  if (!address) return null;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${address}, ${city}`)}`;
}
