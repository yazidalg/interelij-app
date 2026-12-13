"use client";

import { useSyncExternalStore } from "react";
import { setNumberLocale } from "@/lib/program";

// English and Indonesian, as in the team prototype. The choice is remembered in this browser only and shared by
// every page (public dashboard, steward board, donor app) through one storage key and one window event.

export type Lang = "en" | "id";
export type T = (en: string, id: string) => string;

const LANG_KEY = "ij-lang";
const LANG_EVENT = "ij:lang";

export const langStore = {
  get: (): Lang => {
    try {
      return localStorage.getItem(LANG_KEY) === "id" ? "id" : "en";
    } catch {
      return "en";
    }
  },
  set: (l: Lang) => {
    try {
      localStorage.setItem(LANG_KEY, l);
    } catch {
      // private mode: the switch still works for this page view
    }
    window.dispatchEvent(new Event(LANG_EVENT));
  },
  subscribe: (cb: () => void) => {
    window.addEventListener(LANG_EVENT, cb);
    window.addEventListener("storage", cb);
    return () => {
      window.removeEventListener(LANG_EVENT, cb);
      window.removeEventListener("storage", cb);
    };
  },
};

export function useLang(): { lang: Lang; t: T; locale: string } {
  const lang = useSyncExternalStore(langStore.subscribe, langStore.get, () => "en" as Lang);
  const locale = lang === "id" ? "id-ID" : "en-US";
  setNumberLocale(locale);
  return { lang, t: (en, id) => (lang === "id" ? id : en), locale };
}

export function LangSwitch({ t, lang }: { t: T; lang: Lang }) {
  return (
    <div className="lang" role="group" aria-label={t("Language", "Bahasa")}>
      <button type="button" aria-pressed={lang === "id"} onClick={() => langStore.set("id")}>
        ID
      </button>
      <button type="button" aria-pressed={lang === "en"} onClick={() => langStore.set("en")}>
        EN
      </button>
    </div>
  );
}

export const fmtDate = (iso: string, locale: string, time = false) =>
  new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", ...(time ? { hour: "2-digit", minute: "2-digit", hour12: false } : {}) }).format(
    new Date(iso),
  );
