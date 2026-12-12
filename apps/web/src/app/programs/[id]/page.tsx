import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense, type ReactNode } from "react";
import { DonatePanel } from "@/components/donate-panel";
import { expert, shortId } from "@/lib/config";
import { PRESETS, formatIdr, formatUsdc, idrToUsdc } from "@/lib/program";
import { StageCard } from "@/components/stage/stage-card";
import { getProgramView } from "@/lib/server/program-view";

export default function ProgramPage({ params }: PageProps<"/programs/[id]">) {
  return (
    <main className="page">
      <Suspense fallback={<p className="card-note pt-10">Loading program…</p>}>
        <Program params={params} />
      </Suspense>
    </main>
  );
}

const ExternalLink = ({ href, children }: { href: string; children: ReactNode }) => (
  <a className="mono underline" href={href} target="_blank" rel="noreferrer">
    {children}
  </a>
);

async function Program({ params }: { params: PageProps<"/programs/[id]">["params"] }) {
  const { id } = await params;
  await connection();
  const view = await getProgramView(id);
  if (!view) notFound();
  const { program: p, escrow, donations } = view;
  const totalUsdc = p.stages.reduce((s, x) => s + x.amountUsdc, 0);
  const released = p.stages.reduce((s, x, i) => s + (view.stages[i].status === "released" ? x.amountUsdc : 0), 0);
  const raised = escrow ? escrow.balanceUsdc + released : null;

  return (
    <>
      <header className="head">
        <div>
          <p className="eyebrow">
            {p.worshipType} · {p.city}
          </p>
          <h1>{p.name}</h1>
          <p className="lead">{p.description}</p>
        </div>
      </header>

      <section className="card">
        <div className="flex items-baseline justify-between gap-4">
          <h2 className="text-[19px] font-semibold">In escrow</h2>
          <p className="big">{escrow ? formatUsdc(escrow.balanceUsdc) : "Unavailable"}</p>
        </div>
        {raised !== null && (
          <span className="bar">
            <span style={{ width: `${Math.min(100, (raised / totalUsdc) * 100)}%` }} />
          </span>
        )}
        <p className="card-note">
          Target {formatIdr(p.targetIdr)}, about {formatUsdc(idrToUsdc(p.targetIdr, p.idrPerUsdc))} at the indicative rate of{" "}
          {formatIdr(p.idrPerUsdc)} per USDC used when the program was created. {donations.length} donation
          {donations.length === 1 ? "" : "s"}
          {released > 0 && `, ${formatUsdc(released)} released so far`}.
        </p>
        {!escrow && <p className="err">Could not read the escrow from Trustless Work right now.</p>}
      </section>

      <section className="card">
        <h2>Stages</h2>
        <ol className="flex flex-col gap-3">
          {p.stages.map((s, i) => (
            <StageCard
              key={i}
              programId={p.id}
              index={i}
              stage={s}
              view={view.stages[i]}
              stewards={p.stewards}
              approvalsTarget={p.approvalsTarget}
              payoutAccount={p.payoutAccount}
              canRequest={i === 0 || view.stages[i - 1].state?.status === "released"}
            />
          ))}
        </ol>
      </section>

      <DonatePanel programId={p.id} escrowContractId={p.escrowContractId} />

      <section className="card">
        <h2>{PRESETS[p.preset].label}</h2>
        <p className="card-note">
          The escrow&apos;s approver is a Stellar account whose only signers are these stewards, each with weight 1, and
          every threshold set to {p.approvalsTarget}. No single steward can approve a stage alone.
        </p>
        <ul className="flex flex-col gap-1 text-sm">
          {p.stewards.map((s, i) => (
            <li key={s}>
              Steward {i + 1}: <ExternalLink href={expert.account(s)}>{shortId(s)}</ExternalLink>
            </li>
          ))}
        </ul>
      </section>

      <section className="card">
        <h2>Verify on Stellar</h2>
        <dl className="facts">
          <dt className="subtle">Escrow contract</dt>
          <dd><ExternalLink href={expert.contract(p.escrowContractId)}>{shortId(p.escrowContractId)}</ExternalLink></dd>
          <dt className="subtle">Escrow created</dt>
          <dd><ExternalLink href={expert.tx(p.deployTxHash)}>{shortId(p.deployTxHash)}</ExternalLink></dd>
          <dt className="subtle">Approver (2 of 3)</dt>
          <dd><ExternalLink href={expert.account(p.approverAccount)}>{shortId(p.approverAccount)}</ExternalLink></dd>
          <dt className="subtle">Approver set up</dt>
          <dd><ExternalLink href={expert.tx(p.approverTxHash)}>{shortId(p.approverTxHash)}</ExternalLink></dd>
          <dt className="subtle">Payout account</dt>
          <dd><ExternalLink href={expert.account(p.payoutAccount)}>{shortId(p.payoutAccount)}</ExternalLink></dd>
        </dl>
        {donations.length > 0 && (
          <>
            <h3>Donations</h3>
            <ul className="flex flex-col gap-1 text-sm">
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
