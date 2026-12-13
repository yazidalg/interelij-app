"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type MouseEvent, type ReactNode } from "react";
import { Icon } from "@/components/proto/icon";
import { useLang } from "@/lib/i18n";

// Invoices open in place, over a frosted backdrop, instead of a new tab. Images zoom (buttons, wheel, double click,
// pinch) and pan by dragging; PDFs use the browser's own viewer (which zooms). With several documents, arrows and
// swipes move between them; an arrow only shows when there is something on that side.

export type DocItem = { url: string; name: string };

let state: { items: DocItem[]; index: number } | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export function openDocs(items: DocItem[], index = 0) {
  if (!items.length) return;
  state = { items, index: Math.max(0, Math.min(index, items.length - 1)) };
  emit();
}
const close = () => {
  state = null;
  emit();
};
const go = (d: number) => {
  if (!state) return;
  const index = state.index + d;
  if (index < 0 || index >= state.items.length) return;
  state = { ...state, index };
  emit();
};

/** A real link (middle click and "open in new tab" still work) that opens the viewer on a plain click. */
export function DocLink({ items, index = 0, className, children }: { items: DocItem[]; index?: number; className?: string; children: ReactNode }) {
  const onClick = (e: MouseEvent<HTMLAnchorElement>) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    e.preventDefault();
    openDocs(items, index);
  };
  return (
    <a className={className} href={items[index]?.url} target="_blank" rel="noreferrer" onClick={onClick}>
      {children}
    </a>
  );
}

const isPdf = (d: DocItem) => /\.pdf($|[?#])/i.test(d.url) || /\.pdf$/i.test(d.name);

export function DocViewerHost() {
  const view = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state,
    () => null,
  );
  if (!view) return null;
  return <Viewer key={`${view.index}:${view.items[view.index].url}`} items={view.items} index={view.index} />;
}

function Viewer({ items, index }: { items: DocItem[]; index: number }) {
  const { t } = useLang();
  const doc = items[index];
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [asFrame, setAsFrame] = useState(isPdf(doc));
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const start = useRef<{ x: number; y: number; pan: { x: number; y: number }; dist: number; zoom: number } | null>(null);
  const many = items.length > 1;
  const first = index === 0;
  const last = index === items.length - 1;

  const setZ = (z: number) => {
    const next = Math.min(6, Math.max(1, Math.round(z * 100) / 100));
    setZoom(next);
    if (next === 1) setPan({ x: 0, y: 0 });
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
      if (e.key === "ArrowLeft") go(-1);
      if (e.key === "ArrowRight") go(1);
      if (e.key === "+" || e.key === "=") setZ(zoom + 0.5);
      if (e.key === "-") setZ(zoom - 0.5);
    };
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  });

  const down = (e: React.PointerEvent) => {
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const ps = [...pointers.current.values()];
    const dist = ps.length === 2 ? Math.hypot(ps[0].x - ps[1].x, ps[0].y - ps[1].y) : 0;
    start.current = { x: e.clientX, y: e.clientY, pan, dist, zoom };
  };
  const move = (e: React.PointerEvent) => {
    if (!pointers.current.has(e.pointerId) || !start.current) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const ps = [...pointers.current.values()];
    if (ps.length === 2 && start.current.dist) {
      setZ((start.current.zoom * Math.hypot(ps[0].x - ps[1].x, ps[0].y - ps[1].y)) / start.current.dist);
    } else if (zoom > 1) {
      setPan({ x: start.current.pan.x + e.clientX - start.current.x, y: start.current.pan.y + e.clientY - start.current.y });
    }
  };
  const up = (e: React.PointerEvent) => {
    const s = start.current;
    pointers.current.delete(e.pointerId);
    // A horizontal swipe at normal size moves to the next or previous document.
    if (s && zoom === 1 && pointers.current.size === 0 && Math.abs(e.clientX - s.x) > 60 && Math.abs(e.clientY - s.y) < 80) go(e.clientX < s.x ? 1 : -1);
    if (pointers.current.size === 0) start.current = null;
  };

  return (
    <div className="dv" role="dialog" aria-modal="true" aria-label={doc.name} onClick={(e) => e.target === e.currentTarget && close()}>
      <div className="dv-bar">
        <p className="dv-name">
          {doc.name}
          {many && (
            <span className="dv-count mono">
              {index + 1} / {items.length}
            </span>
          )}
        </p>
        <div className="dv-tools">
          {!asFrame && (
            <>
              <button type="button" onClick={() => setZ(zoom - 0.5)} disabled={zoom <= 1} aria-label={t("Zoom out", "Perkecil")}>
                −
              </button>
              <button type="button" className="mono dv-pct" onClick={() => setZ(1)} aria-label={t("Reset zoom", "Ukuran awal")}>
                {Math.round(zoom * 100)}%
              </button>
              <button type="button" onClick={() => setZ(zoom + 0.5)} disabled={zoom >= 6} aria-label={t("Zoom in", "Perbesar")}>
                +
              </button>
            </>
          )}
          <a href={doc.url} target="_blank" rel="noreferrer" aria-label={t("Open in a new tab", "Buka di tab baru")}>
            <Icon name="external" />
          </a>
          <button type="button" onClick={close} aria-label={t("Close", "Tutup")}>
            <Icon name="close" />
          </button>
        </div>
      </div>

      <div
        className={`dv-stage${zoom > 1 ? " is-zoomed" : ""}`}
        onClick={(e) => e.target === e.currentTarget && close()}
        onWheel={asFrame ? undefined : (e) => setZ(zoom * (e.deltaY < 0 ? 1.15 : 1 / 1.15))}
        onPointerDown={asFrame ? undefined : down}
        onPointerMove={asFrame ? undefined : move}
        onPointerUp={asFrame ? undefined : up}
        onPointerCancel={asFrame ? undefined : up}
      >
        {asFrame ? (
          <iframe className="dv-frame" src={doc.url} title={doc.name} />
        ) : (
          // eslint-disable-next-line @next/next/no-img-element -- invoices are user uploads served from storage
          <img
            className="dv-img"
            src={doc.url}
            alt={doc.name}
            draggable={false}
            onDoubleClick={() => setZ(zoom > 1 ? 1 : 2.5)}
            onError={() => setAsFrame(true)}
            style={{ transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})` }}
          />
        )}
      </div>

      {many && !first && (
        <button type="button" className="dv-nav dv-prev" onClick={() => go(-1)} aria-label={t("Previous document", "Dokumen sebelumnya")}>
          ‹
        </button>
      )}
      {many && !last && (
        <button type="button" className="dv-nav dv-next" onClick={() => go(1)} aria-label={t("Next document", "Dokumen berikutnya")}>
          ›
        </button>
      )}
      {many && (
        <div className="dv-dots" aria-hidden="true">
          {items.map((_, i) => (
            <span key={i} className={i === index ? "is-on" : ""} />
          ))}
        </div>
      )}
    </div>
  );
}
