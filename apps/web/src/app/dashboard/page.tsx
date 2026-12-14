import { connection } from "next/server";
import { Suspense } from "react";
import { buildDashboard } from "@/lib/dashboard";
import { loadViews } from "@/lib/server/overview";
import { DashboardView } from "./_components/dashboard-view";

export const metadata = { title: "intereliJ: public dashboard" };

export default function DashboardPage() {
  return (
    <Suspense fallback={<p className="wrap subtle" style={{ padding: "48px 20px" }}>Reading escrows and the registry on Stellar…</p>}>
      <Dashboard />
    </Suspense>
  );
}

async function Dashboard() {
  // Request-time data: never read the database while prerendering at build time.
  await connection();
  return <DashboardView data={buildDashboard(await loadViews())} />;
}
