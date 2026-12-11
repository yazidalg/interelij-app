import { Suspense } from "react";
import { LookupClient } from "./lookup-client";

export default function LookupPage() {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-col gap-6 px-4 py-10">
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">Look up a donation</h1>
        <p className="text-muted-foreground">
          Enter the receipt code you got after donating to see where your donation stands. Anyone with the code can see
          this page, but it never shows your secret or which objection is yours.
        </p>
      </header>
      {/* useSearchParams needs a Suspense boundary under cacheComponents. */}
      <Suspense fallback={null}>
        <LookupClient />
      </Suspense>
    </main>
  );
}
