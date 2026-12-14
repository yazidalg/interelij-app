# Screens manifest

Docs screenshots for the GitBook, taken Dec 14 2026 on Stellar testnet from the local e2e build (test signer for
stewards) with a fresh program, "Masjid Al-Ikhlas renovation" (Bandung). The steward created it through
`/programs/new`, then 3 seeded donors plus one passkey donor funded it (13 USDC). Viewport screenshots at
deviceScaleFactor 2. Donor shots are an iPhone viewport (390x844), steward and public shots desktop (1440x900).
`s01-login.png` comes from a normal local build, because the e2e build hides the WalletConnect option on purpose.

## Donor (390x844)

| File | What it shows |
| --- | --- |
| `d01-give-home.png` | `/give`: the "Where is home for you?" town search with results for "Bandung" |
| `d02-explore.png` | `/give/explore`: the faith filter ("All faiths") and the program list |
| `d03-program.png` | Program page: escrow balance, raised and donations figures, and the start of the stages |
| `d04-create-passkey.png` | Donate panel with "Create passkey wallet" and "Use existing passkey" |
| `d05-wallet-ready.png` | New passkey wallet: 10 USDC balance after the faucet, Donate and "Get 10 test USDC" buttons |
| `d06-donate-amount.png` | 1 USDC entered with its rupiah estimate at the live market rate |
| `d07-receipt-secret.png` | Receipt code after donating, with the secret to save for objections |
| `d08-my-donations.png` | `/give/mine`: the wallet card, where the money is now and the receipt |
| `d09-objection-form.png` | Objection panel with the saved secret loaded, ready to prove and object |
| `d10-objection-verified.png` | "1 verified objection from 4 donors" and "Objection verified on Stellar" with the proof time |
| `d11-objection-blocked.png` | Second objection with the same donation refused: "You already objected to this stage" |
| `d12-lookup.png` | `/lookup` with the receipt found: amount, program, Stellar links and where the funds are |
| `d13-news.png` | `/give/news`: "Report posted: Roof: materials and labor" on top of the payout, release and approval news |

## Steward (1440x900)

| File | What it shows |
| --- | --- |
| `s01-login.png` | `/login`: donor passkey and steward Freighter, with the note on the Freighter phone app over WalletConnect |
| `s02-board.png` | `/board` overview: stage 2 next, escrow, released, raised and open objections, the program's stages |
| `s03-new-program-house.png` | `/programs/new`, step 1: house of worship (name, Masjid, Bandung, what the funds are for) |
| `s04-new-program-stages.png` | `/programs/new`, step 2: rupiah target split into the two stages, with the USDC estimate |
| `s05-new-program-stewards.png` | `/programs/new`, step 3: Collective trust 2 of 3 and the three steward accounts |
| `s06-program-created.png` | The new program's page with its "Verify on Stellar" links (escrow, approver, payout account) |
| `s07-request-stage.png` | Stage 1 request form with the invoice attached and a note |
| `s08-stage-requested.png` | Stage 1 requested: "Objections open", invoice and Stellar links, 0 of 2 signed |
| `s09-approvals.png` | `/board/approvals`: the queue with stage 1 waiting for signatures |
| `s10-approve-confirm.png` | Approval confirmation: invoice box ticked and APPROVE typed |
| `s11-one-of-two.png` | After the first signature: "1 of 2 signed", one more steward needed |
| `s12-paid-out.png` | Stage 1 released and paid out: MOCK label, USDC/USD oracle reading, payout status completed, the report |
| `s13-post-report.png` | Report form with the paid receipt and two work photos attached |
| `s14-board-objections.png` | `/board/objections`: 1 of 2 to hold, 4 registered donors, the verified objection |
| `s15-board-payouts.png` | `/board/payouts`: the stage 1 payout (MOCK) and stage 2 still to come |

## Public (1440x900)

| File | What it shows |
| --- | --- |
| `p01-dashboard.png` | `/dashboard` top: rupiah paid out, USDC in escrow and released, donations, objections, programs |
| `p02-dashboard-payouts.png` | `/dashboard` payouts section after the payout, and the stewards of each program |
| `p03-verify-links.png` | Program page "Verify on Stellar": escrow, approver and payout links and the donation transactions |

## Files used in the flow

- Invoice and paid receipt: plain documents rendered for this run (line items for roof tiles, battens and labor,
  Rp 163.000), with no store name.
- Work photos (Wikimedia Commons):
  - "Roof tiles packed in crate 1.jpg" by W.carter, CC BY-SA 4.0
  - "Muncan Bali Indonesia Construction-site-01.jpg" by CEphoto, Uwe Aranas, CC BY-SA 3.0
