"use client";

import * as React from "react";
import NumberFlow from "@number-flow/react";
import { AnimatePresence, motion } from "motion/react";
import { Button } from "@/components/ui/button";

type Phase = "idle" | "proving" | "accepted" | "rejected";

const POINTS = [
  "One vote per donor per stage, enforced by a nullifier.",
  "The proof is made in the browser and verified by a Soroban contract.",
  "If objections pass a third of donors, that stage's release is held for review.",
];

/** The donor's objection, proven with ZK. A click runs the flow: the proof is made, the contract
 *  accepts it and the count rises; a second objection from the same donor is refused (its nullifier). */
export function PrivacyZK() {
  const [count, setCount] = React.useState(1);
  const [phase, setPhase] = React.useState<Phase>("idle");
  const [voted, setVoted] = React.useState(false);
  const donors = 14;
  const limit = 5;

  const object = () => {
    if (phase === "proving") return;
    if (voted) {
      setPhase("rejected");
      return;
    }
    setPhase("proving");
    window.setTimeout(() => {
      setCount((c) => c + 1);
      setVoted(true);
      setPhase("accepted");
    }, 1000);
  };

  const status: Record<Phase, string> = {
    idle: "The proof is made on your device. Your identity is never sent.",
    proving: "Creating a donor membership proof",
    accepted: "Accepted by the Soroban contract. Your objection counts.",
    rejected: "Rejected: this nullifier was already used on stage 2.",
  };

  return (
    <section id="privacy" className="ground-surface" aria-labelledby="privacy-h">
      <div className="wrap">
        <div className="head">
          <h2 id="privacy-h">
            Donor objections with ZK proofs. <span className="muted">Identities stay hidden.</span>
          </h2>
        </div>
        <div className="split fill">
          <div className="split__text">
            <ul className="flex flex-col">
              {POINTS.map((p) => (
                <li key={p} className="border-b border-border py-4 text-[17px] leading-relaxed first:pt-0">
                  {p}
                </li>
              ))}
            </ul>
            <p className="mt-6 text-[16px]">
              Anonymity grows with the number of donors: with only five donors, the protection is still thin.
            </p>
          </div>
          <div className="zk-panel" data-ui>
            <p className="text-[13px] font-medium text-muted-foreground">Stage 2 · Builders' wages</p>
            <p className="mt-1 text-[20px] font-medium tracking-tight">Verified objections</p>
            <p className="mono mt-5 text-[38px] leading-none max-sm:text-[28px]">
              <NumberFlow value={count} /> <span className="text-[18px] text-muted-foreground">of {donors} donors</span>
            </p>
            <div className="relative mt-5 h-2.5 rounded-full bg-secondary" aria-hidden="true">
              <motion.div className="h-full rounded-full bg-primary" animate={{ width: `${(count / donors) * 100}%` }} transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }} />
              <span className="absolute -top-1.5 h-[22px] w-0.5 bg-foreground" style={{ left: `${(limit / donors) * 100}%` }} />
            </div>
            <p className="mt-2 text-[14px] text-muted-foreground">Review threshold: {limit} objections, a third of donors</p>
            <Button variant="secondary" className="mt-6 w-full" onClick={object} disabled={phase === "proving"}>
              Send an anonymous objection
            </Button>
            <div className="mt-4 flex min-h-11 items-center gap-2.5 text-[15px]" role="status" aria-live="polite">
              <AnimatePresence mode="wait" initial={false}>
                <motion.span
                  key={phase}
                  className="flex items-center gap-2.5"
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.15 }}
                >
                  {phase === "proving" && (
                    <motion.span className="size-4 rounded-full border-2 border-border border-t-primary" animate={{ rotate: 360 }} transition={{ duration: 1, ease: "linear", repeat: Infinity }} aria-hidden="true" />
                  )}
                  {phase === "accepted" && (
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" aria-hidden="true">
                      <path d="M5 12.5l4.5 4.5L19 7.5" />
                    </svg>
                  )}
                  <span className={phase === "idle" ? "text-muted-foreground" : ""}>{status[phase]}</span>
                </motion.span>
              </AnimatePresence>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
