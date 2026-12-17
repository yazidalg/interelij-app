"use client";

import * as React from "react";
import NumberFlow from "@number-flow/react";
import { AnimatePresence, motion } from "motion/react";
import { HugeiconsIcon } from "@hugeicons/react";
import { Exchange01Icon, QrCodeIcon, SquareLock02Icon, UserGroupIcon, Wallet01Icon } from "@hugeicons/core-free-icons";
import { GlobeCdn, type CdnArc, type CdnMarker } from "@/components/ui/cobe-globe-cdn";
import { PROGRAM, STAGES } from "@/lib/program";

/** #flow in one card: the copy and the program's figures beside a globe of the diaspora cities, with a
 *  feed of the flow's events (donation, escrow, approvals, Gaian, the shop's QR) sliding in at its foot.
 *  A donation swells its city on the globe; a payout swells Indonesia. The feed runs while the card is
 *  on screen and stands still under reduced motion. */

const HOME: [number, number] = [-7.8, 110.36];

const CITIES = {
  tpe: { location: [25.03, 121.56], name: "Taipei" },
  ruh: { location: [24.71, 46.68], name: "Riyadh" },
  hkg: { location: [22.32, 114.17], name: "Hong Kong" },
  tyo: { location: [35.68, 139.69], name: "Tokyo" },
  kul: { location: [3.14, 101.69], name: "Kuala Lumpur" },
  sel: { location: [37.57, 126.98], name: "Seoul" },
  dxb: { location: [25.2, 55.27], name: "Dubai" },
} satisfies Record<string, { location: [number, number]; name: string }>;
type City = keyof typeof CITIES;

const MARKERS: CdnMarker[] = [
  ...Object.entries(CITIES).map(([id, c]) => ({ id, location: c.location, region: c.name })),
  { id: "home", location: HOME, region: "Indonesia" },
];
const ARCS: CdnArc[] = (["ruh", "tpe", "tyo"] as City[]).map((id) => ({ id: `arc-${id}`, from: CITIES[id].location, to: HOME, label: "" }));

type Field = { text: string; mono?: boolean; dot?: boolean };
type FlowEvent = { title: string; icon: React.ComponentProps<typeof HugeiconsIcon>["icon"]; fields: Field[]; pulse: string };

const donation = (city: City, code: string, amount: string): FlowEvent => ({
  title: "Donation received",
  icon: Wallet01Icon,
  fields: [{ text: CITIES[city].name, dot: true }, { text: `${code} · ${amount}`, mono: true }],
  pulse: city,
});

const EVENTS: FlowEvent[] = [
  donation("tpe", "IJ-7K3F", "Rp1,250,000"),
  { title: "Locked in escrow", icon: SquareLock02Icon, fields: [{ text: "Trustless Work · stage 2" }], pulse: "tpe" },
  donation("ruh", "IJ-2M9Q", "Rp500,000"),
  donation("hkg", "IJ-8D4V", "Rp2,000,000"),
  { title: "Board approval", icon: UserGroupIcon, fields: [{ text: "Board chair · 1 of 3" }], pulse: "home" },
  donation("tyo", "IJ-5TXA", "Rp750,000"),
  { title: "Board approval", icon: UserGroupIcon, fields: [{ text: "Treasurer · 2 of 3" }], pulse: "home" },
  { title: "USDC to rupiah", icon: Exchange01Icon, fields: [{ text: "Gaian · Rp18,500,000", mono: true }], pulse: "home" },
  { title: "Paid to store QR", icon: QrCodeIcon, fields: [{ text: "Hardware store" }, { text: "tx 7c3f…a91e", mono: true }], pulse: "home" },
  donation("kul", "IJ-3HRW", "Rp1,000,000"),
  donation("dxb", "IJ-6NBE", "Rp400,000"),
  donation("sel", "IJ-9PLC", "Rp600,000"),
];

const VISIBLE = 4;
const STEP_MS = 1900;

const INK: [number, number, number] = [6 / 255, 82 / 255, 92 / 255];
// cobe faces longitude 3π/2 − phi: start just east of Indonesia so the spin carries the view west
const START_PHI = (3 * Math.PI) / 2 - (125 * Math.PI) / 180;

const fmt = { style: "currency", currency: "IDR", currencyDisplay: "narrowSymbol", maximumFractionDigits: 0 } as const;
const paid = STAGES.filter((s) => s.status === "cair").reduce((n, s) => n + s.amount, 0);

function EventCard({ ev }: { ev: FlowEvent }) {
  return (
    <div className="rounded-xl border border-border bg-[color-mix(in_oklab,var(--card)_80%,transparent)] p-1.5 shadow-sm backdrop-blur-sm">
      <p className="flex items-center gap-1.5 px-1.5 pb-1.5 pt-0.5 text-[13px] font-medium">
        <HugeiconsIcon icon={ev.icon} size={14} aria-hidden="true" />
        {ev.title}
      </p>
      <div className="flex flex-col gap-1">
        {ev.fields.map((f) => (
          <span key={f.text} className="flex items-center gap-2 rounded-lg border border-border bg-card px-2.5 py-1.5 text-[13px]">
            {f.dot && <span className="size-1.5 flex-none rounded-full bg-primary" aria-hidden="true" />}
            <span className={f.mono ? "mono truncate" : "truncate"}>{f.text}</span>
          </span>
        ))}
      </div>
    </div>
  );
}

export function FlowGlobe() {
  const cardRef = React.useRef<HTMLDivElement>(null);
  const [inView, setInView] = React.useState(false);
  // the figures count up the first time the card is seen, and stay
  const [counted, setCounted] = React.useState(false);
  const [still, setStill] = React.useState(false);
  // newest first; `n` counts every event shown so each card keeps its own key across loops
  const [feed, setFeed] = React.useState(() => Array.from({ length: VISIBLE }, (_, i) => ({ n: VISIBLE - 1 - i })));
  const [pulse, setPulse] = React.useState<{ id: string; at: number }>();

  React.useEffect(() => {
    setStill(window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    const io = new IntersectionObserver(
      ([e]) => {
        setInView(e.isIntersecting);
        if (e.isIntersecting) setCounted(true);
      },
      { threshold: 0.3 },
    );
    if (cardRef.current) io.observe(cardRef.current);
    return () => io.disconnect();
  }, []);

  React.useEffect(() => {
    if (!inView || still) return;
    const id = window.setInterval(() => {
      setFeed((f) => [{ n: f[0].n + 1 }, ...f].slice(0, VISIBLE));
    }, STEP_MS);
    return () => window.clearInterval(id);
  }, [inView, still]);

  // each new event swells its place on the globe
  const newest = feed[0].n;
  React.useEffect(() => {
    if (newest >= VISIBLE) setPulse({ id: EVENTS[newest % EVENTS.length].pulse, at: newest });
  }, [newest]);

  const shown = counted || still;

  return (
    <div
      ref={cardRef}
      className="bridge-frame grid gap-8 p-6 sm:p-10 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:items-center lg:gap-6 xl:min-h-0 xl:flex-1 xl:px-14"
      data-visual
    >
      <div className="relative z-10 flex flex-col gap-8">
        <div className="flex flex-col gap-4">
          <h2 id="flow-h" className="text-[clamp(30px,3.3vw,44px)]">
            Funds move stage by stage. <span className="muted">No one can release them alone.</span>
          </h2>
          <p className="max-w-[48ch] text-[17px] leading-relaxed text-muted-foreground">
            USDC from donors is locked in a Trustless Work escrow contract. Once the approval target is met, a licensed payout partner converts it to local currency and pays the store's QR code (today Gaian, in rupiah).
          </p>
        </div>
        <dl className="m-0 grid grid-cols-1 gap-x-6 gap-y-5 sm:grid-cols-3 lg:grid-cols-1">
          {[
            { label: "Held in escrow", value: <NumberFlow value={shown ? PROGRAM.raised : 0} locales="en-US" format={fmt} /> },
            { label: "Released to stores", value: <NumberFlow value={shown ? paid : 0} locales="en-US" format={fmt} /> },
            {
              label: "Approvals per stage",
              value: (
                <>
                  <NumberFlow value={shown ? PROGRAM.target : 0} /> of {PROGRAM.approvers}
                </>
              ),
            },
          ].map((s) => (
            <div key={s.label} className="flex flex-col gap-1.5">
              <dt className="text-[12px] font-medium uppercase tracking-[0.06em] text-muted-foreground">{s.label}</dt>
              <dd className="mono m-0 text-[clamp(22px,2.2vw,30px)] leading-none">{s.value}</dd>
            </div>
          ))}
        </dl>
      </div>

      <div className="relative min-h-[470px] sm:min-h-[500px] lg:h-full lg:min-h-[480px]">
        <div
          className="absolute left-1/2 top-1/2 w-[min(100%,560px)] -translate-x-1/2 -translate-y-1/2 max-sm:top-0 max-sm:w-[min(100%,360px)] max-sm:translate-y-0"
          role="img"
          aria-label="Donation map: donors in Taipei, Riyadh, Hong Kong, Tokyo, Kuala Lumpur, Dubai and Seoul send USDC to escrow for houses of worship in Asia Pacific"
        >
          <GlobeCdn
            markers={MARKERS}
            arcs={ARCS}
            phi={START_PHI}
            theta={0.32}
            speed={0.0012}
            labels={false}
            pulse={pulse}
            baseColor={[0.98, 0.985, 0.98]}
            markerColor={INK}
            arcColor={INK}
            glowColor={[0.95, 0.965, 0.96]}
          />
        </div>

        <ol
          aria-label="Sample events in the fund flow"
          className="absolute bottom-0 right-0 m-0 flex h-[220px] w-[210px] list-none flex-col gap-2 overflow-hidden p-0 [mask-image:linear-gradient(to_bottom,#000_62%,transparent)] sm:h-[300px] sm:w-[250px] lg:-right-4"
        >
          <AnimatePresence initial={false} mode="popLayout">
            {feed.map(({ n }) => (
              <motion.li
                key={n}
                layout
                initial={{ opacity: 0, y: -16, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, transition: { duration: 0.2 } }}
                transition={{ type: "spring", bounce: 0.18, duration: 0.6 }}
              >
                <EventCard ev={EVENTS[n % EVENTS.length]} />
              </motion.li>
            ))}
          </AnimatePresence>
        </ol>
      </div>
    </div>
  );
}
