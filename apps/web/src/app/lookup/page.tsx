import { Suspense } from "react";
import { LookupClient } from "./lookup-client";
import { LookupHead } from "./lookup-head";

export default function LookupPage() {
  return (
    <main className="page">
      <LookupHead />
      {/* useSearchParams needs a Suspense boundary under cacheComponents. */}
      <Suspense fallback={null}>
        <LookupClient />
      </Suspense>
    </main>
  );
}
