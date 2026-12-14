# How intereliJ works

intereliJ has three kinds of people: **donors** who give, **stewards** who run a house of worship's project, and **anyone** who wants to check the numbers. Funds are USDC on Stellar; rupiah only appears at the very end, when a stage is paid out to the vendor.

## The life of a program

```mermaid
flowchart TD
  A[Steward creates a program<br/>target in rupiah, two stages, 2 of 3 stewards] --> B[Donors give USDC<br/>straight into the escrow]
  B --> C[Steward requests stage 1<br/>with the invoice]
  C --> D{Objection window<br/>a third of donors object?}
  D -- yes --> H[Stage on hold<br/>no approval possible]
  D -- no --> E[2 of 3 stewards approve<br/>in Freighter]
  E --> F[Release from escrow<br/>and rupiah payout to the vendor]
  F --> G[Steward posts the paid receipt<br/>and photos of the work]
  G --> C2[Stage 2 can be requested]
```

1. **A steward creates a program**: the house of worship, a rupiah target and its stages, and the two other stewards. intereliJ creates a Stellar account that only those three stewards control (any two must sign), and an escrow that only that account can approve.
2. **Donors give** with a passkey wallet: Face ID or a fingerprint, no seed phrase, no fees to pay. The USDC goes straight into the escrow. The donor gets a receipt code like `IJ-7K3F` and a secret to keep.
3. **A steward requests a stage** and uploads the invoice. This opens the objection window on Stellar.
4. **Donors can object anonymously** with their secret. Each donation can object once per stage. If objections reach a third of donors, the stage is held.
5. **Two of the three stewards approve.** Each signs in Freighter after a confirmation screen. One signature alone is refused by Stellar.
6. **The stage is released and paid out**: USDC moves from the escrow to the payout account, the rate is checked against Reflector, and rupiah goes to the vendor's QR code.
7. **The steward reports**: the paid receipt and photos of the work. Only then can the next stage be requested.
8. **Anyone can check** every step on the program page, the public dashboard and Stellar Expert.

## What is on chain, and what is private

| Public on Stellar | Private |
|---|---|
| Every donation amount and the escrow balance | Which donor made an objection |
| Each stage's invoice hash, approval and release | The donor's secret (it never leaves their device) |
| The three stewards and the 2 of 3 rule | |
| The number of objections per stage | |
| The payout transaction and the oracle reading | |

Funds stay fully transparent. Zero knowledge only hides **who** objected.
