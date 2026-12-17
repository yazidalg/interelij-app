# intereliJ: landing page

Landing page for intereliJ, built for the Build Your Bridge Hackathon. intereliJ lets the Indonesian diaspora fund houses of worship back home: donations in USDC are held in a per-stage Trustless Work escrow on Stellar, released once the community's approval target is met (for example 2 of 3 board members), and paid out in rupiah to the store or contractor through Gaian.

Built with Next.js (static export), Tailwind v4, shadcn/ui, Motion, NumberFlow, cobe and Hugeicons.

## Running

```bash
npm install
npm run dev      # http://localhost:3000
npm run build    # static output in out/
```

Node 20 or newer.

## Structure

| Section | File | Libraries |
|---|---|---|
| Header and mobile menu | `src/components/sections/site-header.tsx` | Motion |
| Hero (collage) and the looping approval card | `src/components/sections/hero.tsx` | Motion, NumberFlow |
| Program dashboard (stage tabs that cycle on their own) | `src/components/sections/program-dashboard.tsx` | `ui/bento-card`, Motion, NumberFlow |
| Fund flow: globe and event feed | `src/components/sections/flow-globe.tsx` | `ui/cobe-globe-cdn` (cobe), Motion, NumberFlow |
| Governance presets (animated cards) | `src/components/sections/governance-tabs.tsx` | `ui/feature-sections`, Motion |
| Donor objections (ZK) | `src/components/sections/privacy-zk.tsx` | Motion, NumberFlow |
| FAQ and footer | `src/components/sections/static-sections.tsx` | shadcn Button |
| Program data | `src/lib/program.ts` | |
| Design tokens | `src/app/globals.css` | Tailwind v4 |

UI components live in `src/components/ui`: button and badge (shadcn, written by hand because the shadcn registry was unreachable from the build environment), plus bento-card, cobe-globe-cdn and feature-sections (adapted from 21st.dev). `components.json` is set up for further `npx shadcn add`.

## Glossary

A few Indonesian terms are kept as they are on the page:

- **Rupiah (Rp):** Indonesia's currency and its only legal tender.
- **Amanah:** trust placed in someone to manage funds on the community's behalf.
- **Takmir:** a mosque's board of caretakers.
- **Zakat, BAZNAS, UPZ, LAZ:** obligatory Islamic alms, the national zakat agency, its collection units, and licensed zakat institutions.
- **Pura, vihara, klenteng:** Balinese Hindu temple, Buddhist temple, Chinese temple.

## Notes

- The main button "Contribute Now!" still points to `mailto:daftar@interelij.example` as a placeholder. Replace it in `src/lib/program.ts` once a real address or form exists.
- `next.config.ts` sets `assetPrefix: "./"` only for builds, so the `out/` folder also works from a sub-folder. It is off in `npm run dev`, where a relative prefix stops the page from hydrating.
- The city labels on the globe use CSS Anchor Positioning (current Chrome and Edge); other browsers show the globe without them.
- Every figure in the product windows (program, stages, receipt codes) is display data, not real data.
- The design follows Taste Skill 2.5 (deal: teal-on-paper palette, Urbanist + DM Mono type, hero collage). The full plan is in `PLAN.md`, checker exceptions in `.taste-skill/waivers.json`.
