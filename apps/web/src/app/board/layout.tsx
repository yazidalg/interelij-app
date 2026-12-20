import { connection } from "next/server";
import { Suspense } from "react";
import { buildDashboard } from "@/lib/dashboard";
import { buildFeed } from "@/lib/feed";
import { currentSteward, loadObjections, loadViews } from "@/lib/server/overview";
import { BoardProvider } from "./_components/board-context";
import { BoardGate, BoardShell } from "./_components/board-shell";
import { PageLoader } from "@/components/ui/logo-loader";

// Steward board (the prototype's index.html): only the signed-in steward's programs, with the real action panels.

export const metadata = { title: "Board · intereliJ" };

// Signed-out visitors get the sign-in gate instead of the page, so pages cannot be validated for instant navigation.
export const instant = false;

export default function BoardLayout({ children }: LayoutProps<"/board">) {
  return (
    <Suspense fallback={<PageLoader label="Reading your programs on Stellar…" />}>
      <Board>{children}</Board>
    </Suspense>
  );
}

async function Board({ children }: { children: React.ReactNode }) {
  await connection();
  const me = await currentSteward();
  if (!me) return <BoardGate />;
  const views = (await loadViews()).filter((v) => v.program.stewards.includes(me));
  const objections = await loadObjections(views.map((v) => v.program.id));
  return (
    <BoardProvider value={{ me, views, data: buildDashboard(views), feed: buildFeed(views), objections }}>
      <BoardShell>{children}</BoardShell>
    </BoardProvider>
  );
}
