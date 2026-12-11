"use client";

import { useRouter } from "next/navigation";
import { useState, type SubmitEvent } from "react";
import { Button } from "@/components/ui/button";

export function RequestStageForm({ programId, index, steward }: { programId: string; index: number; steward: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const form = new FormData(e.currentTarget);
    form.set("steward", steward);
    try {
      const res = await fetch(`/api/programs/${programId}/stages/${index}/request`, { method: "POST", body: form });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-2 rounded-lg border border-dashed p-3">
      <p className="text-sm font-medium">Request this stage</p>
      <p className="text-sm text-muted-foreground">
        Upload the invoice. Donors can then object anonymously before the stewards approve.
      </p>
      <input name="invoice" type="file" accept="application/pdf,image/png,image/jpeg" required className="text-sm" />
      <textarea name="note" rows={2} placeholder="What the invoice covers" className="rounded-lg border bg-background px-3 py-2 text-sm" />
      {error && <p className="text-sm text-destructive">{error}</p>}
      <Button type="submit" disabled={busy}>
        {busy ? "Opening the objection window…" : "Request stage"}
      </Button>
    </form>
  );
}
