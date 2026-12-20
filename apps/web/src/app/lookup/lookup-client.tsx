"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState, type ReactNode, type SubmitEvent } from "react";
import { Button } from "@/components/ui/button";
import { expert } from "@/lib/config";
import { useLang } from "@/lib/i18n";
import { formatFiat, type CountryCode, type Currency } from "@/lib/asean";
import { currencyWord, faith, formatUsdc } from "@/lib/program";
import { PHASE, type StagePhase } from "@/lib/stage-phase";
import { LogoLoader } from "@/components/ui/logo-loader";

type LookupResult = {
  donation: { receiptCode: string; amountUsdc: number; createdAt: string; txHash: string; commitmentTxHash: string | null };
  program: { id: string; name: string; worshipType: string; country: CountryCode; currency: Currency; city: string; escrowContractId: string };
  escrow: { balanceUsdc: number } | null;
  /** Present when the donation was funded from another chain over CCTP. */
  crossChain?: { sourceChain: string; burnTxHash: string; burnTxUrl: string | null; mintTxHash: string | null } | null;
  stages: {
    title: string;
    amountFiat: number;
    amountUsdc: number;
    status: StagePhase;
    objections: { objections: number; donors: number; held: boolean } | null;
    releaseTxHash: string | null;
    payout: { fiatAmount: number; fiatCurrency: Currency; status: string; mock: boolean } | null;
  }[];
};

/** Set by the fetch effect, translated when rendered (the effect must not depend on the language). */
const OFFLINE = "offline";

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
  const { t, locale } = useLang();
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
      .catch(() => !cancelled && setState({ loading: false, error: OFFLINE, result: null }));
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
      <form onSubmit={submit} className="card">
        <label className="field" htmlFor="receipt-code">
          {t("Receipt code", "Kode kuitansi")}
        </label>
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            id="receipt-code"
            className="input mono uppercase"
            placeholder="IJ-7K3F"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            autoComplete="off"
            spellCheck={false}
          />
          <Button type="submit" size="lg" disabled={state.loading}>
            {state.loading && <LogoLoader inline size={16} />}
            {state.loading ? t("Looking up…", "Mengecek…") : t("Look up", "Cek")}
          </Button>
        </div>
        {state.error && (
          <p role="alert" className="err">
            {state.error === OFFLINE ? t("Could not reach the server. Try again.", "Server tidak bisa dihubungi. Coba lagi.") : state.error}
          </p>
        )}
      </form>

      {r && (
        <>
          <section className="card">
            <p className="eyebrow" style={{ marginBottom: 0 }}>
              {t("Receipt", "Kuitansi")}
            </p>
            <p className="mono text-3xl font-medium tracking-widest">{r.donation.receiptCode}</p>
            <p>
              {formatUsdc(r.donation.amountUsdc)} {t("on", "pada")} {new Date(r.donation.createdAt).toLocaleDateString(locale, { dateStyle: "long" })} {t("to", "untuk")}{" "}
              <Link className="font-semibold underline" href={`/programs/${r.program.id}`}>
                {r.program.name}
              </Link>
              <span className="subtle">
                {" "}
                ({faith(r.program.worshipType).label}, {r.program.city})
              </span>
            </p>
            <p className="flex flex-wrap gap-x-3 text-sm">
              <TxLink hash={r.donation.txHash}>{t("Deposit into escrow", "Setoran ke escrow")}</TxLink>
              {r.donation.commitmentTxHash && <TxLink hash={r.donation.commitmentTxHash}>{t("Anonymous commitment registered", "Komitmen anonim terdaftar")}</TxLink>}
              <a className="underline" href={expert.contract(r.program.escrowContractId)} target="_blank" rel="noreferrer">
                {t("Escrow contract", "Kontrak escrow")}
              </a>
            </p>
            {r.crossChain && (
              <p className="flex flex-wrap gap-x-3 text-sm" data-testid="receipt-cross-chain">
                <span className="subtle">{t(`Given from ${r.crossChain.sourceChain} with Circle CCTP:`, `Dikirim dari ${r.crossChain.sourceChain} lewat Circle CCTP:`)}</span>
                {r.crossChain.burnTxUrl && (
                  <a className="underline" href={r.crossChain.burnTxUrl} target="_blank" rel="noreferrer">
                    {t(`Burn on ${r.crossChain.sourceChain}`, `Burn di ${r.crossChain.sourceChain}`)}
                  </a>
                )}
                {r.crossChain.mintTxHash && <TxLink hash={r.crossChain.mintTxHash}>{t("Mint on Stellar", "Mint di Stellar")}</TxLink>}
              </p>
            )}
            {r.escrow && <p className="card-note">{t(`The escrow holds ${formatUsdc(r.escrow.balanceUsdc)} right now.`, `Escrow menyimpan ${formatUsdc(r.escrow.balanceUsdc)} saat ini.`)}</p>}
          </section>

          <section className="card">
            <h2>{t("Where the funds are", "Posisi dana")}</h2>
            <ol className="stages" style={{ marginTop: 0 }}>
              {r.stages.map((s, i) => {
                return (
                  <li key={i} className={`stage${s.status === "released" ? " is-done" : ""}`}>
                    <span className="stage-no">{i + 1}</span>
                    <span className="stage-name">
                      {s.title}
                      {s.objections && s.status !== "waiting" && (
                        <span className="subtle">
                          {t(
                            `${s.objections.objections} verified objection${s.objections.objections === 1 ? "" : "s"} from ${s.objections.donors} donor${s.objections.donors === 1 ? "" : "s"}`,
                            `${s.objections.objections} keberatan terverifikasi dari ${s.objections.donors} donatur`,
                          )}
                          {s.objections.held && t(": on hold", ": ditahan")}
                        </span>
                      )}
                      {s.releaseTxHash && (
                        <span className="subtle">
                          <TxLink hash={s.releaseTxHash}>{t("Released to the payout account", "Dicairkan ke rekening pembayaran")}</TxLink>
                        </span>
                      )}
                      {s.payout && (
                        <span className="subtle">
                          {t(
                            `${formatFiat(s.payout.fiatAmount, s.payout.fiatCurrency)} paid out in ${currencyWord(s.payout.fiatCurrency)}, ${s.payout.status}`,
                            `${formatFiat(s.payout.fiatAmount, s.payout.fiatCurrency)} dibayarkan dalam ${currencyWord(s.payout.fiatCurrency)}, ${s.payout.status}`,
                          )}
                          {s.payout.mock && t(" (simulated: payout provider sandbox unavailable)", " (simulasi: sandbox penyedia pembayaran tidak tersedia)")}
                        </span>
                      )}
                    </span>
                    <span className="stage-amt mono">{formatFiat(s.amountFiat, r.program.currency)}</span>
                    <span className={`pill ${PHASE[s.status].pill}`}>{t(PHASE[s.status].en, PHASE[s.status].id)}</span>
                  </li>
                );
              })}
            </ol>
          </section>
          <p className="card-note">
            {t("Want to object to a stage? Use the secret you saved with this receipt on the", "Ingin mengajukan keberatan? Pakai rahasia yang Anda simpan bersama kuitansi ini di")}{" "}
            <Link className="underline" href={`/programs/${r.program.id}`}>
              {t("program page", "halaman program")}
            </Link>
            {t(". The receipt code alone cannot object.", ". Kode kuitansi saja tidak bisa mengajukan keberatan.")}
          </p>
        </>
      )}
    </>
  );
}
