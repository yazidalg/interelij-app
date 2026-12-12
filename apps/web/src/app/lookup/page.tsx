import { Suspense } from "react";
import { LookupClient } from "./lookup-client";

export default function LookupPage() {
  return (
    <main className="page">
      <header className="head">
        <div>
          <p className="eyebrow">Receipt lookup</p>
          <h1>Look up a donation</h1>
          <p className="lead">
            Enter the receipt code you got after donating to see where your donation stands. Anyone with the code can
            see this page, but it never shows your secret or which objection is yours.
          </p>
        </div>
      </header>
      {/* useSearchParams needs a Suspense boundary under cacheComponents. */}
      <Suspense fallback={null}>
        <LookupClient />
      </Suspense>
    </main>
  );
}
