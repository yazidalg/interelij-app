# `/dashboard`: public overview

The public dashboard, built from the team's prototype (`dashboard/` at the repo root, commit `afd86a3` by ZenRega38) and fed with real data instead of the prototype's localStorage sample data.

## What it shows

- **Totals**: local currency paid out (per currency, never summed across currencies; USDC paid out when more than rupiah is involved), USDC held in escrow, USDC released, anonymous donations (registry deposits), verified objections, programs, stages on hold.
- **Programs**: one card per program with progress, stages (status pill, approvals so far, objections versus the one-third hold, invoice and release links), and buttons to donate (`/programs/[id]`) or copy the link.
- **Payouts** ("Pencairan"): released stages with the local currency amount, USDC, oracle reading, MOCK label, and links to the release and payout transactions.
- **Stewards** ("Pengurus"): each program's 3 stewards and the 2-of-3 approver account, linked to Stellar Expert.
- English and Indonesian, switched in the page header (remembered per browser).

Left out on purpose, because there is no real data for them yet: photos, maps, donor cities and steward names (the app only knows addresses). Add them when the program profile stores them; never with made-up values.

## Files

| File | What |
|---|---|
| `page.tsx` | Server component: loads every program's `ProgramView` at request time (`connection()`), inside `<Suspense>` |
| `src/components/ij-theme.tsx` | Urbanist + DM Mono and the `.ij-dash` scope; the root layout wraps every page in it |
| `src/styles/ij-theme.css` | Styles ported from the prototype, scoped under `.ij-dash`, shared by all pages |
| `_components/dashboard-view.tsx` | Client view: language switch, sections, copy link |
| `src/lib/dashboard.ts` | `buildDashboard(views)`: every total and status, pure and unit-tested (`dashboard.test.ts`) |

Test: `pnpm --filter web test` (aggregation) and `pnpm --filter web exec playwright test e2e/dashboard.spec.ts` (page on desktop and iPhone, EN and ID; screenshots in `e2e/screenshots/dashboard-*`).

## Rules

- Server data loads only inside the Suspense boundary after `await connection()`; the build has no database.
- Never show receipt codes, commitments, leaf indexes or donor wallets. Counts only.
- Label mock payouts. The oracle number is Reflector's USDC/USD; there is no rupiah oracle feed.
- No em dashes in user-facing text.
