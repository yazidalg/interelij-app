import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { houseId } from "@/lib/house";
import { getStore } from "@/lib/server/store";
import { ForwardToHouse } from "./forward";

// The program page moved into its house of worship's page, Finance tab. Old links (shared links, news, receipt
// lookup, the board, e2e) still land here, so this forwards them, keeping where they pointed (#donate, #stage-2).
export default function ProgramPage({ params }: PageProps<"/programs/[id]">) {
  return (
    <Suspense fallback={<p style={{ padding: "96px 20px", textAlign: "center" }}>Opening the house of worship…</p>}>
      <Forward params={params} />
    </Suspense>
  );
}

async function Forward({ params }: { params: PageProps<"/programs/[id]">["params"] }) {
  const { id } = await params;
  await connection();
  const program = await getStore().getProgram(id);
  if (!program) notFound();
  return <ForwardToHouse house={houseId(program.stewards)} programId={program.id} />;
}
