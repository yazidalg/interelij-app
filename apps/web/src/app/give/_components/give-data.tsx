import { connection } from "next/server";
import { Suspense, type ReactNode } from "react";
import { buildDashboard, type DashboardData } from "@/lib/dashboard";
import { buildFeed, type FeedEvent } from "@/lib/feed";
import { loadViews } from "@/lib/server/overview";

// Loads every program at request time (never while prerendering) and hands it to a client page.
export function GiveData({ children }: { children: (data: DashboardData, feed: FeedEvent[]) => ReactNode }) {
  return (
    <Suspense fallback={<p className="muted-p" style={{ padding: "96px 20px" }}>Reading the escrows on Stellar…</p>}>
      <Load>{children}</Load>
    </Suspense>
  );
}

async function Load({ children }: { children: (data: DashboardData, feed: FeedEvent[]) => ReactNode }) {
  await connection();
  const views = await loadViews();
  return children(buildDashboard(views), buildFeed(views));
}
