"use client";

import React, { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import { HugeiconsIcon } from "@hugeicons/react";
import { cn } from "@/lib/utils";

export interface BentoTab {
  id: string;
  label: string;
  icon: React.ComponentProps<typeof HugeiconsIcon>["icon"];
  badge?: string;
  header: string;
  description: string;
  content: React.ReactNode;
}

interface BentoCardProps {
  eyebrow: string;
  title: React.ReactNode;
  tabs: BentoTab[];
  /** Label in the window's title bar. */
  windowLabel?: string;
  /** Milliseconds each tab stays open before the next one; omit to stay on the clicked tab. */
  autoPlay?: number;
  className?: string;
}

/** A card holding a layered app window: a sidebar of tabs and the open tab's panel, which bleeds off
 *  the card's right and bottom edge. Panels should keep clear of the right edge (pr-* on content). */
const BentoCard = ({ eyebrow, title, tabs, windowLabel = "Workspace", autoPlay, className }: BentoCardProps) => {
  const [activeId, setActiveId] = useState(tabs[0]?.id);
  const activeTab = tabs.find((t) => t.id === activeId) ?? tabs[0];
  const cardRef = useRef<HTMLDivElement>(null);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [onScreen, setOnScreen] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  // the loop: the active tab's progress line fills, and its animationend opens the next tab
  const playing = !!autoPlay && !reducedMotion;
  const paused = hovered || focused || !onScreen;
  const next = () => {
    const i = tabs.findIndex((t) => t.id === activeTab.id);
    setActiveId(tabs[(i + 1) % tabs.length].id);
  };

  useEffect(() => {
    if (!autoPlay) return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReducedMotion(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    const io = new IntersectionObserver(([e]) => setOnScreen(e.isIntersecting), { threshold: 0.35 });
    if (cardRef.current) io.observe(cardRef.current);
    return () => {
      mq.removeEventListener("change", sync);
      io.disconnect();
    };
  }, [autoPlay]);

  return (
    <div className={cn("flex w-full items-center justify-center antialiased", className)}>
      <style>{`@keyframes bento-progress { from { transform: scaleX(0); } to { transform: scaleX(1); } }`}</style>
      <div
        ref={cardRef}
        onPointerEnter={(e) => e.pointerType === "mouse" && setHovered(true)}
        onPointerLeave={() => setHovered(false)}
        onFocus={(e) => e.target.matches(":focus-visible") && setFocused(true)}
        onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && setFocused(false)}
        className="group relative flex h-full w-full flex-col overflow-hidden rounded-3xl border border-border bg-card shadow-2xl shadow-primary/5 transition-all duration-500 hover:-translate-y-1 hover:shadow-primary/10 sm:rounded-4xl">
        <div className="relative z-10 space-y-1.5 p-5 sm:p-7">
          <h2 className="text-xs uppercase tracking-wide text-muted-foreground">{eyebrow}</h2>
          <p className="max-w-[640px] text-lg font-medium leading-snug text-foreground sm:text-2xl">{title}</p>
        </div>

        <div className="relative min-h-[460px] w-full flex-1 overflow-hidden max-sm:h-[640px] max-sm:flex-none rounded-2xl sm:rounded-[2rem]">
          <div className="absolute left-8 top-14 h-full w-full rounded-3xl border border-border/50 bg-muted opacity-80 sm:left-16 sm:top-16" />

          <div className="absolute left-4 top-6 flex h-full w-full flex-col overflow-hidden rounded-tl-3xl bg-background shadow-xl ring-6 ring-border sm:left-24 sm:top-8">
            <div className="relative flex items-center rounded-tl-3xl border-b border-border/70 px-5 py-4 backdrop-blur-sm">
              <div className="flex gap-1.5">
                <div className="h-2 w-2 rounded-full bg-muted-foreground/20" />
                <div className="h-2 w-2 rounded-full bg-muted-foreground/20" />
                <div className="h-2 w-2 rounded-full bg-muted-foreground/20" />
              </div>
              <div className="absolute left-1/2 flex -translate-x-1/2 items-center gap-2 max-sm:left-auto max-sm:right-10 max-sm:translate-x-0">
                <span className="mono text-xs text-muted-foreground/60">{windowLabel}</span>
              </div>
            </div>

            <div className="flex flex-1 overflow-hidden">
              <div className="flex w-14 flex-none flex-col gap-1 border-r border-border/30 bg-muted/5 p-2 pt-5 sm:w-60">
                  {tabs.map((tab) => {
                    const isActive = activeTab.id === tab.id;

                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setActiveId(tab.id)}
                        aria-pressed={isActive}
                        aria-label={tab.label}
                        className={cn(
                          "relative flex cursor-pointer items-center gap-2 rounded-xl p-2.5 text-[13px] transition-colors max-sm:justify-center",
                          isActive ? "text-foreground" : "text-muted-foreground hover:text-foreground",
                        )}
                      >
                        <HugeiconsIcon icon={tab.icon} size={16} className="relative z-20 shrink-0" />
                        <span className="relative z-20 truncate font-medium max-sm:hidden">{tab.label}</span>
                        {tab.badge && (
                          <span
                            className={cn(
                              "relative z-20 ml-auto rounded-md px-1.5 py-0.5 text-[10px] leading-none transition-all max-sm:hidden",
                              isActive
                                ? "border border-primary/20 bg-primary/10 text-primary"
                                : "border border-transparent bg-muted text-muted-foreground",
                            )}
                          >
                            {tab.badge}
                          </span>
                        )}

                        {isActive && playing && (
                          <span
                            key={activeTab.id}
                            aria-hidden="true"
                            onAnimationEnd={next}
                            className="absolute inset-x-2.5 bottom-1 z-30 h-px origin-left rounded-full bg-primary/50"
                            style={{
                              animation: `bento-progress ${autoPlay}ms linear forwards`,
                              animationPlayState: paused ? "paused" : "running",
                            }}
                          />
                        )}
                      </button>
                    );
                  })}
              </div>

              <div className="relative flex flex-1 flex-col gap-4 overflow-hidden bg-background p-5 pr-9 pt-6 sm:pr-32">
                <header className="flex flex-col gap-0.5">
                  <h3 className="line-clamp-1 text-xs font-semibold uppercase tracking-tight text-foreground opacity-60">
                    {activeTab.header}
                  </h3>
                  <p className="line-clamp-1 text-[13px] font-normal leading-tight text-muted-foreground">
                    {activeTab.description}
                  </p>
                </header>

                <AnimatePresence mode="popLayout" initial={false}>
                  <motion.div
                    key={activeTab.id}
                    initial={{ opacity: 0, y: 8, filter: "blur(4px)" }}
                    animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
                    exit={{ opacity: 0, y: -8, filter: "blur(4px)" }}
                    transition={{ duration: 0.3, ease: [0.23, 1, 0.32, 1] }}
                    className="flex-1"
                  >
                    {activeTab.content}
                  </motion.div>
                </AnimatePresence>

                <div className="pointer-events-none absolute bottom-0 left-0 right-0 z-20 h-10 bg-linear-to-t from-background to-transparent" />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default BentoCard;
