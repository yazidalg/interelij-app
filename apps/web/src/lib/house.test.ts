import { describe, expect, it } from "vitest";
import { cleanHouseFields, cleanHouseLink, cleanHouseLinks, houseId, houseLinkHref, houseMapHref, isHouseId, MIN_COUNTRY_DONATIONS, sumDonorCountries } from "./house";

const board = ["GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA", "GBBBBB", "GCCCCC"];

describe("houseId", () => {
  it("is the same for the same board in any order, and valid", () => {
    const id = houseId(board);
    expect(houseId([board[2], board[0], board[1]])).toBe(id);
    expect(isHouseId(id)).toBe(true);
  });

  it("differs when one steward differs", () => {
    expect(houseId([...board.slice(0, 2), "GDDDDD"])).not.toBe(houseId(board));
  });
});

describe("cleanHouseFields", () => {
  it("trims and collapses spaces in one-line fields, keeps paragraphs in about", () => {
    expect(cleanHouseFields({ name: "  Gereja   Toraja ", address: "Jl.  Mulawarman\n12", about: "Satu\r\n\r\n\r\n\nDua" })).toEqual({
      name: "Gereja Toraja",
      address: "Jl. Mulawarman 12",
      about: "Satu\n\nDua",
    });
  });

  it("rejects a name that is too short", () => {
    expect(() => cleanHouseFields({ name: "GK" })).toThrow(RangeError);
  });
});

describe("contacts", () => {
  it("normalizes phone numbers to international form and opens WhatsApp chats", () => {
    expect(cleanHouseLink("whatsapp", "0812-3456-7890")).toBe("+6281234567890");
    expect(houseLinkHref("whatsapp", "+6281234567890")).toBe("https://wa.me/6281234567890");
    expect(houseLinkHref("phone", "+6255121234")).toBe("tel:+6255121234");
  });

  it("turns social handles into links and accepts the platform's own links only", () => {
    expect(cleanHouseLink("instagram", "@gkt.tarakan")).toBe("https://www.instagram.com/gkt.tarakan");
    expect(cleanHouseLink("youtube", "https://youtube.com/@gkt")).toBe("https://youtube.com/@gkt");
    expect(() => cleanHouseLink("instagram", "https://evil.example/login")).toThrow(RangeError);
  });

  it("accepts map links only from map services and upgrades to https", () => {
    expect(cleanHouseLink("maps", "http://maps.app.goo.gl/abc")).toBe("https://maps.app.goo.gl/abc");
    expect(() => cleanHouseLink("maps", "https://example.com/map")).toThrow(RangeError);
    expect(cleanHouseLink("maps", "https://www.google.co.id/maps/place/Tarakan")).toBe("https://www.google.co.id/maps/place/Tarakan");
    expect(cleanHouseLink("maps", "https://maps.google.com/?q=Tarakan")).toBe("https://maps.google.com/?q=Tarakan");
    expect(cleanHouseLink("maps", "https://www.openstreetmap.org/#map=15/3.3/117.6")).toBe("https://www.openstreetmap.org/#map=15/3.3/117.6");
  });

  it("refuses look-alike map hosts and Google pages that are not maps", () => {
    for (const bad of [
      "https://google.evil.com/maps",
      "https://maps.google.attacker.net/x",
      "https://notgoogle.com/maps",
      "https://www.google.com/url?q=https://evil.example",
      "https://goo.gl/abc",
      "https://openstreetmap.org.evil.example/",
    ]) {
      expect(() => cleanHouseLink("maps", bad), bad).toThrow(RangeError);
    }
  });

  it("refuses links that are not web links", () => {
    expect(() => cleanHouseLink("website", "javascript:alert(1)")).toThrow(RangeError);
  });

  it("leaves out empty fields, so no button shows for them", () => {
    expect(cleanHouseLinks({ whatsapp: "", email: " Sekretariat@Gereja.ID ", tiktok: undefined })).toEqual({ email: "sekretariat@gereja.id" });
  });

  it("falls back to a map search for the address", () => {
    expect(houseMapHref({}, "Jl. Mulawarman 12", "Kota Tarakan")).toBe(
      "https://www.google.com/maps/search/?api=1&query=Jl.%20Mulawarman%2012%2C%20Kota%20Tarakan",
    );
    expect(houseMapHref({}, "", "Kota Tarakan")).toBeNull();
  });
});

describe("sumDonorCountries", () => {
  const gifts = (country: string | null, n: number, usdc = 10) => Array.from({ length: n }, () => ({ amountUsdc: usdc, donorCountry: country }));

  it("shows a country only once it has enough donations, and counts the rest as not shared", () => {
    const donations = [...gifts("MY", MIN_COUNTRY_DONATIONS), ...gifts("HK", MIN_COUNTRY_DONATIONS - 1, 25), ...gifts(null, 2)];
    const { countries, unknownUsdc } = sumDonorCountries(donations, 10 * MIN_COUNTRY_DONATIONS + 25 * (MIN_COUNTRY_DONATIONS - 1) + 20);
    expect(countries).toEqual([{ code: "MY", usdc: 10 * MIN_COUNTRY_DONATIONS, donations: MIN_COUNTRY_DONATIONS }]);
    expect(unknownUsdc).toBe(25 * (MIN_COUNTRY_DONATIONS - 1) + 20);
  });

  it("never shows a single donor's country", () => {
    expect(sumDonorCountries(gifts("SG", 1, 50), 50)).toEqual({ countries: [], unknownUsdc: 50 });
  });
});
