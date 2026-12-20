import { connection } from "next/server";
import { Suspense } from "react";
import { houseId } from "@/lib/house";
import { currentSteward, loadViews } from "@/lib/server/overview";
import { loadHouse } from "@/lib/server/houses";
import { BoardHouse } from "../_components/board-house";
import { PageLoader } from "@/components/ui/logo-loader";

export const metadata = { title: "House profile · Board · intereliJ" };

export default function Page() {
  return (
    <Suspense fallback={<PageLoader label="Reading your house of worship…" />}>
      <House />
    </Suspense>
  );
}

// The signed-in steward's house of worship: one account serves one house, so it is the board of any of their programs.
async function House() {
  await connection();
  const me = await currentSteward();
  const views = me ? (await loadViews()).filter((v) => v.program.stewards.includes(me)) : [];
  const house = views.length ? await loadHouse(houseId(views[0].program.stewards), views) : null;
  return <BoardHouse house={house} />;
}
