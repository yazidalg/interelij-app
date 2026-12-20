"use client";

import * as React from "react";
import { AnimatePresence, motion } from "motion/react";
import { HugeiconsIcon } from "@hugeicons/react";
import { Invoice01Icon, Key01Icon, Store01Icon, Tick02Icon, ViewIcon } from "@hugeicons/core-free-icons";
import { StewardFace, type Look } from "@/components/ui/steward-face";
import { cn } from "@/lib/utils";

/** #governance as one short story a newcomer can follow: who holds the keys, a stage asks for money with
 *  the store's invoice, enough of them say yes, then the store is paid. The chips swap in each
 *  community's own way of agreeing; the story plays while on screen and stands finished under reduced motion. */

type Member = { role: string; look: Look };
type Group = { label: string; people: Member[]; need: number };
type Way = { id: string; chip: string; groups: Group[]; watcher?: Member; why: string };

// Example stewards drawn with the app's default face (DiceBear Notionists), dressed lightly for each community:
// a headscarf on the mosque treasurer, a shaved head for the watching monk, mixed ages and genders everywhere.
const m = (role: string, look: Look): Member => ({ role, look });

const WAYS: Way[] = [
  {
    id: "mosque",
    chip: "Mosque board",
    groups: [
      {
        label: "Board",
        people: [
          m("Chair", { hair: "variant05", beard: "variant02", body: "variant14", bg: 1 }),
          m("Treasurer", { hair: "variant62", body: "variant21", bg: 3 }),
          m("Secretary", { hair: "variant55", glasses: "variant03", body: "variant13", bg: 2 }),
        ],
        need: 2,
      },
    ],
    why: "The trust (amanah) a mosque board already carries: two of its three officers must agree.",
  },
  {
    id: "council",
    chip: "Church, pura or klenteng council",
    groups: [
      {
        label: "Council",
        people: [
          m("Elder", { hair: "variant42", beard: "variant03", body: "variant20", bg: 3 }),
          m("Chair", { hair: "variant30", body: "variant14", bg: 1 }),
          m("Treasurer", { hair: "variant49", glasses: "variant08", body: "variant19", bg: 2 }),
          m("Secretary", { hair: "variant23", body: "variant21", bg: 0 }),
          m("Member", { hair: "variant25", body: "variant13", bg: 1 }),
        ],
        need: 3,
      },
    ],
    why: "Many churches, Balinese temples and Chinese temples decide by a council vote: three of five.",
  },
  {
    id: "vihara",
    chip: "Buddhist vihara",
    groups: [
      {
        label: "Lay stewards",
        people: [
          m("Chair", { hair: "variant28", body: "variant14", bg: 1 }),
          m("Treasurer", { hair: "variant25", glasses: "variant11", body: "variant13", bg: 2 }),
          m("Secretary", { hair: "variant47", body: "variant21", bg: 3 }),
        ],
        need: 2,
      },
    ],
    watcher: m("Monk", { body: "variant12", bg: 3 }),
    why: "Monks do not handle money, so lay stewards hold the keys and the monk only watches.",
  },
  {
    id: "jewish",
    chip: "Jewish community",
    groups: [
      {
        label: "Collectors",
        people: [
          m("Collector", { hair: "variant60", beard: "variant02", body: "variant14", bg: 1 }),
          m("Collector", { hair: "variant39", body: "variant21", bg: 3 }),
        ],
        need: 2,
      },
      {
        label: "Distributors",
        people: [
          m("Distributor", { hair: "variant42", beard: "variant03", glasses: "variant03", body: "variant20", bg: 2 }),
          m("Distributor", { hair: "variant41", body: "variant13", bg: 0 }),
          m("Distributor", { hair: "variant15", body: "variant19", bg: 1 }),
        ],
        need: 3,
      },
    ],
    why: "Charity is collected by two people and handed out by three (Talmud, Bava Batra 8b).",
  },
];

const STEPS = [
  { title: "Your community names who holds the keys", body: "The same people who already look after the money." },
  { title: "A stage of work asks for its money", body: "With the invoice from the store attached." },
  { title: "Enough of them say yes", body: "One by one, until the agreed number is reached." },
  { title: "Only then is the store paid", body: "In rupiah, straight to the store. Nobody can skip ahead." },
];

const TICK_MS = 750;
const need = (w: Way) => w.groups.reduce((n, g) => n + g.need, 0);
/** Ticks spent on each step; the yes step gets one tick per approval and a beat to settle. */
const lengths = (w: Way) => [3, 3, need(w) + 2, 5];

function at(w: Way, tick: number) {
  const ls = lengths(w);
  let t = tick % ls.reduce((a, b) => a + b, 0);
  let step = 0;
  while (t >= ls[step]) t -= ls[step++];
  const yes = step < 2 ? 0 : step === 2 ? Math.min(t, need(w)) : need(w);
  return { step, yes, progress: (t + 1) / ls[step] };
}
const startOf = (w: Way, step: number) => lengths(w).slice(0, step).reduce((a, b) => a + b, 0);

function Person({ member, seed, agreed, watcher }: { member: Member; seed: string; agreed?: boolean; watcher?: boolean }) {
  return (
    <span className="flex w-20 flex-col items-center gap-1.5 text-center">
      <span
        className={cn(
          "relative grid size-16 place-items-center rounded-full border-2 transition-colors duration-300",
          watcher ? "border-dashed border-[color-mix(in_oklab,var(--ink)_35%,transparent)]" : agreed ? "border-primary" : "border-transparent",
        )}
      >
        <StewardFace seed={seed} look={member.look} size={56} className={cn("rounded-full transition-opacity duration-300", watcher && "opacity-80")} />
        <span className="absolute -right-1 -top-1 grid size-6 place-items-center rounded-full border border-border bg-background text-foreground">
          <HugeiconsIcon icon={watcher ? ViewIcon : Key01Icon} size={12} aria-hidden="true" />
        </span>
        <AnimatePresence>
          {agreed && (
            <motion.span
              key="yes"
              initial={{ scale: 0.4, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ type: "spring", bounce: 0.4, duration: 0.4 }}
              className="absolute -bottom-1 -right-1 grid size-6 place-items-center rounded-full bg-primary text-primary-foreground ring-2 ring-[var(--surface)]"
            >
              <HugeiconsIcon icon={Tick02Icon} size={13} strokeWidth={2.5} aria-hidden="true" />
            </motion.span>
          )}
        </AnimatePresence>
      </span>
      <span className="text-[13px] leading-tight text-muted-foreground">{watcher ? `${member.role}, watches` : member.role}</span>
    </span>
  );
}

const rise = { initial: { opacity: 0, y: 10 }, animate: { opacity: 1, y: 0 }, exit: { opacity: 0 }, transition: { duration: 0.35 } };

function Scene({ way, step, yes }: { way: Way; step: number; yes: number }) {
  let before = 0;
  return (
    <div className="flex h-full flex-col justify-center gap-7">
      <div className="flex flex-col items-center gap-4">
        {way.groups.map((g) => {
          const start = before;
          before += g.need;
          const done = Math.max(0, Math.min(yes - start, g.need));
          return (
            <div key={g.label} className="flex flex-col items-center gap-2">
              <div className="flex flex-wrap items-start justify-center gap-2">
                {g.people.map((p, i) => (
                  <Person key={`${way.id}-${g.label}-${i}`} member={p} seed={`${way.id}-${g.label}-${i}`} agreed={i < done} />
                ))}
                {way.watcher && <Person member={way.watcher} seed={`${way.id}-watcher`} watcher />}
              </div>
              <span className="text-[14px] text-muted-foreground">
                {g.label}: <b className="font-medium text-foreground">{g.need} of {g.people.length}</b> must agree
                {step >= 2 && <span className="mono text-foreground"> · {done} agreed</span>}
              </span>
            </div>
          );
        })}
      </div>

      <div className="flex min-h-[132px] flex-col gap-2">
        <AnimatePresence>
          {step >= 1 && (
            <motion.div key="invoice" {...rise} className="flex items-center gap-3 rounded-xl border border-border bg-card px-4 py-3">
              <HugeiconsIcon icon={Invoice01Icon} size={20} aria-hidden="true" />
              <span className="flex flex-1 flex-col leading-tight">
                <span className="text-[14px] font-medium">Stage 1 · Roofing materials</span>
                <span className="text-[12px] text-muted-foreground">Store invoice attached</span>
              </span>
              <span className="mono text-[13px]">Rp18,500,000</span>
            </motion.div>
          )}
          {step >= 3 && (
            <motion.div key="paid" {...rise} className="flex items-center gap-3 rounded-xl bg-primary px-4 py-3 text-primary-foreground">
              <HugeiconsIcon icon={Store01Icon} size={20} aria-hidden="true" />
              <span className="flex flex-1 flex-col leading-tight">
                <span className="text-[14px] font-medium">Paid to the hardware store</span>
                <span className="text-[12px] text-white/80">In rupiah, with a receipt anyone can check</span>
              </span>
              <HugeiconsIcon icon={Tick02Icon} size={18} strokeWidth={2.5} aria-hidden="true" />
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}

export function GovernanceStory() {
  const ref = React.useRef<HTMLElement>(null);
  const [wayIndex, setWayIndex] = React.useState(0);
  const [tick, setTick] = React.useState(0);
  const [inView, setInView] = React.useState(false);
  const [still, setStill] = React.useState(false);
  const way = WAYS[wayIndex];

  React.useEffect(() => {
    setStill(window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    const io = new IntersectionObserver(([e]) => setInView(e.isIntersecting), { threshold: 0.3 });
    if (ref.current) io.observe(ref.current);
    return () => io.disconnect();
  }, []);

  React.useEffect(() => {
    if (!inView || still) return;
    const id = window.setInterval(() => setTick((t) => t + 1), TICK_MS);
    return () => window.clearInterval(id);
  }, [inView, still]);

  const { step, yes, progress } = still ? { step: 3, yes: need(way), progress: 1 } : at(way, tick);

  return (
    <section id="governance" ref={ref} aria-labelledby="governance-h">
      <div className="wrap">
        <div className="mx-auto mb-8 max-w-2xl text-center">
          <h2 id="governance-h">Each community decides who says yes</h2>
          <p className="mt-4 text-[17px] leading-relaxed text-muted-foreground">
            Every house of worship already has its own way of agreeing on money. intereliJ follows that way: the money for a stage moves only when enough of the right people agree.
          </p>
        </div>

        <div className="mb-6 flex flex-wrap justify-center gap-2" role="tablist" aria-label="Choose a community">
          {WAYS.map((w, i) => (
            <button
              key={w.id}
              type="button"
              role="tab"
              aria-selected={i === wayIndex}
              onClick={() => {
                setWayIndex(i);
                setTick(0);
              }}
              className={cn(
                "inline-flex min-h-11 items-center rounded-full border px-4 text-[14px] font-medium transition-colors",
                i === wayIndex ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card text-foreground hover:bg-secondary",
              )}
            >
              {w.chip}
            </button>
          ))}
        </div>

        <div className="mx-auto grid w-full max-w-5xl grid-cols-1 overflow-hidden rounded-2xl border border-border bg-card lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]" role="tabpanel">
          <ol className="m-0 flex list-none flex-col gap-1 p-4 sm:p-6">
            {STEPS.map((s, i) => {
              const state = i < step ? "done" : i === step ? "now" : "next";
              return (
                <li key={s.title}>
                  <button
                    type="button"
                    onClick={() => setTick(startOf(way, i))}
                    className={cn("flex w-full gap-3 rounded-xl p-3 text-left transition-colors", state === "now" && "bg-secondary")}
                    aria-current={state === "now" ? "step" : undefined}
                  >
                    <span
                      className={cn(
                        "mono grid size-7 flex-none place-items-center rounded-full text-[13px] transition-colors",
                        state === "next" ? "border border-border text-muted-foreground" : "bg-primary text-primary-foreground",
                      )}
                    >
                      {state === "done" ? <HugeiconsIcon icon={Tick02Icon} size={13} strokeWidth={2.5} aria-hidden="true" /> : i + 1}
                    </span>
                    <span className="flex flex-1 flex-col gap-1">
                      <span className={cn("text-[16px] font-medium leading-snug", state === "next" && "text-muted-foreground")}>{s.title}</span>
                      <span className="text-[14px] leading-relaxed text-muted-foreground">{s.body}</span>
                      {state === "now" && !still && (
                        <span className="mt-1 h-0.5 w-full overflow-hidden rounded-full bg-[color-mix(in_oklab,var(--ink)_12%,transparent)]" aria-hidden="true">
                          <span className="block h-full rounded-full bg-primary transition-[width] duration-700 ease-linear" style={{ width: `${progress * 100}%` }} />
                        </span>
                      )}
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>
          <div className="flex min-h-[420px] flex-col gap-4 border-t border-border bg-surface p-5 sm:p-7 lg:border-l lg:border-t-0">
            <Scene way={way} step={step} yes={yes} />
          </div>
        </div>

        <p className="mx-auto mt-5 max-w-2xl text-center text-[14px] leading-relaxed text-muted-foreground">
          {way.why} Live today: the 2 of 3 board. The other ways are next on our list.
        </p>
      </div>
    </section>
  );
}
