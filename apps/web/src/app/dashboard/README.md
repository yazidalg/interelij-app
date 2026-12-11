# `/dashboard`: public overview (handoff)

This folder is the `/dashboard` route. `page.tsx` is a placeholder: replace it. Read `CLAUDE.md`, `docs/SPEC.md` (demo step 8) and `docs/SPIKES.md` first.

## What it is for

One public page that shows the whole system at a glance, for judges and donors: how much money is held, how much was released and paid out, and whether stewards are being checked. Per-program detail already exists at `/programs/[id]`, and receipt lookup at `/lookup`. Link to them; do not rebuild them.

## What to show

Totals across all programs:

| Number | How to compute it (from `ProgramView`, see below) |
|---|---|
| USDC held in escrow | sum of `view.escrow.balanceUsdc` (skip `null`) |
| USDC released | sum of `program.stages[i].amountUsdc` where `view.stages[i].status === "released"` |
| Rupiah paid out | sum of `stages[i].state.payout.fiatAmount` where `payout.status` is `completed` or `success` |
| Programs | `listPrograms().length` |
| Registered deposits (anonymous donors) | sum over programs of `stages[0].objections.donors` (registry leaf count, same for every stage) |
| Verified objections | sum of `stages[i].objections.objections` |
| Stages on hold | count of `stages[i].objections.held === true` |

One row per program: name, type and city, escrow balance, stage progress (for example "1 of 2 released"), objections, a hold badge, and a link to `/programs/[id]`.

Nice if time allows: recent activity (donations, releases) with Stellar Expert links via `expert.tx(hash)`.

## Where the data comes from

All server-side. Import these only from Server Components or route handlers (they import `server-only`).

```ts
import { getStore } from "@/lib/server/store";
import { getProgramView, type ProgramView } from "@/lib/server/program-view";

const programs = await getStore().listPrograms();                       // Program[]
const views = await Promise.all(programs.map((p) => getProgramView(p.id))); // (ProgramView | null)[]
```

`ProgramView` (`src/lib/server/program-view.ts`):

```ts
{
  program: Program;                          // src/lib/program.ts: name, worshipType, city, stages[{title, amountIdr, amountUsdc}], stewards, ...
  escrow: { balanceUsdc: number } | null;    // read from the escrow contract; null if the read failed
  stages: {
    status: "funding" | "approved" | "released" | "disputed";  // escrow milestone flags, on chain
    state: StageState | null;                // request, invoice, approval, releaseTxHash, payout (PayoutRecord)
    objections: { objections; donors; held; windowOpen } | null;  // registry contract; null if the read failed
  }[];
  donations: { txHash; amountUsdc; createdAt }[];
}
```

Helpers: `formatIdr`, `formatUsdc` (`@/lib/program`), `expert.account/contract/tx` and `shortId` (`@/lib/config`), `Button` / `buttonVariants` (`@/components/ui/button`).

Cost: each `getProgramView` makes several Stellar RPC reads (escrow, balance, 4 registry reads per stage). Fine for a handful of demo programs. If it gets slow, wrap the data function in `"use cache"` with a short `cacheLife` (see below), not a client-side fetch loop.

## Rules that bite

- This Next.js version differs from older docs. Check `node_modules/next/dist/docs/` before using an API.
- `cacheComponents` is on: anything that awaits uncached data must sit inside `<Suspense>`, or the build fails ("Uncached data was accessed outside of `<Suspense>`"). Pattern used everywhere in this app:

  ```tsx
  export default function DashboardPage() {
    return (
      <main>
        <h1>Dashboard</h1>
        <Suspense fallback={<p>Loading…</p>}>
          <Overview />{/* async Server Component that awaits the data */}
        </Suspense>
      </main>
    );
  }
  ```

- Call `await connection()` (from `next/server`) before reading the store in that async component, so it is never run while prerendering at build time (the build has no database). See `ProgramList` in `src/app/page.tsx`.
- Put dashboard-only components in `_components/` inside this folder (the underscore keeps them out of routing). Put data aggregation in `src/lib/server/dashboard.ts` so it can be unit-tested.
- Privacy: never show receipt codes, commitments, leaf indexes or donor wallet addresses on the dashboard. Counts only.
- Honesty: payouts with `payout.mock === true` are simulated (Gaian sandbox down). Label them, like `PayoutPanel` does. Reflector has no IDR feed, so do not present any rupiah rate as an oracle rate.
- Copy: no em dashes in user-facing text. Mobile first.
- Testnet only. No new secrets in client code (`NEXT_PUBLIC_*` is shipped to the browser).

## Run and test

```sh
pnpm dev                 # http://localhost:3000/dashboard
pnpm --filter web test   # vitest; see src/app/api/**/route.test.ts for how stores and Stellar calls are mocked
pnpm lint && pnpm typecheck && pnpm build
```

Local data: without Supabase env, programs live in `apps/web/.data/store.json`. Testnet programs with real activity: `nw3agd8e` (stage 1 released and paid out, 1 objection from 4 donors) and `4yd2ru6a` (stage 1 on hold).

When done, add a "Dashboard" link to `src/components/site-header.tsx` and the landing page.
