import { describe, expect, it } from "vitest";
import { COUNTRIES } from "./asean";
import { PLACES, fold, placeOf, placesIn, rankPlaces, searchPlaces, townShort } from "./places";

describe("places", () => {
  it("has towns for every ASEAN country, each inside that country's search box", () => {
    for (const c of COUNTRIES) {
      const towns = placesIn(c.code);
      expect(towns.length, c.code).toBeGreaterThan(0);
      const [w, s, e, n] = c.bbox;
      for (const p of towns) expect(p.lng >= w && p.lng <= e && p.lat >= s && p.lat <= n, `${p.name} in ${c.code}`).toBe(true);
    }
    expect(new Set(PLACES.map((p) => `${p.country}|${p.name}`)).size).toBe(PLACES.length);
  });

  it("folds Vietnamese diacritics, including đ", () => {
    expect(fold("Đà Nẵng")).toBe("da nang");
    expect(fold("Hải Phòng")).toBe("hai phong");
    expect(placeOf("Da Nang")?.name).toBe("Đà Nẵng");
    expect(placeOf("đà nẵng", "VN")?.country).toBe("VN");
    expect(searchPlaces("da n", "VN").map((p) => p.name)).toContain("Đà Nẵng");
    expect(rankPlaces("Can Tho", PLACES)[0].name).toBe("Cần Thơ");
  });

  it("matches a city within the program's country when one is given", () => {
    expect(placeOf("Tarakan")?.country).toBe("ID");
    expect(placeOf("Kota Tarakan", "ID")?.name).toBe("Kota Tarakan");
    expect(placeOf("Tarakan", "MY")).toBeNull();
    expect(placeOf("Kuala Lumpur", "MY")?.country).toBe("MY");
    expect(searchPlaces("ban", "TH").every((p) => p.country === "TH")).toBe(true);
  });

  it("keeps Kota in Malaysian names but drops it from Indonesian ones", () => {
    expect(townShort("Kota Tarakan")).toBe("Tarakan");
    expect(townShort("Kabupaten Bone")).toBe("Bone");
    expect(townShort("Kota Kinabalu")).toBe("Kota Kinabalu");
    expect(placeOf("Kota Kinabalu", "MY")?.name).toBe("Kota Kinabalu");
  });
});
