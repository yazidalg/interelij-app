import { notFound } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { DonatePanel } from "@/components/donate-panel";
import { expert, shortId } from "@/lib/config";
import { PRESETS, formatIdr, formatUsdc, idrToUsdc } from "@/lib/program";
import { getProgramView, type StageStatus } from "@/lib/server/program-view";

export default function ProgramPage({ params }: PageProps<"/programs/[id]">) {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-col gap-6 px-4 py-10">
      <Suspense fallback={<p className="text-muted-foreground">Loading program…</p>}>
        <Program params={params} />
      </Suspense>
    </main>
  );
}

const STATUS_LABEL: Record<StageStatus, string> = {
  funding: "Waiting for approval",
  approved: "Approved, not yet released",
  released: "Released",
  disputed: "On hold",
};

const ExternalLink = ({ href, children }: { href: string; children: ReactNode }) => (
  <a className="font-mono underline" href={href} target="_blank" rel="noreferrer">
    {children}
  </a>
);

async function Program({ params }: { params: PageProps<"/programs/[id]">["params"] }) {
  const { id } = await params;
  const view = await getProgramView(id);
  if (!view) notFound();
  const { program: p, escrow, donations } = view;
  const totalUsdc = p.stages.reduce((s, x) => s + x.amountUsdc, 0);
  const released = escrow ? p.stages.reduce((s, x, i) => s + (escrow.stages[i].status === "released" ? x.amountUsdc : 0), 0) : 0;
  const raised = escrow ? escrow.balanceUsdc + released : null;

  return (
    <>
      <header className="flex flex-col gap-1">
        <p className="text-sm text-muted-foreground capitalize">
          {p.worshipType} · {p.city}
        </p>
        <h1 className="text-2xl font-semibold tracking-tight">{p.name}</h1>
        <p className="text-muted-foreground">{p.description}</p>
      </header>

      <section className="flex flex-col gap-2 rounded-xl border p-5">
        <div className="flex items-baseline justify-between gap-4">
          <h2 className="font-medium">In escrow</h2>
          <p className="text-2xl font-semibold">{escrow ? formatUsdc(escrow.balanceUsdc) : "Unavailable"}</p>
        </div>
        {raised !== null && (
          <div className="h-2 overflow-hidden rounded-full bg-muted">
            <div className="h-full bg-primary" style={{ width: `${Math.min(100, (raised / totalUsdc) * 100)}%` }} />
          </div>
        )}
        <p className="text-sm text-muted-foreground">
          Target {formatIdr(p.targetIdr)}, about {formatUsdc(idrToUsdc(p.targetIdr, p.idrPerUsdc))} at the indicative rate of{" "}
          {formatIdr(p.idrPerUsdc)} per USDC used when the program was created. {donations.length} donation
          {donations.length === 1 ? "" : "s"}
          {released > 0 && `, ${formatUsdc(released)} released so far`}.
        </p>
        {!escrow && <p className="text-sm text-destructive">Could not read the escrow from Trustless Work right now.</p>}
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="font-medium">Stages</h2>
        <ol className="flex flex-col gap-2">
          {p.stages.map((s, i) => (
            <li key={i} className="flex items-center justify-between gap-4 rounded-xl border p-4">
              <div>
                <p className="font-medium">
                  {i + 1}. {s.title}
                </p>
                <p className="text-sm text-muted-foreground">
                  {formatIdr(s.amountIdr)} · {formatUsdc(s.amountUsdc)}
                </p>
              </div>
              <span className="shrink-0 rounded-full bg-muted px-2.5 py-1 text-xs">
                {escrow ? STATUS_LABEL[escrow.stages[i].status] : "Unknown"}
              </span>
            </li>
          ))}
        </ol>
      </section>

      <DonatePanel programId={p.id} escrowContractId={p.escrowContractId} />

      <section className="flex flex-col gap-3 rounded-xl border p-5 text-sm">
        <h2 className="font-medium">{PRESETS[p.preset].label}</h2>
        <p className="text-muted-foreground">
          The escrow&apos;s approver is a Stellar account whose only signers are these stewards, each with weight 1, and
          every threshold set to {p.approvalsTarget}. No single steward can approve a stage alone.
        </p>
        <ul className="flex flex-col gap-1">
          {p.stewards.map((s, i) => (
            <li key={s}>
              Steward {i + 1}: <ExternalLink href={expert.account(s)}>{shortId(s)}</ExternalLink>
            </li>
          ))}
        </ul>
      </section>

      <section className="flex flex-col gap-2 rounded-xl border p-5 text-sm">
        <h2 className="font-medium">Verify on Stellar</h2>
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
          <dt className="text-muted-foreground">Escrow contract</dt>
          <dd><ExternalLink href={expert.contract(p.escrowContractId)}>{shortId(p.escrowContractId)}</ExternalLink></dd>
          <dt className="text-muted-foreground">Escrow created</dt>
          <dd><ExternalLink href={expert.tx(p.deployTxHash)}>{shortId(p.deployTxHash)}</ExternalLink></dd>
          <dt className="text-muted-foreground">Approver (2 of 3)</dt>
          <dd><ExternalLink href={expert.account(p.approverAccount)}>{shortId(p.approverAccount)}</ExternalLink></dd>
          <dt className="text-muted-foreground">Approver set up</dt>
          <dd><ExternalLink href={expert.tx(p.approverTxHash)}>{shortId(p.approverTxHash)}</ExternalLink></dd>
          <dt className="text-muted-foreground">Payout account</dt>
          <dd><ExternalLink href={expert.account(p.payoutAccount)}>{shortId(p.payoutAccount)}</ExternalLink></dd>
        </dl>
        {donations.length > 0 && (
          <>
            <h3 className="mt-2 font-medium">Donations</h3>
            <ul className="flex flex-col gap-1">
              {donations.map((d) => (
                <li key={d.txHash} className="flex justify-between gap-4">
                  <span>{formatUsdc(d.amountUsdc)}</span>
                  <ExternalLink href={expert.tx(d.txHash)}>{shortId(d.txHash)}</ExternalLink>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>
    </>
  );
}
