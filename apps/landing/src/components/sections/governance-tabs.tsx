"use client";

import * as React from "react";
import { AnimatePresence, motion } from "motion/react";
import { HugeiconsIcon } from "@hugeicons/react";
import { Add01Icon, Exchange01Icon, SquareLock02Icon, Tick02Icon, UserGroupIcon, UserIcon, ViewIcon } from "@hugeicons/core-free-icons";
import { BentoGridShowcase } from "@/components/ui/bento-grid";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";

type Group = { label: string; approvers: number; target: number };
type Preset = {
  id: string;
  tab: string;
  title: string;
  body: string;
  basis: string;
  groups: Group[];
  observer?: string;
  fits: string;
};

const PRESETS = {
  amanah: {
    id: "amanah",
    tab: "Collective trust",
    title: "Release each stage with 2 of 3 board members",
    body: "For mosque boards (takmir), UPZ and LAZ that already decide on funds together.",
    basis: "The trust (amanah) placed in mosque boards, UPZ and LAZ",
    groups: [{ label: "Chair, treasurer, secretary", approvers: 3, target: 2 }],
    fits: "Mosques, prayer rooms, UPZ",
  },
  duaTiga: {
    id: "dua-tiga",
    tab: "2 collectors, 3 distributors",
    title: "Separate collecting from distributing",
    body: "Two people confirm what comes in; three others approve what goes out.",
    basis: "Talmud, Bava Batra 8b",
    groups: [
      { label: "Collectors", approvers: 2, target: 2 },
      { label: "Distributors", approvers: 3, target: 3 },
    ],
    fits: "Jewish communities, social foundations",
  },
  tanpaKunci: {
    id: "tanpa-kunci",
    tab: "Clergy without keys",
    title: "Hand the keys to lay stewards",
    body: "Clergy can watch, but approvals are held by the foundation and lay stewards.",
    basis: "Vinaya: monks assisted by lay stewards (kappiya)",
    groups: [{ label: "Foundation and lay stewards", approvers: 3, target: 2 }],
    observer: "Clergy",
    fits: "Buddhist viharas, religious foundations",
  },
  majelis: {
    id: "majelis",
    tab: "Council approval",
    title: "Approve each stage through a council",
    body: "A church council, Balinese temple custodians or a Chinese temple board decide by majority vote.",
    basis: "Governance of churches, pura and klenteng",
    groups: [{ label: "Council members", approvers: 5, target: 3 }],
    fits: "Churches, Hindu pura, Chinese klenteng",
  },
} satisfies Record<string, Preset>;

const TICK_MS = 650;
const HOLD = 4; // ticks the "Released" state stays before the round starts over

/** Where a preset is in its round at a given tick: approvals light one by one, group after group,
 *  then the stage is released and holds before starting over. */
function round(preset: Preset, tick: number) {
  const need = preset.groups.reduce((n, g) => n + g.target, 0);
  const phase = tick % (need + 1 + HOLD);
  return { lit: Math.min(phase, need), released: phase > need };
}

const describe = (p: Preset) =>
  `${p.tab}: ${p.groups.map((g) => `${g.target} of ${g.approvers} ${g.label.toLowerCase()}`).join(", then ")}${p.observer ? `, ${p.observer.toLowerCase()} as observer` : ""}`;

type Tone = "light" | "dark";

function Seat({ on, tone, size = "md" }: { on: boolean; tone: Tone; size?: "sm" | "md" | "lg" }) {
  return (
    <span
      className={cn(
        "grid flex-none place-items-center rounded-full border transition-colors duration-300",
        size === "lg" ? "size-14" : size === "sm" ? "size-9" : "size-11",
        tone === "dark"
          ? on
            ? "border-white bg-white text-primary"
            : "border-white/30 bg-white/5 text-white/70"
          : on
            ? "border-primary bg-primary text-primary-foreground"
            : "border-border bg-card text-muted-foreground",
      )}
    >
      <motion.span key={on ? "on" : "off"} initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ duration: 0.25 }}>
        <HugeiconsIcon icon={on ? Tick02Icon : UserIcon} size={size === "lg" ? 20 : 16} strokeWidth={on ? 2.5 : 1.8} aria-hidden="true" />
      </motion.span>
    </span>
  );
}

/** A preset's approver groups, lit up to the tick. */
function Approvers({ preset, tick, tone = "light", size }: { preset: Preset; tick: number; tone?: Tone; size?: "sm" | "md" | "lg" }) {
  const { lit } = round(preset, tick);
  let before = 0;
  return (
    <div className="flex flex-col items-center gap-3" role="img" aria-label={describe(preset)}>
      {preset.groups.map((g, gi) => {
        const start = before;
        before += g.target;
        const done = Math.max(0, Math.min(lit - start, g.target));
        return (
          <div key={g.label} className="flex flex-col items-center gap-2">
            {gi > 0 && <span className={cn("-mt-1 h-3 w-px", tone === "dark" ? "bg-white/30" : "bg-[color-mix(in_oklab,var(--ink)_30%,transparent)]")} aria-hidden="true" />}
            <div className="flex items-center gap-2">
              {Array.from({ length: g.approvers }, (_, i) => (
                <Seat key={i} on={i < done} tone={tone} size={size} />
              ))}
            </div>
            <span className={cn("text-[12px]", tone === "dark" ? "text-white/75" : "text-muted-foreground")}>
              {g.label} · <span className={cn("mono", tone === "dark" ? "text-white" : "text-foreground")}>{done}/{g.target}</span>
            </span>
          </div>
        );
      })}
    </div>
  );
}

function Released({ show, tone = "light", className }: { show: boolean; tone?: Tone; className?: string }) {
  return (
    <AnimatePresence>
      {show && (
        <motion.span
          initial={{ opacity: 0, y: -4, scale: 0.9 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0 }}
          transition={{ type: "spring", bounce: 0.3, duration: 0.5 }}
          className={cn(
            "absolute inline-flex h-6 items-center gap-1 rounded-full px-2.5 text-[12px] font-medium",
            tone === "dark" ? "bg-white text-primary" : "bg-primary text-primary-foreground",
            className,
          )}
        >
          <HugeiconsIcon icon={Tick02Icon} size={12} strokeWidth={2.5} aria-hidden="true" />
          Released
        </motion.span>
      )}
    </AnimatePresence>
  );
}

const DOTS = "bg-[radial-gradient(color-mix(in_oklab,var(--ink)_12%,transparent)_1px,transparent_1px)] [background-size:14px_14px]";
const DOTS_DARK = "bg-[radial-gradient(rgb(255_255_255/0.14)_1px,transparent_1px)] [background-size:14px_14px]";

function Meta({ p, tone = "light" }: { p: Preset; tone?: Tone }) {
  return (
    <dl className={cn("m-0 flex flex-col gap-1 border-t pt-3 text-[13px]", tone === "dark" ? "border-white/20 text-white/70" : "border-border text-muted-foreground")}>
      <div className="flex gap-2">
        <dt className="flex-none">Fits</dt>
        <dd className={cn("m-0", tone === "dark" ? "text-white" : "text-foreground")}>{p.fits}</dd>
      </div>
      <div className="flex gap-2">
        <dt className="flex-none">Basis</dt>
        <dd className={cn("m-0", tone === "dark" ? "text-white" : "text-foreground")}>{p.basis}</dd>
      </div>
    </dl>
  );
}

// --- the six slots

function EscrowCard() {
  const steps = [
    { icon: UserGroupIcon, label: "Approvers" },
    { icon: SquareLock02Icon, label: "Escrow" },
    { icon: Exchange01Icon, label: "Local currency" },
  ];
  return (
    <Card className="flex h-full flex-col">
      <CardHeader className="pb-4">
        <CardTitle className="text-[19px]">One escrow, any council</CardTitle>
        <CardDescription className="text-[14px] leading-relaxed">
          A preset writes who approves and how many approvals each stage needs into a Trustless Work escrow on Stellar.
        </CardDescription>
      </CardHeader>
      <div className="mt-auto flex items-start justify-center gap-3 px-6 pb-6">
        {steps.map((s, i) => (
          <React.Fragment key={s.label}>
            {i > 0 && <span className="mt-6 h-px w-8 border-t border-dashed border-[color-mix(in_oklab,var(--ink)_35%,transparent)]" aria-hidden="true" />}
            <span className="flex flex-col items-center gap-1.5">
              <span className="grid size-12 place-items-center rounded-full bg-muted">
                <HugeiconsIcon icon={s.icon} size={20} className="text-foreground" aria-hidden="true" />
              </span>
              <span className="mono text-[11px] text-muted-foreground">{s.label}</span>
            </span>
          </React.Fragment>
        ))}
      </div>
    </Card>
  );
}

function FaithTagsCard() {
  const tags = ["Mosques", "Churches", "Buddhist viharas", "Hindu pura", "Chinese klenteng", "Synagogues"];
  return (
    <Card className="flex h-full flex-col justify-center gap-4 p-6">
      <p className="text-[13px] text-muted-foreground">Made for every house of worship</p>
      <ul className="m-0 flex list-none flex-wrap gap-2 p-0">
        {tags.map((t, i) => (
          <li
            key={t}
            className={cn(
              "inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-[14px]",
              i % 2 === 0 ? "border border-[color-mix(in_oklab,var(--ink)_30%,transparent)] text-foreground" : "bg-secondary text-foreground",
            )}
          >
            {t}
            {i % 2 === 0 && <HugeiconsIcon icon={Add01Icon} size={12} aria-hidden="true" />}
          </li>
        ))}
      </ul>
    </Card>
  );
}

function CollectiveTrustCard({ tick }: { tick: number }) {
  const p = PRESETS.amanah;
  return (
    <Card className={cn("relative flex h-full min-h-[420px] flex-col overflow-hidden border-transparent bg-primary text-primary-foreground", DOTS_DARK)}>
      <div className="absolute left-6 top-6 z-10 rounded-lg bg-white/10 px-3 py-1.5 backdrop-blur-sm">
        <p className="text-[20px] font-semibold tracking-tight">{p.tab}.</p>
      </div>
      <Released show={round(p, tick).released} tone="dark" className="right-6 top-7" />
      <div className="flex flex-1 items-center justify-center px-6 pb-4 pt-24">
        <Approvers preset={p} tick={tick} tone="dark" size="lg" />
      </div>
      <div className="flex flex-col gap-3 bg-gradient-to-t from-black/15 to-transparent p-6 pt-10">
        <h3 className="text-[22px] font-medium leading-tight tracking-tight">{p.title}</h3>
        <p className="text-[15px] leading-relaxed text-white/80">{p.body}</p>
        <Meta p={p} tone="dark" />
      </div>
    </Card>
  );
}

function CollectorsCard({ tick }: { tick: number }) {
  const p = PRESETS.duaTiga;
  return (
    <Card className="relative flex h-full flex-col overflow-hidden">
      <div className={cn("relative flex flex-1 items-center justify-center bg-surface px-6 py-6", DOTS)}>
        <Approvers preset={p} tick={tick} size="sm" />
        <Released show={round(p, tick).released} className="right-4 top-4" />
      </div>
      <div className="border-t border-border bg-gradient-to-t from-[color-mix(in_oklab,var(--ink)_10%,var(--card))] to-card px-5 py-4">
        <p className="text-[18px] font-semibold leading-snug">{p.title}</p>
        <p className="mt-1 text-[13px] text-muted-foreground">
          {p.tab} · {p.basis}
        </p>
      </div>
    </Card>
  );
}

function CouncilCard({ tick }: { tick: number }) {
  const p = PRESETS.majelis;
  const { lit, released } = round(p, tick);
  return (
    <Card className="relative flex h-full flex-col justify-between gap-8 border-transparent bg-[color-mix(in_oklab,var(--ink)_9%,var(--bg))] p-6">
      <div className="flex items-start justify-between">
        <HugeiconsIcon icon={UserGroupIcon} size={32} className="text-primary" aria-hidden="true" />
        <Released show={released} className="right-6 top-6" />
      </div>
      <div className="flex flex-col gap-5">
        <div className="flex gap-1.5" role="img" aria-label={describe(p)}>
          {Array.from({ length: p.groups[0].approvers }, (_, i) => (
            <span key={i} className={cn("h-2 flex-1 rounded-full transition-colors duration-300", i < lit ? "bg-primary" : "bg-[color-mix(in_oklab,var(--ink)_15%,transparent)]")} />
          ))}
        </div>
        <div>
          <p className="text-[clamp(52px,5vw,72px)] font-semibold leading-none tracking-tight text-primary">
            3<span className="text-[0.5em] font-medium text-muted-foreground"> of 5</span>
          </p>
          <p className="mt-2 text-[17px] font-medium">{p.tab}</p>
          <p className="mt-1 text-[14px] leading-relaxed text-muted-foreground">{p.body}</p>
        </div>
        <Meta p={p} />
      </div>
    </Card>
  );
}

function ClergyCard({ tick }: { tick: number }) {
  const p = PRESETS.tanpaKunci;
  const { lit } = round(p, tick);
  // the stewards and the watching clergy, scattered in the corner like a constellation
  const seats = [
    { cls: "left-14 top-2", on: lit > 0 },
    { cls: "left-2 top-14", on: lit > 1 },
    { cls: "left-20 top-[84px]", on: false },
  ];
  return (
    <Card className="relative h-full min-h-[230px] overflow-hidden p-6 pb-32 sm:pb-6">
      <CardTitle className="text-[19px]">{p.tab}</CardTitle>
      <CardDescription className="mt-1.5 text-[14px] leading-relaxed sm:max-w-[60%]">{p.body}</CardDescription>
      <p className="mt-3 text-[12px] text-muted-foreground sm:max-w-[60%]">{p.basis}</p>
      <div className="absolute bottom-2 right-2 h-32 w-36" role="img" aria-label={describe(p)}>
        {seats.map((s, i) => (
          <span key={i} className={cn("absolute", s.cls)}>
            <Seat on={s.on} tone="light" size="sm" />
          </span>
        ))}
        <span className="absolute left-[100px] top-8 grid size-9 place-items-center rounded-full border border-dashed border-[color-mix(in_oklab,var(--ink)_40%,transparent)] bg-card text-muted-foreground" title={`${p.observer}, observer`}>
          <HugeiconsIcon icon={ViewIcon} size={16} aria-hidden="true" />
        </span>
      </div>
    </Card>
  );
}

/** Four governance presets and the escrow they write to, as a bento grid. The approval scenes play one
 *  round each on a loop while the section is on screen (a finished round under reduced motion). */
export function GovernanceTabs() {
  const ref = React.useRef<HTMLElement>(null);
  const [tick, setTick] = React.useState(0);
  const [inView, setInView] = React.useState(false);
  const [still, setStill] = React.useState(false);

  React.useEffect(() => {
    setStill(window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    const io = new IntersectionObserver(([e]) => setInView(e.isIntersecting), { threshold: 0.2 });
    if (ref.current) io.observe(ref.current);
    return () => io.disconnect();
  }, []);

  React.useEffect(() => {
    if (!inView || still) return;
    const id = window.setInterval(() => setTick((t) => t + 1), TICK_MS);
    return () => window.clearInterval(id);
  }, [inView, still]);

  // under reduced motion every scene shows its finished round; otherwise the cards start a beat apart
  const at = (p: Preset, offset: number) => (still ? p.groups.reduce((n, g) => n + g.target, 0) + 1 : tick + offset);

  return (
    <section id="governance" ref={ref} aria-labelledby="governance-h">
      <div className="wrap">
        <div className="mx-auto mb-10 max-w-2xl text-center max-sm:mb-8">
          <h2 id="governance-h">Cross-faith governance presets</h2>
          <p className="mt-4 text-[17px] leading-relaxed text-muted-foreground">
            Every community already has its own way of deciding on funds. A preset writes it into the escrow: who approves, and how many approvals a stage needs before it is released.
          </p>
        </div>
        <BentoGridShowcase
          integrations={<EscrowCard />}
          mainFeature={<CollectiveTrustCard tick={at(PRESETS.amanah, 0)} />}
          featureTags={<FaithTagsCard />}
          secondaryFeature={<CollectorsCard tick={at(PRESETS.duaTiga, 2)} />}
          statistic={<CouncilCard tick={at(PRESETS.majelis, 4)} />}
          journey={<ClergyCard tick={at(PRESETS.tanpaKunci, 6)} />}
        />
      </div>
    </section>
  );
}
