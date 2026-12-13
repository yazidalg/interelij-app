import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { DonorShell } from "@/app/give/_components/donor-shell";
import { getProgramView } from "@/lib/server/program-view";
import { ProgramPublic } from "./program-public";

// Public program page inside the donor app shell: give, object anonymously, follow the stages, verify on Stellar.
export default function ProgramPage({ params }: PageProps<"/programs/[id]">) {
  // The shell reads the path, which is only known at request time on this dynamic route, so it streams too.
  return (
    <Suspense fallback={<p style={{ padding: "96px 20px", textAlign: "center" }}>Reading the escrow on Stellar…</p>}>
      <DonorShell>
        <Program params={params} />
      </DonorShell>
    </Suspense>
  );
}

async function Program({ params }: { params: PageProps<"/programs/[id]">["params"] }) {
  const { id } = await params;
  await connection();
  const view = await getProgramView(id);
  if (!view) notFound();
  return <ProgramPublic view={view} />;
}
