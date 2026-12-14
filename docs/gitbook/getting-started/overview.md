---
description: The life of a program, from the first donation to the paid receipt.
icon: route
---

# How intereliJ works

intereliJ has three kinds of people: **donors** who give, **stewards** who run a house of worship's project, and **anyone** who wants to check the numbers. Funds are USDC on Stellar. Local currency only appears at the very end, when a stage is paid out to the vendor.

## The life of a program

```mermaid
flowchart LR
  A[Create program] --> B[Donors give]
  B --> C[Request stage]
  C --> D{A third of donors<br/>object?}
  D -- yes --> H[Stage held]
  D -- no --> E[2 of 3 approve]
  E --> F[Release and payout]
  F --> G[Report]
  G --> C
```

{% stepper %}
{% step %}
### A steward creates a program

The house of worship, a rupiah target split into stages, and the two other stewards. intereliJ creates a Stellar account that only those three stewards control (any two must sign), and an escrow that only that account can approve.
{% endstep %}

{% step %}
### Donors give

With a passkey wallet: Face ID or a fingerprint, no seed phrase, no fees to pay. The USDC goes straight into the escrow. The donor gets a receipt code like `IJ-7K3F` and a secret to keep.
{% endstep %}

{% step %}
### A steward requests a stage

They upload the invoice. Its hash is recorded on the escrow, and the objection window opens on Stellar.
{% endstep %}

{% step %}
### Donors can object anonymously

With their secret, a donor proves they gave to this program without revealing which donation is theirs. Each donation can object once per stage. If objections reach a third of donors, the stage is held.
{% endstep %}

{% step %}
### Two of the three stewards approve

Each signs in Freighter after a confirmation screen. One signature alone is refused by Stellar itself.
{% endstep %}

{% step %}
### The stage is released and paid out

USDC moves from the escrow to the payout account, the USDC/USD rate is checked against Reflector, and rupiah goes to the vendor's QR code.
{% endstep %}

{% step %}
### The steward reports

The paid receipt and photos of the work. Only then can the next stage be requested.
{% endstep %}

{% step %}
### Anyone can check

Every step is on the program page, the public dashboard and Stellar Expert.
{% endstep %}
{% endstepper %}

<figure><img src="../.gitbook/assets/program.png" alt="A program page: USDC in escrow, two stages, the donate panel, the 2 of 3 stewards and links to verify on Stellar"><figcaption><p>A program page: escrow balance, stages, stewards and links to verify every step on Stellar.</p></figcaption></figure>

## What is public, and what is private

| Public on Stellar | Private |
| --- | --- |
| Every donation amount and the escrow balance | Which donor made an objection |
| Each stage's invoice hash, approval and release | The donor's secret (it never leaves their device) |
| The three stewards and the 2 of 3 rule | Donor names (never stored) |
| The number of objections per stage | |
| The payout transaction and the oracle reading | |

{% hint style="success" %}
**Funds stay fully transparent.** Zero knowledge only hides **who** objected, never where the money went.
{% endhint %}
