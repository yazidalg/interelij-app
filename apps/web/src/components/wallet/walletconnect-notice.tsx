"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { useLang } from "@/lib/i18n";
import { walletConnectReady } from "@/lib/steward-signer";

// Tells the team whether stewards can sign in with the Freighter phone app on this deployment. It works only when
// NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID was set at build time (see .env.example). Shown on steward pages only.

const DISMISS_KEY = "ij-wc-notice-dismissed";
const e2e = process.env.NEXT_PUBLIC_E2E_TEST_SIGNER === "1";

/** Inline status on the login page: always visible, so it is obvious whether phone sign-in is on. */
export function WalletConnectStatus() {
  const { t } = useLang();
  if (e2e) return null;
  return walletConnectReady ? (
    <p className="card-note">
      {t(
        "On a phone? Tap the button and pick Freighter (or Varial): the Freighter app opens to approve, then come back here.",
        "Pakai HP? Ketuk tombolnya lalu pilih Freighter (atau Varial): aplikasi Freighter terbuka untuk menyetujui, lalu kembali ke sini.",
      )}
    </p>
  ) : (
    <p className="wc-warn" role="note">
      <b>{t("Phone sign-in is not set up yet.", "Masuk lewat HP belum disiapkan.")}</b>{" "}
      {t(
        "Only the Freighter browser extension works on this site. To let stewards use the Freighter phone app, set NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID and redeploy.",
        "Di situs ini hanya ekstensi browser Freighter yang berfungsi. Agar pengurus bisa memakai aplikasi Freighter di HP, isi NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID lalu deploy ulang.",
      )}
    </p>
  );
}

// Dismissal lasts for this browser tab (sessionStorage); the server render never shows the popup.
const dismissal = {
  get: () => {
    try {
      return sessionStorage.getItem(DISMISS_KEY) === "1";
    } catch {
      return false;
    }
  },
  set: () => {
    try {
      sessionStorage.setItem(DISMISS_KEY, "1");
    } catch {
      // blocked storage: it still closes for this page view
    }
    window.dispatchEvent(new Event(DISMISS_KEY));
  },
  subscribe: (cb: () => void) => {
    window.addEventListener(DISMISS_KEY, cb);
    return () => window.removeEventListener(DISMISS_KEY, cb);
  },
};

/** Dismissible popup on steward pages while phone sign-in is not configured. */
export function WalletConnectPopup() {
  const { t } = useLang();
  const [closed, setClosed] = useState(false);
  const dismissed = useSyncExternalStore(dismissal.subscribe, dismissal.get, () => true);
  useEffect(() => {
    if (!walletConnectReady && !e2e) {
      console.warn("intereliJ: NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID is not set; stewards cannot sign in with the Freighter phone app.");
    }
  }, []);
  if (walletConnectReady || e2e || dismissed || closed) return null;
  const close = () => {
    setClosed(true);
    dismissal.set();
  };
  return (
    <div className="wc-popup" role="alertdialog" aria-labelledby="wc-popup-h" aria-describedby="wc-popup-b">
      <p id="wc-popup-h" className="wc-popup-h">
        {t("Freighter phone app: not set up", "Aplikasi Freighter di HP: belum disiapkan")}
      </p>
      <p id="wc-popup-b">
        {t(
          "Stewards on phones cannot sign in yet. Set NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID (cloud.reown.com) in the deployment and redeploy. The Freighter extension on computers still works.",
          "Pengurus yang memakai HP belum bisa masuk. Isi NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID (cloud.reown.com) di deployment lalu deploy ulang. Ekstensi Freighter di komputer tetap berfungsi.",
        )}
      </p>
      <button type="button" className="btn btn-quiet" onClick={close}>
        {t("Got it", "Mengerti")}
      </button>
    </div>
  );
}
