"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPublicClient, createWalletClient, custom, erc20Abi, formatUnits, http, type EIP1193Provider } from "viem";
import { arbitrumSepolia, baseSepolia, sepolia } from "viem/chains";
import { Button } from "@/components/ui/button";
import {
  SOURCE_CHAINS, TOKEN_MESSENGER_V2, burnArgs, chainByDomain, fastMaxFee, parseUsdc6, tokenMessengerAbi, type SourceChain,
} from "@/lib/cctp";
import { publicConfig, shortId } from "@/lib/config";
import { ApiError, api, friendlyError, postJson } from "@/lib/errors";
import { useLang } from "@/lib/i18n";
import { LogoLoader } from "@/components/ui/logo-loader";

// "Give from another chain" (Full Orbit item 4): the donor burns USDC on an EVM testnet with Circle CCTP V2, our
// server relays Circle's attestation to Stellar (mint_and_forward, fee paid by the app), and the USDC lands in the
// donor's OWN Stellar wallet. Then the normal donate step gives it, so the anonymous commitment stays atomic with the
// gift. Only an injected EVM wallet (window.ethereum) through viem; no wallet SDK.

const VIEM_CHAINS = { [baseSepolia.id]: baseSepolia, [arbitrumSepolia.id]: arbitrumSepolia, [sepolia.id]: sepolia } as const;
const PENDING_KEY = "ij-cctp-pending";
const POLL_MS = 5_000;

type Pending = { burnTxHash: string; sourceDomain: number; recipient: string };
export type CrossChainReady = { burnTxHash: string; sourceChain: string; mintTxHash: string | null; usdc: number };
type Phase = "idle" | "connecting" | "approving" | "burning" | "attesting" | "minting";
type Transfer = { status: "attesting" | "minting" | "minted" | "failed"; mintedUnits: string | null; mintTxHash: string | null };

const readPending = (): Pending | null => {
  try {
    return JSON.parse(localStorage.getItem(PENDING_KEY) ?? "null");
  } catch {
    return null;
  }
};
const writePending = (p: Pending | null) => {
  try {
    if (p) localStorage.setItem(PENDING_KEY, JSON.stringify(p));
    else localStorage.removeItem(PENDING_KEY);
  } catch {
    // Private mode: the burn still completes while this page stays open.
  }
};
/** Forget the pending burn once its USDC was given. */
export const clearPendingCrossChain = () => writePending(null);

const ethereum = () => (typeof window === "undefined" ? undefined : (window as unknown as { ethereum?: EIP1193Provider }).ethereum);

/** USDC cents from 7-decimal Stellar units, rounded down so the donation never exceeds what was minted. */
const unitsToUsdc = (units: string) => Number(BigInt(units) / BigInt(100_000)) / 100;

export function CrossChainGive(props: {
  /** The donor's Stellar wallet the USDC is minted to; null until it exists. */
  recipient: string | null;
  /** Makes the passkey wallet when the donor has none yet. Absent for Freighter (connect it instead). */
  prepareRecipient?: () => Promise<string | null>;
  /** Connects the donor's Stellar wallet (Freighter); `recipient` follows once connected. */
  connectRecipient?: () => void;
  onReady: (r: CrossChainReady) => void;
}) {
  const { recipient, prepareRecipient, connectRecipient, onReady } = props;
  const { t } = useLang();
  const [chain, setChain] = useState<SourceChain>(SOURCE_CHAINS[0]);
  const [account, setAccount] = useState<`0x${string}` | null>(null);
  const [amount, setAmount] = useState("");
  const [phase, setPhase] = useState<Phase>("idle");
  const [error, setError] = useState<string | null>(null);
  const [burn, setBurn] = useState<Pending | null>(null);
  const onReadyRef = useRef(onReady);
  useEffect(() => {
    onReadyRef.current = onReady;
  }, [onReady]);

  // Resume a burn this device started earlier for the same wallet (attestation can take a while). Adjusted while
  // rendering when the wallet changes, as React recommends over an effect.
  const [seenRecipient, setSeenRecipient] = useState<string | null>(null);
  if (recipient !== seenRecipient) {
    setSeenRecipient(recipient);
    const p = recipient ? readPending() : null;
    if (p && p.recipient === recipient && !burn) {
      setBurn(p);
      setPhase("attesting");
    }
  }

  // A G account receives USDC only with a trustline; a C (smart wallet) account needs none.
  const [trust, setTrust] = useState<{ for: string; state: "ok" | "missing" | "no-account" } | null>(null);
  const trustline = recipient?.startsWith("G") && trust?.for === recipient ? trust.state : null;
  useEffect(() => {
    if (!recipient?.startsWith("G")) return;
    let live = true;
    fetch(`${publicConfig.horizonUrl}/accounts/${recipient}`)
      .then(async (r) => {
        if (r.status === 404) return "no-account" as const;
        const j = (await r.json()) as { balances?: { asset_code?: string; asset_issuer?: string }[] };
        return j.balances?.some((b) => b.asset_code === "USDC" && b.asset_issuer === publicConfig.usdcIssuer) ? ("ok" as const) : ("missing" as const);
      })
      .then((state) => live && setTrust({ for: recipient, state }), () => undefined);
    return () => {
      live = false;
    };
  }, [recipient]);

  const publicClient = useCallback(() => createPublicClient({ chain: VIEM_CHAINS[chain.chainId as keyof typeof VIEM_CHAINS], transport: http(chain.rpcUrl) }), [chain]);

  // USDC on the chosen source chain, keyed by wallet and chain so a stale read never shows.
  const [bal, setBal] = useState<{ key: string; value: bigint | null } | null>(null);
  const balKey = `${account}:${chain.key}`;
  const balance = bal?.key === balKey ? bal.value : null;
  useEffect(() => {
    if (!account) return;
    let live = true;
    publicClient()
      .readContract({ address: chain.usdc, abi: erc20Abi, functionName: "balanceOf", args: [account] })
      .then((value) => live && setBal({ key: balKey, value }), () => live && setBal({ key: balKey, value: null }));
    return () => {
      live = false;
    };
  }, [account, chain, balKey, publicClient]);

  // Poll the relay until the USDC is minted on Stellar, then hand the amount to the donate step.
  useEffect(() => {
    if (!burn) return;
    let live = true;
    let timer: ReturnType<typeof setTimeout>;
    const tick = async () => {
      try {
        const { transfer } = await postJson<{ transfer: Transfer }>("/api/cctp/relay", burn);
        if (!live) return;
        if (transfer.status === "minted" && transfer.mintedUnits) {
          setPhase("idle");
          setBurn(null);
          onReadyRef.current({
            burnTxHash: burn.burnTxHash,
            sourceChain: chainByDomain(burn.sourceDomain)?.name ?? "",
            mintTxHash: transfer.mintTxHash,
            usdc: unitsToUsdc(transfer.mintedUnits),
          });
          return;
        }
        setPhase(transfer.status === "minting" ? "minting" : "attesting");
      } catch (e) {
        if (!live) return;
        if (e instanceof ApiError && e.status === 422) {
          // Final: the burn cannot be relayed into this wallet.
          setError(e.message);
          setPhase("idle");
          setBurn(null);
          writePending(null);
          return;
        }
        setError(friendlyError(e));
      }
      timer = setTimeout(tick, POLL_MS);
    };
    void tick();
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [burn]);

  async function connect() {
    setError(null);
    const eth = ethereum();
    if (!eth) {
      setError(t("No browser wallet found. Install MetaMask (or another EVM wallet) and reload.", "Dompet browser tidak ditemukan. Pasang MetaMask (atau dompet EVM lain) lalu muat ulang."));
      return;
    }
    setPhase("connecting");
    try {
      const [addr] = await createWalletClient({ transport: custom(eth) }).requestAddresses();
      setAccount(addr);
    } catch (e) {
      setError(friendlyError(e));
    } finally {
      setPhase("idle");
    }
  }

  async function giveFromChain() {
    setError(null);
    const units = parseUsdc6(amount);
    const eth = ethereum();
    if (!units || !account || !eth) return;
    try {
      let to = recipient;
      if (!to && prepareRecipient) to = await prepareRecipient();
      if (!to) throw new Error(t("Set up your Stellar wallet first.", "Siapkan dompet Stellar Anda dulu."));
      if (balance !== null && balance < units) throw new Error(t(`Not enough USDC on ${chain.name}.`, `USDC di ${chain.name} tidak cukup.`));

      const viemChain = VIEM_CHAINS[chain.chainId as keyof typeof VIEM_CHAINS];
      const wallet = createWalletClient({ account, chain: viemChain, transport: custom(eth) });
      try {
        await wallet.switchChain({ id: chain.chainId });
      } catch {
        await wallet.addChain({ chain: viemChain });
        await wallet.switchChain({ id: chain.chainId });
      }
      const pub = publicClient();
      const allowance = await pub.readContract({ address: chain.usdc, abi: erc20Abi, functionName: "allowance", args: [account, TOKEN_MESSENGER_V2] });
      if (allowance < units) {
        setPhase("approving");
        const h = await wallet.writeContract({ address: chain.usdc, abi: erc20Abi, functionName: "approve", args: [TOKEN_MESSENGER_V2, units] });
        await pub.waitForTransactionReceipt({ hash: h });
      }
      // Fast when Circle quotes a fee (seconds to a minute); otherwise standard: no fee, waits for finality.
      const { fastFeeBps } = await api<{ fastFeeBps: number | null }>(`/api/cctp/fees?source=${chain.domain}`).catch(() => ({ fastFeeBps: null }));
      const fast = fastFeeBps !== null;
      setPhase("burning");
      const burnTxHash = await wallet.writeContract({
        address: TOKEN_MESSENGER_V2,
        abi: tokenMessengerAbi,
        functionName: "depositForBurnWithHook",
        args: burnArgs({ amount: units, chain, recipient: to, fast, maxFee: fast ? fastMaxFee(units, fastFeeBps) : BigInt(0) }),
      });
      const receipt = await pub.waitForTransactionReceipt({ hash: burnTxHash });
      if (receipt.status !== "success") throw new Error(t("The burn failed on the source chain.", "Burn gagal di jaringan asal."));
      const pending = { burnTxHash, sourceDomain: chain.domain, recipient: to };
      writePending(pending);
      setPhase("attesting");
      setBurn(pending);
    } catch (e) {
      setPhase("idle");
      setError(friendlyError(e));
    }
  }

  const units = parseUsdc6(amount);
  const busy = phase !== "idle";
  const blocked = trustline === "missing" || trustline === "no-account";
  const status: Partial<Record<Phase, string>> = {
    connecting: t("Connecting your wallet…", "Menghubungkan dompet…"),
    approving: t("1 of 4: allow USDC to be burned (confirm in your wallet)…", "1 dari 4: izinkan USDC di-burn (konfirmasi di dompet)…"),
    burning: t(`2 of 4: burning USDC on ${chain.name} (confirm in your wallet)…`, `2 dari 4: burn USDC di ${chain.name} (konfirmasi di dompet)…`),
    attesting: t("3 of 4: waiting for Circle's attestation. Fast transfers take about a minute; standard ones wait for the source chain to finalize, which can take 15 minutes or more. You can leave this page open or come back later.", "3 dari 4: menunggu atestasi Circle. Transfer cepat sekitar satu menit; transfer standar menunggu finalitas jaringan asal, bisa 15 menit atau lebih. Biarkan halaman ini terbuka atau kembali nanti."),
    minting: t("4 of 4: minting USDC into your Stellar wallet (the app pays the fee)…", "4 dari 4: mint USDC ke dompet Stellar Anda (biaya ditanggung aplikasi)…"),
  };

  return (
    <details className="rounded-lg border p-4" data-testid="cross-chain" open={!!burn || undefined}>
      <summary className="cursor-pointer font-medium">{t("Give from another chain (USDC on Base, Arbitrum or Ethereum testnet)", "Donasi dari jaringan lain (USDC di testnet Base, Arbitrum atau Ethereum)")}</summary>
      <div className="mt-3 flex flex-col gap-3 text-sm">
        <p className="text-muted-foreground">
          {t(
            "Circle CCTP burns your USDC there and mints the same amount on Stellar, into your own wallet",
            "Circle CCTP mem-burn USDC Anda di sana dan mencetak jumlah yang sama di Stellar, ke dompet Anda sendiri",
          )}
          {recipient ? <span className="font-mono"> ({shortId(recipient)})</span> : null}
          {t(". Then you give it here as usual, so your gift stays anonymous. Test networks only.", ". Lalu Anda mendonasikannya di sini seperti biasa, jadi donasi tetap anonim. Hanya jaringan uji.")}
        </p>
        {trustline === "missing" && (
          <p role="alert" className="text-destructive">
            {t(
              `Your Stellar account cannot hold USDC yet. In Freighter, add the asset USDC from ${shortId(publicConfig.usdcIssuer)} (a trustline, needs 0.5 XLM), then come back.`,
              `Akun Stellar Anda belum bisa menyimpan USDC. Di Freighter, tambahkan aset USDC dari ${shortId(publicConfig.usdcIssuer)} (trustline, perlu 0,5 XLM), lalu kembali.`,
            )}
          </p>
        )}
        {trustline === "no-account" && (
          <p role="alert" className="text-destructive">
            {t("This Stellar account does not exist on testnet yet. Fund it with test XLM and add a USDC trustline first.", "Akun Stellar ini belum ada di testnet. Isi dengan XLM uji dan tambahkan trustline USDC dulu.")}
          </p>
        )}

        {!recipient && connectRecipient && (
          <Button variant="outline" className="self-start" onClick={connectRecipient}>
            {t("Connect Freighter: the USDC lands there", "Hubungkan Freighter: USDC masuk ke sana")}
          </Button>
        )}
        {burn ? null : !account ? (
          <Button variant="outline" className="self-start" onClick={connect} disabled={busy || blocked}>
            {t("Connect an EVM wallet", "Hubungkan dompet EVM")}
          </Button>
        ) : (
          <>
            <p>
              {t("Wallet", "Dompet")} <span className="font-mono">{shortId(account)}</span>
              {balance !== null && ` · ${formatUnits(balance, 6)} USDC ${t("on", "di")} ${chain.name}`}
            </p>
            <label className="field">
              {t("From", "Dari")}
              <select className="input" value={chain.key} disabled={busy} onChange={(e) => setChain(SOURCE_CHAINS.find((c) => c.key === e.target.value) ?? SOURCE_CHAINS[0])}>
                {SOURCE_CHAINS.map((c) => (
                  <option key={c.key} value={c.key}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              {t("Amount (USDC)", "Jumlah (USDC)")}
              <input className="input" inputMode="decimal" value={amount} placeholder="1" disabled={busy} onChange={(e) => setAmount(e.target.value)} />
            </label>
            <Button className="self-start" onClick={giveFromChain} disabled={busy || blocked || !units}>
              {t(`Bring ${units ? formatUnits(units, 6) : ""} USDC to Stellar`, `Bawa ${units ? formatUnits(units, 6) : ""} USDC ke Stellar`)}
            </Button>
          </>
        )}
        {busy && status[phase] && (
          <p aria-live="polite" data-testid="cross-chain-status" className="flex items-center gap-2">
            <LogoLoader inline size={16} />
            {status[phase]}
          </p>
        )}
        {burn && (
          <p className="text-xs text-muted-foreground">
            {t("Burn transaction", "Transaksi burn")}{" "}
            <a className="underline font-mono" href={`${chainByDomain(burn.sourceDomain)?.explorer}/tx/${burn.burnTxHash}`} target="_blank" rel="noreferrer">
              {shortId(burn.burnTxHash)}
            </a>
          </p>
        )}
        {error && (
          <p role="alert" className="text-destructive">
            {error}
          </p>
        )}
      </div>
    </details>
  );
}
