import { connection } from "next/server";
import { Suspense, type ReactNode } from "react";
import { buildDashboard, type DashboardData } from "@/lib/dashboard";
import { buildFeed, type FeedEvent } from "@/lib/feed";
import { loadViews } from "@/lib/server/overview";
import { PageLoader } from "@/components/ui/logo-loader";

// Loads every program at request time (never while prerendering) and hands it to a client page.
export function GiveData({ children }: { children: (data: DashboardData, feed: FeedEvent[]) => ReactNode }) {
  return (
    <Suspense fallback={<PageLoader label="Reading the escrows on Stellar…" />}>
      <Load>{children}</Load>
    </Suspense>
  );
}

async function Load({ children }: { children: (data: DashboardData, feed: FeedEvent[]) => ReactNode }) {
  await connection();
  const views = await loadViews();
  return children(buildDashboard(views), buildFeed(views));
}
