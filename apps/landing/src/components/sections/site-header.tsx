"use client";

import * as React from "react";
import { AnimatePresence, motion } from "motion/react";
import { Button } from "@/components/ui/button";
import { MAIN_ACTION } from "@/lib/program";

const WORDS = [
  { href: "#program", label: "Program" },
  { href: "#flow", label: "Flow" },
  { href: "#governance", label: "Approvals" },
  { href: "#privacy", label: "Privacy" },
  { href: "#faq", label: "FAQ" },
];

// nav-centre: one fixed, opaque bar on the .wrap; the logo on the left line, the words in the middle,
// the main action ending on the right line. Under 1024 a menu button opens a full-screen sheet.
export function SiteHeader() {
  const [open, setOpen] = React.useState(false);

  React.useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open]);

  return (
    <header className="nav">
      <div className="wrap">
        <a className="skip-link" href="#top">
          Skip to content
        </a>
        <a className="nav__logo" href="#top" aria-label="intereliJ, back to top">
          <span className="mark-ring" aria-hidden="true" />
          intereliJ
        </a>
        <nav className="nav__words" aria-label="Main navigation">
          {WORDS.map((w) => (
            <a key={w.href} href={w.href} className="u-link">
              {w.label}
            </a>
          ))}
        </nav>
        <div className="flex items-center gap-3">
          <Button asChild className="max-sm:hidden">
            <a href={MAIN_ACTION.href}>{MAIN_ACTION.label}</a>
          </Button>
          <Button
            variant="secondary"
            size="icon"
            className="lg:hidden"
            aria-expanded={open}
            aria-controls="menu-sheet"
            aria-label={open ? "Close menu" : "Open menu"}
            onClick={() => setOpen((o) => !o)}
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              {open ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}
            </svg>
          </Button>
        </div>
      </div>

      <AnimatePresence>
        {open && (
          <motion.div
            id="menu-sheet"
            className="fixed inset-x-0 bottom-0 top-[var(--nav)] z-20 bg-background lg:hidden"
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0, transition: { duration: 0.2, ease: [0.2, 0.8, 0.2, 1] } }}
            exit={{ opacity: 0, transition: { duration: 0.12 } }}
            onClick={() => setOpen(false)}
          >
            <nav aria-label="Menu" className="wrap flex flex-col pt-4">
              {WORDS.map((w) => (
                <a key={w.href} href={w.href} className="flex h-14 items-center border-b border-border text-lg font-medium no-underline">
                  {w.label}
                </a>
              ))}
              <Button asChild className="mt-6 w-full">
                <a href={MAIN_ACTION.href}>{MAIN_ACTION.label}</a>
              </Button>
            </nav>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}
