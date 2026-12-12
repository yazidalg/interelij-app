import { connection } from "next/server";
import { Suspense } from "react";
import { buildDashboard } from "@/lib/dashboard";
import { getProgramView, type ProgramView } from "@/lib/server/program-view";
import { getStore } from "@/lib/server/store";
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
  const programs = await getStore().listPrograms();
  const views = (await Promise.all(programs.map((p) => getProgramView(p.id)))).filter((v): v is ProgramView => v !== null);
  return <DashboardView data={buildDashboard(views)} />;
}
