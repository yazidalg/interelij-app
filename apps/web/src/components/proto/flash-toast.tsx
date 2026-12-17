"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { Icon } from "@/components/proto/icon";
import { useLang } from "@/lib/i18n";

// A one-shot toast across a navigation: a page calls flash(message) before router.push, and the next page's
// <FlashToast /> shows it once, for a few seconds. The message is taken out of sessionStorage on first read.

const KEY = "ij-flash";
let taken: string | null | undefined;

export function flash(message: string) {
  try {
    sessionStorage.setItem(KEY, message);
    taken = undefined;
  } catch {
    // storage blocked: no toast, the page itself still shows the result
  }
}

function take(): string | null {
  if (taken !== undefined) return taken;
  try {
    taken = sessionStorage.getItem(KEY);
    sessionStorage.removeItem(KEY);
  } catch {
    taken = null;
  }
  return taken;
}

const noSubscribe = () => () => {};

export function FlashToast() {
  const { t } = useLang();
  const message = useSyncExternalStore(noSubscribe, take, () => null);
  const [closed, setClosed] = useState(false);
  useEffect(() => {
    if (!message) return;
    const id = setTimeout(() => {
      setClosed(true);
      taken = null;
    }, 6000);
    return () => clearTimeout(id);
  }, [message]);
  if (!message || closed) return null;
  return (
    <div className="flash-toast" role="status">
      <Icon name="check" className="size-5 shrink-0" />
      <p className="min-w-0 flex-1 text-sm font-medium">{message}</p>
      <button
        type="button"
        className="link-btn"
        aria-label={t("Close", "Tutup")}
        onClick={() => {
          setClosed(true);
          taken = null;
        }}
      >
        <Icon name="close" />
      </button>
    </div>
  );
}
