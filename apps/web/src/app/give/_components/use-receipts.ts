"use client";

import { useEffect, useState } from "react";
import { useDonorProfile } from "@/lib/donor-profile";
import { storedReceiptCodes } from "@/lib/notes";
import type { CountryCode, Currency } from "@/lib/asean";
import type { StagePhase } from "@/lib/stage-phase";

// The donor's receipts with live status from /api/lookup: codes of donations made on this device (saved with the
// deposit secret) plus codes the donor added by hand. Nothing leaves the device except the lookup itself.

export type LookupResult = {
  donation: { receiptCode: string; amountUsdc: number; createdAt: string; txHash: string };
  program: { id: string; name: string; worshipType: string; country: CountryCode; currency: Currency; city: string };
  stages: { title: string; amountFiat: number; amountUsdc: number; status: StagePhase }[];
};

export type Receipt = { code: string; result: LookupResult | null; error: string | null };

/** Where a donation's money is: every stage released, some, or none yet. */
export const receiptStatus = (r: LookupResult): "paid" | "partly" | "escrow" => {
  const released = r.stages.filter((s) => s.status === "released").length;
  return released === r.stages.length ? "paid" : released > 0 ? "partly" : "escrow";
};

export function useReceipts() {
  const profile = useDonorProfile();
  const [list, setList] = useState<Receipt[] | null>(null);
  const key = profile.codes.join(",");
  useEffect(() => {
    let cancelled = false;
    const codes = [...new Set([...storedReceiptCodes(), ...profile.codes])];
    Promise.all(
      codes.map(async (code): Promise<Receipt> => {
        try {
          const res = await fetch(`/api/lookup?code=${encodeURIComponent(code)}`);
          const body = await res.json();
          return res.ok ? { code, result: body as LookupResult, error: null } : { code, result: null, error: String(body?.error ?? res.status) };
        } catch {
          return { code, result: null, error: "offline" };
        }
      }),
    ).then((r) => !cancelled && setList(r.sort((a, b) => (b.result?.donation.createdAt ?? "").localeCompare(a.result?.donation.createdAt ?? ""))));
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return list;
}
