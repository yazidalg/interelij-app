"use client";

import { createContext, useContext, type ReactNode } from "react";
import type { DashboardData } from "@/lib/dashboard";
import type { FeedEvent } from "@/lib/feed";
import type { ObjectionEvent } from "@/lib/server/overview";
import type { ProgramView } from "@/lib/server/program-view";
import { signable } from "@/lib/stage-phase";

// The signed-in steward's programs, loaded once by the board layout. Actions (request, sign, retry) call
// router.refresh(), which reloads the layout and so every board page.

export type BoardData = {
  me: string;
  /** Full views of the programs this steward is on (for the real action panels). */
  views: ProgramView[];
  /** The same programs, aggregated for lists and totals. */
  data: DashboardData;
  feed: FeedEvent[];
  objections: ObjectionEvent[];
};

const Ctx = createContext<BoardData | null>(null);

export function BoardProvider({ value, children }: { value: BoardData; children: ReactNode }) {
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useBoard() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useBoard outside BoardProvider");
  return v;
}

/** Stages of my programs that still need my signature. */
export function waitingForMe({ me, data }: BoardData) {
  return data.programs.flatMap((p) =>
    p.stages.flatMap((s, i) => (signable(s.status) && !s.signerAddresses.includes(me) ? [{ p, s, index: i }] : [])),
  );
}
