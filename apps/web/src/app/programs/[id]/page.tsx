import { notFound } from "next/navigation";
import { Suspense } from "react";
import { DonatePanel } from "@/components/donate-panel";
import { getStore } from "@/lib/server/store";

export default function ProgramPage({ params }: PageProps<"/programs/[id]">) {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-col gap-6 px-4 py-10">
      <Suspense fallback={<p className="text-muted-foreground">Loading program…</p>}>
        <Program params={params} />
      </Suspense>
    </main>
  );
}

async function Program({ params }: { params: PageProps<"/programs/[id]">["params"] }) {
  const { id } = await params;
  const program = await getStore().getProgram(id);
  if (!program) notFound();
  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">{program.name}</h1>
      <DonatePanel programId={program.id} escrowContractId={program.escrowContractId} />
    </>
  );
}
