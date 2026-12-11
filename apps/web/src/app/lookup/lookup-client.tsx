"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState, type ReactNode, type SubmitEvent } from "react";
import { Button } from "@/components/ui/button";
import { expert } from "@/lib/config";
import { formatIdr, formatUsdc } from "@/lib/program";

type LookupResult = {
  donation: { receiptCode: string; amountUsdc: number; createdAt: string; txHash: string; commitmentTxHash: string | null };
  program: { id: string; name: string; worshipType: string; city: string; escrowContractId: string };
  escrow: { balanceUsdc: number } | null;
  stages: {
    title: string;
    amountIdr: number;
    amountUsdc: number;
    status: string;
    objections: { objections: number; donors: number; held: boolean } | null;
    releaseTxHash: string | null;
    payout: { fiatAmount: number; status: string; mock: boolean } | null;
  }[];
};

const STATUS: Record<string, string> = {
  waiting: "Waiting for a steward to request it",
  requested: "Requested, donors can object",
  approved: "Approved by stewards",
  released: "Released",
  disputed: "On hold",
};

const TxLink = ({ hash, children }: { hash: string; children: ReactNode }) => (
  <a className="underline" href={expert.tx(hash)} target="_blank" rel="noreferrer">
    {children}
  </a>
);

export function LookupClient() {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const code = params.get("code") ?? "";
  const [input, setInput] = useState(code);
  const [state, setState] = useState<{ loading: boolean; error: string | null; result: LookupResult | null }>({
    loading: !!code,
    error: null,
    result: null,
  });

  // The code lives in the URL, so a receipt link (/lookup?code=IJ-7K3F) can be shared or bookmarked.
  useEffect(() => {
    if (!code) return;
    let cancelled = false;
    fetch(`/api/lookup?code=${encodeURIComponent(code)}`)
      .then(async (res) => {
        const json = await res.json();
        if (cancelled) return;
        setState(res.ok ? { loading: false, error: null, result: json } : { loading: false, error: json.error, result: null });
      })
      .catch(() => !cancelled && setState({ loading: false, error: "Could not reach the server. Try again.", result: null }));
    return () => {
      cancelled = true;
    };
  }, [code]);

  function submit(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    const next = input.trim();
    if (!next || next === code) return;
    setState({ loading: true, error: null, result: null });
    router.replace(`${pathname}?code=${encodeURIComponent(next)}`);
  }

  const r = state.result;
  return (
    <>
      <form onSubmit={submit} className="flex gap-2">
        <input
          className="w-full rounded-lg border bg-background px-3 py-2 font-mono uppercase"
          placeholder="IJ-7K3F"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          autoComplete="off"
          spellCheck={false}
        />
        <Button type="submit" size="lg" disabled={state.loading}>
          {state.loading ? "Looking up…" : "Look up"}
        </Button>
      </form>

      {state.error && <p className="text-sm text-destructive">{state.error}</p>}

      {r && (
        <>
          <section className="flex flex-col gap-2 rounded-xl border p-5">
            <p className="font-mono text-2xl font-semibold tracking-widest">{r.donation.receiptCode}</p>
            <p>
              {formatUsdc(r.donation.amountUsdc)} on {new Date(r.donation.createdAt).toLocaleDateString("id-ID", { dateStyle: "long" })} to{" "}
              <Link className="font-medium underline" href={`/programs/${r.program.id}`}>
                {r.program.name}
              </Link>
              <span className="text-muted-foreground capitalize">
                {" "}
                ({r.program.worshipType}, {r.program.city})
              </span>
            </p>
            <p className="flex flex-wrap gap-x-3 text-sm">
              <TxLink hash={r.donation.txHash}>Deposit into escrow</TxLink>
              {r.donation.commitmentTxHash && <TxLink hash={r.donation.commitmentTxHash}>Anonymous commitment registered</TxLink>}
              <a className="underline" href={expert.contract(r.program.escrowContractId)} target="_blank" rel="noreferrer">
                Escrow contract
              </a>
            </p>
            {r.escrow && <p className="text-sm text-muted-foreground">The escrow holds {formatUsdc(r.escrow.balanceUsdc)} right now.</p>}
          </section>

          <section className="flex flex-col gap-2">
            <h2 className="font-medium">Where the funds are</h2>
            <ol className="flex flex-col gap-2">
              {r.stages.map((s, i) => (
                <li key={i} className="flex flex-col gap-1 rounded-xl border p-4 text-sm">
                  <div className="flex items-start justify-between gap-4">
                    <p className="font-medium">
                      {i + 1}. {s.title}
                    </p>
                    <span className="shrink-0 rounded-full bg-muted px-2.5 py-1 text-xs">{STATUS[s.status] ?? s.status}</span>
                  </div>
                  <p className="text-muted-foreground">
                    {formatIdr(s.amountIdr)} · {formatUsdc(s.amountUsdc)}
                  </p>
                  {s.objections && s.status !== "waiting" && (
                    <p className={s.objections.held ? "text-destructive" : undefined}>
                      {s.objections.objections} verified objection{s.objections.objections === 1 ? "" : "s"} from {s.objections.donors} donor
                      {s.objections.donors === 1 ? "" : "s"}
                      {s.objections.held && ": on hold"}
                    </p>
                  )}
                  {s.releaseTxHash && <TxLink hash={s.releaseTxHash}>Released to the payout account</TxLink>}
                  {s.payout && (
                    <p>
                      {formatIdr(s.payout.fiatAmount)} paid out in rupiah, {s.payout.status}
                      {s.payout.mock && " (simulated: payout provider sandbox unavailable)"}
                    </p>
                  )}
                </li>
              ))}
            </ol>
          </section>
          <p className="text-sm text-muted-foreground">
            Want to object to a stage? Use the secret you saved with this receipt on the{" "}
            <Link className="underline" href={`/programs/${r.program.id}`}>
              program page
            </Link>
            . The receipt code alone cannot object.
          </p>
        </>
      )}
    </>
  );
}
