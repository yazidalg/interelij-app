import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { buttonVariants } from "@/components/ui/button";
import { formatIdr } from "@/lib/program";
import { getStore } from "@/lib/server/store";
import { cn } from "@/lib/utils";

// cn() resolves the variant's border-border over the base border-transparent, as <Button> does.
const linkButton = (variant?: "outline") => cn(buttonVariants({ size: "lg", variant }));

export default function Home() {
  return (
    <main className="page">
      <header className="head">
        <div>
          <p className="eyebrow">intereliJ · Stellar testnet</p>
          <h1>A shared vault for community funds</h1>
          <p className="lead">
            Stewards approve each stage together, donors can object anonymously, and every step is verifiable on
            Stellar.
          </p>
          <div className="actions">
            <Link href="/programs/new" className={linkButton()}>
              Create a program
            </Link>
            <Link href="/dashboard" className={linkButton("outline")}>
              Open the dashboard
            </Link>
            <Link href="/login" className={linkButton("outline")}>
              Log in
            </Link>
          </div>
        </div>
      </header>
      <section className="card">
        <h2>Programs</h2>
        <Suspense fallback={<p className="card-note">Loading…</p>}>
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
  if (programs.length === 0) return <p className="card-note">No programs yet.</p>;
  return (
    <ul className="list">
      {programs.map((p) => (
        <li key={p.id}>
          <Link href={`/programs/${p.id}`} className="prog">
            <span className="prog-head">
              <span>
                <span className="block text-[17px] font-semibold">{p.name}</span>
                <span className="subtle text-sm capitalize">
                  {p.worshipType} · {p.city}
                </span>
              </span>
              <span className="mono shrink-0 text-sm">{formatIdr(p.targetIdr)}</span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
