"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";

// An "i" button that shows an explanation on click, so headings keep a short subtitle and the long text is there
// for whoever wants it. Closes on a second click, Escape or a click outside.

export function InfoTip({ label, children }: { label: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const box = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <span className="info-tip" ref={box}>
      <button type="button" className="info-btn" aria-label={label} aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
        i
      </button>
      {open && (
        <span id={id} role="note" className="info-pop">
          {children}
        </span>
      )}
    </span>
  );
}
