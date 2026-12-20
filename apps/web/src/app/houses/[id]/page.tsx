import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { DonorShell } from "@/app/give/_components/donor-shell";
import { isHouseId } from "@/lib/house";
import { loadHouse } from "@/lib/server/houses";
import { HousePublic } from "./house-public";
import { PageLoader } from "@/components/ui/logo-loader";

// Public page of a house of worship inside the donor app shell: who runs it, where it is, and all its programs.
export default function HousePage({ params }: PageProps<"/houses/[id]">) {
  return (
    <Suspense fallback={<PageLoader label="Reading the programs on Stellar…" />}>
      <DonorShell>
        <House params={params} />
      </DonorShell>
    </Suspense>
  );
}

async function House({ params }: { params: PageProps<"/houses/[id]">["params"] }) {
  const { id } = await params;
  await connection();
  const house = isHouseId(id) ? await loadHouse(id) : null;
  if (!house) notFound();
  return <HousePublic house={house} />;
}
