"use client";

import * as React from "react";
import { APP_URL } from "@/lib/program";
import { LogoLoader } from "@/components/ui/logo-loader";

// The app (app.interelij.com) is a separate site that can take a moment to answer. When a visitor follows a
// link into it, the logo loader shows over the page until the browser leaves. It never blocks the page:
// pointer events pass through, and it clears itself on back-navigation or after a few seconds.
export function AppLeaveLoader() {
  const [leaving, setLeaving] = React.useState(false);

  React.useEffect(() => {
    let timer = 0;
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || (a.target && a.target !== "_self") || !a.href.startsWith(APP_URL)) return;
      setLeaving(true);
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setLeaving(false), 8000);
    };
    // Back from the app: the page comes out of the bfcache with the overlay still up.
    const onShow = () => setLeaving(false);
    document.addEventListener("click", onClick);
    window.addEventListener("pageshow", onShow);
    return () => {
      document.removeEventListener("click", onClick);
      window.removeEventListener("pageshow", onShow);
      window.clearTimeout(timer);
    };
  }, []);

  if (!leaving) return null;
  return (
    <div className="ij-leave">
      <LogoLoader size={64} label="Opening intereliJ…" />
    </div>
  );
}
