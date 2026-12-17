# Handoff: PR #1 (Freighter mobile + prototype UI), for Yazid

Written Dec 14 2026 by ZenRega38's session (Claude Code) for the repo owner. Code freeze is Dec 17.
**Claude Code: if you are reading this in Yazid's session, walk him through the "Owner actions" list first,
one item at a time, and check each one off in this file when it is done.** Delete this file and its line in
`CLAUDE.md` once every box is ticked.

PR: https://github.com/yazidalg/interelij-app/pull/1 (branch `feat/freighter-mobile-walletconnect`).

## Owner actions (only you can do these: Vercel, Supabase and the testnet env are yours)

- [x] **Apply the migration** `apps/web/supabase/migrations/20261214000001_more_faiths.sql` to the Supabase
      project (SQL editor, or `supabase db push`). It lets `programs.worship_type` take `klenteng` and
      `synagogue`. Without it, creating a Klenteng or Sinagoga program fails the database check.
- [x] **Apply the migration** `apps/web/supabase/migrations/20261214000002_stage_reports.sql` (table
      `stage_reports`). Without it, posting a stage report fails, and so does requesting any stage after a released
      one (the next stage now waits for the previous stage's report).
- [x] **WalletConnect project id** for Freighter on phones: already created (Reown project "intereliJ", owned by
      Rega's Google account; Rega sends the id on WhatsApp). It is a public client id:
      `NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID=dbf998f8f8aed46be5dd00432de3083d`. Set it in `apps/web/.env.local` and
      on Vercel for Production and Preview
      (`sh apps/web/scripts/vercel-env.sh https://app.interelij.com` copies it), and redeploy.
      Until it is set, `/login` and `/board` show a "phone sign-in not set up" warning and popup on purpose.
- [ ] **QA on real data** (nobody has run these yet; the PR was only checked with local sample data):
  - [x] `pnpm --filter web e2e` locally with your `.env.local` (specs were updated for the new start page and
        the shared stage labels; screenshots in `apps/web/e2e/screenshots/*` will change and need regenerating).
  - [ ] Donor on a phone: passkey wallet, faucet, donate, receipt shows under My donations (`/give/mine`).
  - [ ] Anonymous objection with the saved secret on the program page.
  - [ ] Steward on a phone: sign in with the Freighter app over WalletConnect, then sign a stage approval.
        Untested risk: Freighter mobile signing the SEP-10 challenge (a sequence-0 transaction). If it refuses,
        sign-in fails on phones only; the extension path is unchanged.
  - [ ] 2-of-3 approval with three Freighter accounts, release and (mock) payout.
- [x] **Review and merge PR #1** before the freeze. If it is too big to review in time, it splits cleanly into:
      Freighter mobile (`steward-signer.ts`, notices), the prototype UI (`/`, `/give`, `/board`, program page,
      styles), and the one-house-per-steward rule (`houseConflict` + migration + form lock).

## Next: house of worship profiles (branch `feat/house-profile`, written Dec 15)

- [x] **Apply the migration** `apps/web/supabase/migrations/20261216000001_houses.sql` (table `houses`). Until it
      is applied, house pages (`/houses/[id]`) show what the programs say, and the board's "House profile" form
      explains that saving waits for it. Nothing that moves money reads this table.
- [x] **Apply the migration** `apps/web/supabase/migrations/20261216000002_donor_country.sql` (nullable
      `donations.donor_country`). Until it is applied, donations save without the country, so the "where the money
      comes from" ranking stays empty. The API never lists a country per donation, only totals per house.
- [x] **Review and merge** the house profile PR (merged; the live check waits for the deploy), then check
      `/houses/<id>` from a program page ("House of worship profile, contacts and other programs") and
      `/board/house` as a steward.

## What changed (so you can review fast)

- **Stewards on phones**: `src/lib/steward-signer.ts` uses Stellar Wallets Kit: the Freighter extension on
  computers, the Freighter app over WalletConnect on phones. The e2e test signer is unchanged.
- **The team prototype (`dashboard/`) is now the app**, on real data: start page `/` (two doors), donor app
  `/give/*` (home town + map, explore with faith filter, My donations, news, profile kept on the device),
  steward board `/board/*` (overview, programs, approvals with the real `ApprovePanel`, donations, payouts,
  objections, activity, stewards), program page in the donor shell. English and Indonesian everywhere
  (`useLang` in `src/lib/i18n.tsx`; English strings kept identical so the e2e specs still match).
- **One stage status**: `src/lib/stage-phase.ts` (`stagePhase`) replaces three different mappings.
- **One steward account serves one house of worship** (same faith, city and board; a board may run several
  programs): `houseConflict` in `src/lib/program.ts`, enforced in `POST /api/programs` with 409 before any
  transaction; the new program form locks faith, city and board for a steward who already serves a house.
  Donors of any faith can give to any house.
- **Every faith**: Klenteng and Sinagoga added (Pura stays `temple`).
- Long explanations sit behind an "i" button (`components/proto/info-tip.tsx`); phones get bottom navigation.
- **Live rupiah rate**: `GET /api/rate` (`src/lib/server/fx.ts`): CoinGecko USDC/IDR, else open.er-api USD/IDR,
  cached 5 minutes, falling back to `NEXT_PUBLIC_IDR_PER_USDC` labelled "indicative". New programs store the
  live rate; the program page and donate panel show rupiah equivalents. It is a market price, not an oracle,
  and payouts still use the provider's quote. No key needed; CoinGecko's free tier is rate limited, which the
  cache keeps well under.
- **Stage reports**: after a stage is released, a steward posts the paid receipt(s) and work photos
  (`POST /api/programs/:id/stages/:stage/report`, files in the invoices bucket, row in `stage_reports`). Donors see
  them on the program page, in the news and on the dashboard; the next stage can be requested only after the report.
  The board overview asks for it ("Report needed").
- **Documents open in place** (`components/doc-viewer.tsx`): invoices and report files in a frosted overlay with
  zoom, pan and arrows between files.
- **News** has a detail panel; **town search** covers every Indonesian city and regency (`GET /api/places`, Photon).
- The donor home's "bridge" shows the prototype's cobe globe (program towns, home town, arc from work to home).

## Rules for future work (also for Claude Code)

- `src/styles/proto.css` is **generated** from `dashboard/styles.css` by `apps/web/scripts/scope-proto-css.mjs`.
  Do not edit it by hand; put app styles in `src/styles/proto-app.css`. Its base resets live in
  `@layer base` so Tailwind utilities (shadcn buttons) still win.
- Never put sample or made-up data in the app (no fake photos, names, donor cities). Donor anonymity is free
  and the default; do not gate it behind a paid plan (the prototype says so too).
- Use `stagePhase`/`PHASE` for any stage label; do not add another status mapping.

## Known gaps, not done in PR #1

- The map places a program at its city's centre only when the city is in the 42-town list
  (`src/lib/places.ts`); the new program form now suggests those towns and warns otherwise.
- No explicit "house of worship" record yet (name, address, cover photo); the house is inferred from faith,
  city and board. Worth adding after the hackathon.
- Every page reads every program's escrow and registry from chain at request time; add caching if programs grow.
- Premium plans (receipt recap, CSV export) are in the prototype only; there is no payment backend.
