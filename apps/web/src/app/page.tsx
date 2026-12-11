import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { buttonVariants } from "@/components/ui/button";
import { formatIdr } from "@/lib/program";
import { getStore } from "@/lib/server/store";

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-8 px-4 py-10">
      <section className="flex flex-col gap-4">
        <h1 className="text-3xl font-semibold tracking-tight">intereliJ</h1>
        <p className="text-muted-foreground">
          A shared vault for community funds. Stewards approve each stage together, donors can object anonymously, and
          every step is verifiable on Stellar.
        </p>
        <div className="flex gap-2">
          <Link href="/programs/new" className={buttonVariants()}>
            Create a program
          </Link>
          <Link href="/login" className={buttonVariants({ variant: "outline" })}>
            Log in
          </Link>
        </div>
      </section>
      <section className="flex flex-col gap-3">
        <h2 className="font-medium">Programs</h2>
        <Suspense fallback={<p className="text-sm text-muted-foreground">Loading…</p>}>
          <ProgramList />
        </Suspense>
      </section>
    </main>
  );
}

async function ProgramList() {
  // Request-time data: never read the database while prerendering at build time.
  await connection();
  const programs = await getStore().listPrograms();
  if (programs.length === 0) return <p className="text-sm text-muted-foreground">No programs yet.</p>;
  return (
    <ul className="flex flex-col gap-2">
      {programs.map((p) => (
        <li key={p.id}>
          <Link href={`/programs/${p.id}`} className="flex items-center justify-between gap-4 rounded-xl border p-4 hover:bg-muted">
            <span>
              <span className="block font-medium">{p.name}</span>
              <span className="text-sm text-muted-foreground capitalize">
                {p.worshipType} · {p.city}
              </span>
            </span>
            <span className="shrink-0 text-sm">{formatIdr(p.targetIdr)}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
