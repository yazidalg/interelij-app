import { connection } from "next/server";
import { Suspense } from "react";
import { buildDashboard } from "@/lib/dashboard";
import { loadViews } from "@/lib/server/overview";
import { DashboardView } from "./_components/dashboard-view";
import { PageLoader } from "@/components/ui/logo-loader";

export const metadata = { title: "Dashboard · intereliJ" };

export default function DashboardPage() {
  return (
    <Suspense fallback={<PageLoader label="Reading escrows and the registry on Stellar…" />}>
      <Dashboard />
    </Suspense>
  );
}

async function Dashboard() {
  // Request-time data: never read the database while prerendering at build time.
  await connection();
  return <DashboardView data={buildDashboard(await loadViews())} />;
}
