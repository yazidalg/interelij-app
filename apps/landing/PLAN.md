# intereliJ landing page: plan (Taste Skill 2.5)

Line 1, kind: software (fintech). page-type software, site-kind software.
Line 2, deal: hero collage · palette teal-on-paper (off-white ground and one teal ink: a ledger look that reads as money handled with care, close to the reference's monochrome) · type urbanist (Urbanist + DM Mono) · radius soft · nav-centre · footer-columns · close-word · rhythm surface-pairs · buttons tonal · mark ring · moments marquee-row, liquid-type · hero lit ground sage · the one effect: a Three.js bridge in the [data-visual] frame of #alur (client's library choice, in place of the kit's shader grounds).

Design reference: ondo.finance as a description only (monochrome ground, geometric display face, two-tone headings with a muted second sentence, data cards with mono figures, a large wordmark in the footer). Nothing copied: no code, copy, pictures or its scroll-shrink hero.

Libraries (client's choice): Next.js static export, Tailwind v4, shadcn/ui (Button, Tabs, Badge), Motion (hero entrance, tab indicator, card loop, ZK states, menu), GSAP ScrollTrigger (marquee-row scoped to its section, liquid-type filter), NumberFlow (figures that change on click and in the card loop), Three.js (the bridge).

## Fact sheet
- What it is: cross-border donation escrow for houses of worship in Indonesia, on Stellar.
- For whom: Indonesian diaspora and migrant workers abroad (donors); house-of-worship boards (pengurus).
- Today instead: cash box and one treasurer's ledger; transfers to a personal account.
- True difference: funds held per stage in a Trustless Work escrow; release needs 2 of 3 board members (preset per tradition); rupiah paid by Gaian to the shop's QR; donors anonymous, can object with a ZK proof.
- Numbers: 2 of 3 approvers; up to 5 approvers; objection threshold one third of donors.
- A limit: testnet prototype; anonymity is thin with few donors; not for zakat yet.
- Main action: Daftarkan rumah ibadah (mailto stand-in on .example).

## Voice card
Voice: plain-technical, Indonesian, "kamu" for the donor, "kami" never needed; exact, not cold; the product is the subject in feature lines.
Sentences 8 to 18 words. No humour. House words: tahap, pengurus, escrow, rupiah, kode kuitansi. Never: virtue words, puns, a strip of claims.

## Screens (1440x900)
1. hero (1) collage: h1 + lead + 2 buttons + proof line; window of the program on a sage lit ground; result card loop (NumberFlow) with pause.
2. #pernyataan (1) statement moment liquid-type: the brand line, a fact under it. No picture (allowed once).
3. #program (1) app-frame: one app window, tahap list beside the open tahap; click swaps with NumberFlow.
4. #alur (1) the effect: Three.js bridge in the [data-visual] frame, labels in HTML, pause button.
5. #tata-kelola (1) tabs-tour (shadcn Tabs, click only): four presets, config fragment per tab.
6. #diaspora (1) marquee-row moment (GSAP, its own section): cities row, three facts.
7. #privasi (1) surface ground, split: three points + one admission; ZK objection panel (Motion states, NumberFlow count).
8. #faq (1) open answers, two columns, no accordion.
9. footer.closing (1) close-word + footer-columns.
Beats: 2, 4, 6. Picture-less: 2 and 8, never neighbours.
