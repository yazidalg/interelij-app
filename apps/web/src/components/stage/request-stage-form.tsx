"use client";

import { useRouter } from "next/navigation";
import { useState, type SubmitEvent } from "react";
import { Button } from "@/components/ui/button";
import { api, friendlyError } from "@/lib/errors";

export function RequestStageForm({ programId, index }: { programId: string; index: number }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const form = new FormData(e.currentTarget);
    try {
      await api(`/api/programs/${programId}/stages/${index}/request`, { method: "POST", body: form });
      router.refresh();
    } catch (err) {
      setError(friendlyError(err));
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
      <label className="flex flex-col gap-1 text-sm font-medium">
        Invoice (PDF, PNG or JPEG, up to 5 MB)
        <input
          name="invoice"
          type="file"
          accept="application/pdf,image/png,image/jpeg"
          required
          className="w-full text-sm font-normal file:mr-3 file:rounded-lg file:border file:bg-background file:px-3 file:py-2 file:text-sm file:font-medium"
        />
      </label>
      <textarea name="note" rows={2} placeholder="What the invoice covers" className="rounded-lg border bg-background px-3 py-2 text-base sm:text-sm" />
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <Button type="submit" size="lg" disabled={busy}>
        {busy ? "Uploading and opening objections on Stellar…" : "Request stage"}
      </Button>
    </form>
  );
}
