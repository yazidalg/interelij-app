"use client";

import { useEffect, useRef } from "react";
import type { Globe } from "cobe";
import type { T } from "@/lib/i18n";

// The "bridge home" globe from the prototype (dashboard/globe.js, cobe): dots at the towns of registered programs,
// the donor's home town, and an arc from where they work to home (or, on a house page, from every donor country to
// the house). Spins slowly, can be dragged, pauses off screen,
// and stays still for people who prefer reduced motion.

type Point = { lat: number; lng: number };
const INK: [number, number, number] = [6 / 255, 82 / 255, 92 / 255];
const phiFor = (lng: number) => (3 * Math.PI) / 2 - (lng * Math.PI) / 180;
const at = (p: Point): [number, number] => [p.lat, p.lng];

export function BridgeGlobe({
  places,
  home,
  from,
  sources = [],
  label,
  t,
}: {
  places: Point[];
  home: Point | null;
  from: Point | null;
  /** More arc starts, each drawn to `home` (donor countries on a house page). */
  sources?: Point[];
  label?: string;
  t: T;
}) {
  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const key = JSON.stringify({ places, home, from, sources });

  useEffect(() => {
    const el = canvas.current;
    const box = wrap.current;
    if (!el || !box) return;
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let globe: Globe | null = null;
    let raf = 0;
    let visible = false;
    let lastW = 0;
    let dragX: number | null = null;
    let dragPhi = 0;
    // Face the middle of the bridge, or home, or Southeast Asia (about 110° E, from Myanmar to the Philippines).
    const starts = [...(from ? [from] : []), ...sources];
    const mid = starts.length && home ? (starts.reduce((s, p) => s + p.lng, 0) / starts.length + home.lng) / 2 : null;
    let phi = phiFor(mid ?? (home ? home.lng + 4 : 110));

    const markers = [
      ...places.map((p) => ({ location: at(p), size: 0.022 })),
      ...(home ? [{ location: at(home), size: 0.045 }] : []),
      ...starts.map((p) => ({ location: at(p), size: 0.035 })),
    ];
    const arcs = home ? starts.map((p) => ({ from: at(p), to: at(home) })) : [];

    const loop = () => {
      if (!globe) return;
      if (dragX === null && !still) phi += 0.0015;
      globe.update({ phi: phi + dragPhi });
      raf = requestAnimationFrame(loop);
    };
    const init = async () => {
      const width = el.offsetWidth;
      if (!width || globe) return;
      try {
        const createGlobe = (await import("cobe")).default;
        globe = createGlobe(el, {
          devicePixelRatio: Math.min(window.devicePixelRatio || 1, 2),
          width,
          height: width,
          phi,
          theta: 0.18,
          dark: 0,
          diffuse: 1.5,
          mapSamples: 16000,
          mapBrightness: 10,
          baseColor: [0.98, 0.985, 0.98],
          markerColor: INK,
          glowColor: [0.95, 0.965, 0.96],
          markerElevation: 0.02,
          markers,
          arcs,
          arcColor: INK,
          arcWidth: 0.6,
          arcHeight: 0.3,
          opacity: 0.75,
        });
      } catch {
        box.classList.add("no-webgl");
        return;
      }
      box.classList.add("is-ready");
      loop();
    };
    const teardown = () => {
      cancelAnimationFrame(raf);
      raf = 0;
      globe?.destroy();
      globe = null;
      box.classList.remove("is-ready");
    };

    const onDown = (e: PointerEvent) => {
      dragX = e.clientX;
      el.setPointerCapture(e.pointerId);
    };
    const onMove = (e: PointerEvent) => {
      if (dragX !== null) dragPhi = (e.clientX - dragX) / 200;
    };
    const onUp = () => {
      if (dragX === null) return;
      phi += dragPhi;
      dragPhi = 0;
      dragX = null;
    };
    el.addEventListener("pointerdown", onDown);
    el.addEventListener("pointermove", onMove);
    el.addEventListener("pointerup", onUp);
    el.addEventListener("pointercancel", onUp);

    const io = new IntersectionObserver(
      ([e]) => {
        visible = e.isIntersecting;
        if (visible && !globe) void init();
        else if (visible && globe && !raf) loop();
        else if (!visible && raf) {
          cancelAnimationFrame(raf);
          raf = 0;
        }
      },
      { rootMargin: "120px" },
    );
    io.observe(box);
    const ro = new ResizeObserver(([e]) => {
      const w = Math.round(e.contentRect.width);
      if (!w || Math.abs(w - lastW) < 2) return;
      lastW = w;
      if (globe) teardown();
      if (visible) void init();
    });
    ro.observe(el);

    return () => {
      io.disconnect();
      ro.disconnect();
      el.removeEventListener("pointerdown", onDown);
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerup", onUp);
      el.removeEventListener("pointercancel", onUp);
      teardown();
    };
    // `key` stands for places, home, from and sources: rebuild the globe only when the points change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const name = label ?? (from && home ? t("Globe with your bridge home", "Globe dengan jembatanmu ke kampung") : t("Globe with the houses of worship on intereliJ", "Globe dengan rumah ibadah di intereliJ"));
  return (
    <div className="globe-wrap" ref={wrap} role="img" aria-label={name}>
      <canvas ref={canvas} />
      <p className="globe-fallback">{t("This browser can’t draw the globe.", "Browser ini tidak bisa menampilkan globe.")}</p>
    </div>
  );
}
