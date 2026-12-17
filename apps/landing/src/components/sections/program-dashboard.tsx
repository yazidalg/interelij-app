"use client";

import NumberFlow from "@number-flow/react";
import { motion } from "motion/react";
import { HugeiconsIcon } from "@hugeicons/react";
import { CheckmarkCircle02Icon, Clock01Icon, SquareLock02Icon, Wallet01Icon, File01Icon } from "@hugeicons/core-free-icons";
import BentoCard, { type BentoTab } from "@/components/ui/bento-card";
import { PROGRAM, STAGES, STATUS_LABEL, rupiah, type Approval, type Stage } from "@/lib/program";

const DONATIONS = [
  { code: "IJ-7K3F", amount: 1_250_000 },
  { code: "IJ-2M9Q", amount: 500_000 },
  { code: "IJ-8D4V", amount: 2_000_000 },
  { code: "IJ-5TXA", amount: 750_000 },
];

const fmt = { style: "currency", currency: "IDR", currencyDisplay: "narrowSymbol", maximumFractionDigits: 0 } as const;

const STAGE_ICON = { cair: CheckmarkCircle02Icon, menunggu: Clock01Icon, terkunci: SquareLock02Icon } as const;

function ApprovalRow({ a }: { a: Approval }) {
  const done = a.status === "setuju";
  return (
    <li className="flex items-center justify-between gap-3 border-b border-border/60 py-2.5 last:border-b-0">
      <span className="flex items-center gap-2.5">
        <span className={done ? "size-2 rounded-full bg-primary" : "size-2 rounded-full border border-[color-mix(in_oklab,var(--ink)_40%,transparent)]"} aria-hidden="true" />
        <span className="text-[14px]">{a.role}</span>
      </span>
      <span className="text-right text-[13px] text-muted-foreground">
        {a.status === "setuju" ? `Approved · ${a.time}` : a.status === "tidak-perlu" ? "Not needed" : "Pending"}
      </span>
    </li>
  );
}

function StagePanel({ stage }: { stage: Stage }) {
  const share = (stage.approved / PROGRAM.target) * 100;
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3 rounded-xl border border-border/60 bg-linear-to-br from-background to-muted/40 p-4">
        <div className="flex flex-col gap-1">
          <span className="text-[13px] font-medium text-muted-foreground">Stage {stage.no}</span>
          <span className="text-[20px] font-medium leading-none tracking-tight">{stage.name}</span>
        </div>
        <span className="mono text-[22px] leading-none">
          <NumberFlow value={stage.amount} locales="en-US" format={fmt} />
        </span>
        <div className="flex w-full flex-col gap-1.5">
          <div className="h-1 w-full overflow-hidden rounded-full bg-muted">
            <motion.div initial={{ width: 0 }} animate={{ width: `${Math.min(share, 100)}%` }} className="h-full rounded-full bg-primary" />
          </div>
          <span className="text-[12px] text-muted-foreground">
            {stage.approved} of {PROGRAM.target} required approvals
          </span>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
        <ul>
          {stage.approvals.map((a) => (
            <ApprovalRow key={a.role} a={a} />
          ))}
        </ul>
        <div className="grid grid-cols-2 gap-2 md:grid-cols-1">
          <div className="rounded-xl border border-border/60 p-3">
            <span className="block text-[12px] text-muted-foreground">Payout via Gaian</span>
            <span className="mt-0.5 block text-[14px] leading-snug">{stage.payout}</span>
            {stage.tx && <span className="mono mt-0.5 block text-[12px] text-muted-foreground">tx {stage.tx}</span>}
          </div>
          <div className="flex items-center justify-between gap-2 rounded-xl border border-border/60 p-3">
            <span className="flex flex-col">
              <span className="text-[12px] text-muted-foreground">Objections, ZK-proven</span>
              <span className="mono text-[14px]">
                <NumberFlow value={stage.objections} /> of {PROGRAM.donors}
              </span>
            </span>
            {stage.nota && <HugeiconsIcon icon={File01Icon} size={16} className="opacity-30" aria-hidden="true" />}
          </div>
        </div>
      </div>
    </div>
  );
}

function DonationsPanel() {
  return (
    <div className="overflow-hidden rounded-xl border border-border/60">
      <div className="flex items-center justify-between border-b border-border/60 bg-muted/30 px-3 py-2">
        <span className="text-[12px] font-semibold uppercase tracking-wider text-muted-foreground">Receipt codes</span>
        <span className="mono text-[12px] text-muted-foreground">{rupiah(PROGRAM.raised)}</span>
      </div>
      <ul className="p-1">
        {DONATIONS.map((d) => (
          <li key={d.code} className="flex items-center justify-between gap-3 rounded-lg p-2.5 transition-colors hover:bg-muted/40">
            <span className="mono text-[14px]">{d.code}</span>
            <span className="mono text-[14px] text-muted-foreground">{rupiah(d.amount)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

const TABS: BentoTab[] = [
  ...STAGES.map((s) => ({
    id: s.id,
    label: s.name,
    icon: STAGE_ICON[s.status],
    badge: STATUS_LABEL[s.status],
    header: `Stage ${s.no} · ${STATUS_LABEL[s.status]}`,
    description: s.nota ? `Receipts and budget: ${s.nota}` : "Receipts and budget are uploaded when the stage is submitted",
    content: <StagePanel stage={s} />,
  })),
  {
    id: "donasi",
    label: "Donations",
    icon: Wallet01Icon,
    badge: String(PROGRAM.donors),
    header: "Incoming donations",
    description: "Donor names never appear, only receipt codes.",
    content: <DonationsPanel />,
  },
];

/** The program's public dashboard as a bento card: its stages and incoming donations as tabs of one
 *  app window. The tabs open in turn every 4.5 s (a click jumps); NumberFlow rolls the figures that change. */
export function ProgramDashboard() {
  return (
    <section id="program" aria-labelledby="program-h">
      <div className="wrap">
        <div className="head">
          <h2 id="program-h">
            A public dashboard for every program. <span className="muted">Anyone can check it.</span>
          </h2>
        </div>
        <BentoCard
          className="xl:min-h-0 xl:flex-1"
          eyebrow={`${PROGRAM.name} · Collective trust preset`}
          title={
            <>
              Raised <span className="mono">{rupiah(PROGRAM.raised)}</span> from {PROGRAM.donors} donors. Each stage is released once {PROGRAM.target} of{" "}
              {PROGRAM.approvers} board members approve.
            </>
          }
          windowLabel="interelij.app/roof-renovation"
          tabs={TABS}
          autoPlay={4500}
        />
      </div>
    </section>
  );
}
