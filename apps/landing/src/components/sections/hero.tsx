"use client";

import * as React from "react";
import { animate } from "motion";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import NumberFlow from "@number-flow/react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { LIVE_PROGRAM, MAIN_ACTION, PROGRAM, STAGES, STATUS_LABEL, rupiah } from "@/lib/program";

const H1 = "Diaspora giving for houses of worship in";

// The headline's last words: Asia Pacific, one country at a time, rolling down at a steady pace in random order
// (never the same twice running). Screen readers get "Asia Pacific" once instead.
const PLACES = [
  "Indonesia", "Malaysia", "the Philippines", "Vietnam", "Thailand", "Singapore", "Cambodia",
  "Timor-Leste", "Japan", "South Korea", "Taiwan", "Australia", "New Zealand", "Fiji",
];
const ROLL_MS = 2400;
const ROLL_AFTER_ENTRANCE_MS = 1400;

/** The hero's entrance (motion.md): the h1 rises line by line out of word masks, then the lead,
 *  the buttons and the proof line fade up 12px; the window settles from .98. Once, on load. */
function useHeroEntrance(ref: React.RefObject<HTMLElement | null>) {
  React.useEffect(() => {
    const root = ref.current;
    const html = document.documentElement;
    if (!root) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced || !html.classList.contains("m-enter") || html.classList.contains("m-enter-done")) {
      html.classList.add("m-enter-done");
      return;
    }
    // after the first-visit logo splash (layout.tsx), the entrance waits for the logo to clear
    const lead = html.classList.contains("splash") ? 0.85 : 0;
    const words = Array.from(root.querySelectorAll<HTMLElement>(".enter-word > span"));
    const tops = Array.from(new Set(words.map((w) => (w.parentElement as HTMLElement).offsetTop))).sort((a, b) => a - b);
    const ease = [0.22, 1, 0.36, 1] as const;
    let last = lead;
    words.forEach((w) => {
      const line = tops.indexOf((w.parentElement as HTMLElement).offsetTop);
      const delay = lead + Math.min(line * 0.08, 0.24);
      last = Math.max(last, delay);
      animate(w, { y: ["105%", "0%"] }, { duration: 0.7, delay, ease });
    });
    const ups = Array.from(root.querySelectorAll<HTMLElement>(".enter-up"));
    ups.forEach((el, i) =>
      animate(el, { opacity: [0, 1], y: [12, 0] }, { duration: 0.52, delay: last + 0.35 + i * 0.06, ease }),
    );
    const art = root.querySelector<HTMLElement>("[data-enter-media]");
    if (art) animate(art, { scale: [0.98, 1] }, { duration: 0.9, delay: lead, ease });
    const done = window.setTimeout(() => html.classList.add("m-enter-done"), 1200 + lead * 1000);
    return () => window.clearTimeout(done);
  }, [ref]);
}

function EnterWords({ text }: { text: string }) {
  const words = text.split(" ");
  return (
    <>
      {words.map((w, i) => (
        <React.Fragment key={i}>
          <span className="enter-word">
            <span>{w}</span>
          </span>
          {i < words.length - 1 ? " " : null}
        </React.Fragment>
      ))}
    </>
  );
}

/** Rolls the country in place: the next one drops in from above while the last one drops out below. The box keeps
 *  the widest name's width so the headline never reflows. Pauses under the pointer or when the tab is hidden, and
 *  rests on the first country under reduced motion. */
function RollingPlace() {
  const reduced = useReducedMotion();
  const [i, setI] = React.useState(0);
  const [held, setHeld] = React.useState(false);
  const first = React.useRef(true);
  React.useEffect(() => {
    if (reduced || held) return;
    let tick = 0;
    const next = () => {
      if (document.hidden) return;
      setI((cur) => {
        let n = cur;
        while (n === cur) n = Math.floor(Math.random() * PLACES.length);
        return n;
      });
    };
    const start = window.setTimeout(() => {
      first.current = false;
      next();
      tick = window.setInterval(next, ROLL_MS);
    }, first.current ? ROLL_AFTER_ENTRANCE_MS : ROLL_MS);
    return () => {
      window.clearTimeout(start);
      window.clearInterval(tick);
    };
  }, [reduced, held]);
  return (
    <span className="roll" aria-hidden="true" onPointerEnter={() => setHeld(true)} onPointerLeave={() => setHeld(false)}>
      {PLACES.map((p) => (
        <span key={p} className="roll__size">
          {p}
        </span>
      ))}
      <AnimatePresence initial={false}>
        <motion.span
          key={PLACES[i]}
          className="roll__word"
          initial={{ y: "-105%" }}
          animate={{ y: "0%" }}
          exit={{ y: "105%" }}
          transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
        >
          {PLACES[i]}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}

/** The hero's one timed loop: the result card. Finished first, holds, then its three steps arrive
 *  0.7 s apart and it holds again (4 s a cycle). Restarts when the pointer enters; a pause disc. */
const STEPS = ["Board chair approves", "Treasurer approves", "Rp18,500,000 paid to the hardware store's QR code"];

function ResultCard() {
  const [step, setStep] = React.useState(3);
  const [paused, setPaused] = React.useState(false);
  const started = React.useRef(0);
  const timers = React.useRef<number[]>([]);

  const clear = () => {
    timers.current.forEach((t) => window.clearTimeout(t));
    timers.current = [];
  };

  const run = React.useCallback(() => {
    clear();
    started.current = performance.now();
    const at = (ms: number, fn: () => void) => timers.current.push(window.setTimeout(fn, ms));
    at(1800, () => setStep(0));
    at(2100, () => setStep(1));
    at(2800, () => setStep(2));
    at(3500, () => setStep(3));
    at(4000, () => run());
  }, []);

  React.useEffect(() => {
    const still = window.matchMedia("(prefers-reduced-motion: reduce), (max-width: 639px)").matches;
    if (still || paused) {
      clear();
      setStep(3);
      return;
    }
    const first = window.setTimeout(run, 600);
    return () => {
      window.clearTimeout(first);
      clear();
    };
  }, [paused, run]);

  const restart = () => {
    if (paused || performance.now() - started.current < 800) return;
    setStep(0);
    run();
  };

  return (
    <div className="hero-card ly-piece" data-ui onPointerEnter={restart} onFocus={restart}>
      <div className="flex items-baseline justify-between gap-3">
        <p className="text-[15px] font-medium">Stage 1 · Roofing materials</p>
        <p className="mono text-[13px] text-muted-foreground" aria-label={`${Math.min(step, 2)} of 2 approvals`}>
          <NumberFlow value={Math.min(step, 2)} />/2
        </p>
      </div>
      <ul className="mt-3 flex flex-col gap-2" aria-live="off">
        {STEPS.map((s, i) => (
          <li key={s} className="flex items-center gap-2.5 text-[14px] leading-snug">
            <AnimatePresence initial={false} mode="wait">
              {step > i ? (
                <motion.span
                  key="done"
                  className="grid size-5 flex-none place-items-center rounded-full bg-primary text-primary-foreground"
                  initial={{ scale: 0.7, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ duration: 0.16 }}
                >
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" aria-hidden="true">
                    <path d="M5 12.5l4.5 4.5L19 7.5" />
                  </svg>
                </motion.span>
              ) : (
                <motion.span key="wait" className="size-5 flex-none rounded-full border border-border" initial={{ opacity: 0.4 }} animate={{ opacity: 1 }} />
              )}
            </AnimatePresence>
            <span className={step > i ? "" : "text-muted-foreground"}>{s}</span>
          </li>
        ))}
      </ul>
      <button
        type="button"
        className="pause-disc"
        data-pause
        aria-label={paused ? "Play animation" : "Pause animation"}
        onClick={() => setPaused((p) => !p)}
      >
        <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          {paused ? <path d="M7 4.5v15l13-7.5z" /> : <path d="M6 4h4v16H6zM14 4h4v16h-4z" />}
        </svg>
      </button>
    </div>
  );
}

function HeroWindow() {
  return (
    <div className="hero-window hero__window" role="img" aria-label="Roof renovation program dashboard: three stages, stage 1 released, stage 2 awaiting approval, stage 3 locked">
      <div className="flex items-center justify-between gap-4 border-b border-border px-6 py-4">
        <div>
          <p className="text-[13px] text-muted-foreground">Program</p>
          <p className="text-[18px] font-medium tracking-tight">{PROGRAM.name}</p>
        </div>
        <div className="text-right">
          <p className="text-[13px] text-muted-foreground">Raised from {PROGRAM.donors} donors</p>
          <p className="mono text-[16px]">{rupiah(PROGRAM.raised)}</p>
        </div>
      </div>
      <ul className="flex flex-col">
        {STAGES.map((s) => (
          <li key={s.id} className="flex items-center gap-4 border-b border-border px-6 py-4">
            <span className="mono grid size-8 flex-none place-items-center rounded-full bg-secondary text-[13px]">{s.no}</span>
            <span className="min-w-0 flex-1">
              <span className="block text-[15px] font-medium">{s.name}</span>
              <span className="block text-[13px] text-muted-foreground">
                {s.approved} of {PROGRAM.target} approvals
              </span>
            </span>
            <span className="mono text-[14px] max-sm:hidden">{rupiah(s.amount)}</span>
            <Badge variant={s.status === "cair" ? "done" : s.status === "menunggu" ? "wait" : "locked"}>{STATUS_LABEL[s.status]}</Badge>
          </li>
        ))}
      </ul>
      <div className="flex items-start justify-between gap-6 px-6 py-4">
        <div>
          <p className="text-[13px] text-muted-foreground">Incoming donations</p>
          <ul className="mt-1">
            {["IJ-7K3F · Rp1,250,000", "IJ-2M9Q · Rp500,000", "IJ-8D4V · Rp2,000,000"].map((d) => (
              <li key={d} className="mono text-[14px] leading-7">
                {d}
              </li>
            ))}
          </ul>
        </div>
        <div className="text-right">
          <p className="text-[13px] text-muted-foreground">Objections on stage 2</p>
          <p className="mono text-[14px] leading-7">1 of 14</p>
        </div>
      </div>
    </div>
  );
}

export function Hero() {
  const ref = React.useRef<HTMLElement>(null);
  useHeroEntrance(ref);
  return (
    <section ref={ref} className="hero" data-enter aria-labelledby="hero-h">
      <div className="wrap">
        <div className="hero-text hero__grid">
        <div className="hero-copy">
          <h1 id="hero-h">
            <EnterWords text={H1} />{" "}
            <span className="enter-word">
              <span>
                <RollingPlace />
              </span>
            </span>
            <span className="sr-only">Asia Pacific</span>
          </h1>
          <p className="lead enter-up">
            Donations are held per stage of work and released only once 2 of 3 board members approve. The money is paid out in local currency, straight to the store or contractor.
          </p>
          <div className="enter-up flex flex-wrap gap-3">
            <Button asChild>
              <a href={MAIN_ACTION.href}>{MAIN_ACTION.label}</a>
            </Button>
            <Button asChild variant="secondary">
              <a href={LIVE_PROGRAM.href}>{LIVE_PROGRAM.label}</a>
            </Button>
          </div>
        </div>
        <div className="hero-art hero__art" data-enter-media>
          <HeroWindow />
          <ResultCard />
        </div>
        </div>
      </div>
    </section>
  );
}
