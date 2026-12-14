// The ten ASEAN countries a house of worship can be in and a donor can pay from, with their currency.
// One table for programs, payouts, exchange rates, town search and the donor top-up.

export type CountryCode = "ID" | "MY" | "SG" | "PH" | "TH" | "VN" | "BN" | "KH" | "LA" | "MM";
export type Currency = "IDR" | "MYR" | "SGD" | "PHP" | "THB" | "VND" | "BND" | "KHR" | "LAK" | "MMK";

export type Country = {
  code: CountryCode;
  name: { en: string; id: string };
  currency: Currency;
  /** Locale for money and dates in that country; digits are always Latin (see formatFiat). */
  locale: string;
  /** Digits after the decimal point that people actually use for this currency. */
  fiatDecimals: 0 | 2;
  /** Local currency per 1 USDC when no live rate is available. Labelled "indicative" wherever it shows. */
  indicativePerUsdc: number;
  center: [lat: number, lng: number];
  /** Photon town search box: west, south, east, north. */
  bbox: [number, number, number, number];
};

export const COUNTRIES: Country[] = [
  { code: "ID", name: { en: "Indonesia", id: "Indonesia" }, currency: "IDR", locale: "id-ID", fiatDecimals: 0, indicativePerUsdc: 16300, center: [-2.5, 118], bbox: [94.9, -11.1, 141.1, 6.2] },
  { code: "MY", name: { en: "Malaysia", id: "Malaysia" }, currency: "MYR", locale: "ms-MY", fiatDecimals: 2, indicativePerUsdc: 4.45, center: [4.2, 108], bbox: [99.6, 0.8, 119.3, 7.4] },
  { code: "SG", name: { en: "Singapore", id: "Singapura" }, currency: "SGD", locale: "en-SG", fiatDecimals: 2, indicativePerUsdc: 1.34, center: [1.35, 103.82], bbox: [103.6, 1.15, 104.1, 1.48] },
  { code: "PH", name: { en: "Philippines", id: "Filipina" }, currency: "PHP", locale: "en-PH", fiatDecimals: 2, indicativePerUsdc: 58, center: [12.9, 121.8], bbox: [116.9, 4.5, 126.7, 21.2] },
  { code: "TH", name: { en: "Thailand", id: "Thailand" }, currency: "THB", locale: "th-TH", fiatDecimals: 2, indicativePerUsdc: 34, center: [15.1, 101], bbox: [97.3, 5.6, 105.7, 20.5] },
  { code: "VN", name: { en: "Vietnam", id: "Vietnam" }, currency: "VND", locale: "vi-VN", fiatDecimals: 0, indicativePerUsdc: 25400, center: [16, 107.8], bbox: [102.1, 8.4, 109.5, 23.4] },
  { code: "BN", name: { en: "Brunei", id: "Brunei" }, currency: "BND", locale: "ms-BN", fiatDecimals: 2, indicativePerUsdc: 1.34, center: [4.5, 114.7], bbox: [114, 4, 115.4, 5.1] },
  { code: "KH", name: { en: "Cambodia", id: "Kamboja" }, currency: "KHR", locale: "km-KH", fiatDecimals: 0, indicativePerUsdc: 4050, center: [12.6, 104.9], bbox: [102.3, 10.4, 107.7, 14.7] },
  { code: "LA", name: { en: "Laos", id: "Laos" }, currency: "LAK", locale: "lo-LA", fiatDecimals: 0, indicativePerUsdc: 21800, center: [18.2, 103.9], bbox: [100, 13.9, 107.7, 22.5] },
  { code: "MM", name: { en: "Myanmar", id: "Myanmar" }, currency: "MMK", locale: "my-MM", fiatDecimals: 0, indicativePerUsdc: 2100, center: [19.8, 96.1], bbox: [92.1, 9.6, 101.2, 28.6] },
];

export const COUNTRY_CODES = COUNTRIES.map((c) => c.code) as [CountryCode, ...CountryCode[]];
export const CURRENCIES = COUNTRIES.map((c) => c.currency) as [Currency, ...Currency[]];

const byCode = new Map(COUNTRIES.map((c) => [c.code, c]));
const byCurrency = new Map(COUNTRIES.map((c) => [c.currency, c]));

export const countryOf = (code: string): Country | null => byCode.get(code as CountryCode) ?? null;
export const countryForCurrency = (currency: string): Country | null => byCurrency.get(currency as Currency) ?? null;

/** Money in a local currency, e.g. "Rp 16.300", "RM 4.45", "₫25.400". Latin digits everywhere, so every reader can check it. */
export function formatFiat(amount: number, currency: Currency): string {
  const c = byCurrency.get(currency)!;
  return new Intl.NumberFormat(`${c.locale}-u-nu-latn`, {
    style: "currency",
    currency,
    currencyDisplay: "narrowSymbol",
    minimumFractionDigits: c.fiatDecimals,
    maximumFractionDigits: c.fiatDecimals,
  })
    .format(amount)
    // Intl separates symbol and number with a no-break space; keep the plain space the app has always shown.
    .replace(/\u00a0/g, " ");
}

/** Local currency to USDC at a given rate, rounded to cents (USDC amounts on chain use cents in this app). */
export const fiatToUsdc = (fiat: number, fiatPerUsdc: number) => Math.round((fiat / fiatPerUsdc) * 100) / 100;
