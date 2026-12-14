---
description: >-
  A shared vault for cross-border community funds. Stewards approve each stage
  together, donors can object anonymously, and every step is verifiable on
  Stellar.
icon: house
cover: .gitbook/assets/cover.png
coverY: 0
layout:
  cover:
    visible: true
    size: hero
  title:
    visible: true
  description:
    visible: true
  tableOfContents:
    visible: true
  outline:
    visible: true
  pagination:
    visible: true
---

# Introduction

**intereliJ** is a shared vault for cross-border religious community funds across Asia-Pacific. Money from the diaspora waits in an escrow on Stellar and is released to a house of worship back home one stage at a time, only when several stewards approve. Donors can object anonymously, and anyone can verify every step.

{% hint style="warning" %}
**Hackathon build on Stellar testnet.** intereliJ uses test USDC, was built for the Stellar "Build Your Bridge" hackathon (December 2026) and is not audited. See [Limitations](limitations.md).
{% endhint %}

## Why intereliJ

Migrant workers and diaspora families across Asia-Pacific send money home every month, and part of it goes to the mosque, church, pura, vihara or klenteng in their home town. The money arrives, but the trust does not travel with it.

| | |
| --- | --- |
| **US$343B** | Remittances to South Asia (US$207B) and East Asia and Pacific (US$136B) in 2024, World Bank estimates[^1] |
| **1 person** | Usually controls a community project's account: the treasurer |
| **0 say** | Anonymous donors have no voice in how a project's money is spent |

Today donors rarely see where their gift goes, one person can move the money alone, and giving anonymously means giving up oversight. Existing tools are bookkeeping apps. They record what the treasurer did; they cannot stop a bad withdrawal.

## How intereliJ fixes it

{% columns %}
{% column width="50%" %}
### <i class="fa-vault">:vault:</i> Stage escrow

Donations wait in a Trustless Work escrow on Stellar, split into stages such as "roof materials" and "paint and finishing". Nobody holds the money in between.

### <i class="fa-users">:users:</i> 2 of 3 stewards

Each stage is released only when two of three stewards sign. Stellar itself rejects an approval signed by one person.
{% endcolumn %}

{% column width="50%" %}
### <i class="fa-user-secret">:user-secret:</i> Anonymous objections

A zero-knowledge proof shows an objection comes from a real donor without saying which one. If a third of donors object, the stage is held.

### <i class="fa-magnifying-glass-dollar">:magnifying-glass-dollar:</i> Public by default

Every donation, approval, release and payout links to Stellar Expert. Stewards post the paid receipt and photos after each stage.
{% endcolumn %}
{% endcolumns %}

<figure><img src=".gitbook/assets/dashboard-stats.png" alt="The intereliJ public dashboard: rupiah paid out, USDC in escrow, released, anonymous donations, verified objections and programs"><figcaption><p>The public dashboard. Every number links to a Stellar transaction.</p></figcaption></figure>

## Start here

<table data-view="cards"><thead><tr><th></th><th></th><th></th><th data-hidden data-card-target data-type="content-ref"></th></tr></thead><tbody>
<tr><td><h3><i class="fa-route">:route:</i></h3></td><td><strong>How it works</strong></td><td>The life of a program in eight steps, and what is public or private.</td><td><a href="getting-started/overview.md">overview.md</a></td></tr>
<tr><td><h3><i class="fa-play">:play:</i></h3></td><td><strong>Try the demo</strong></td><td>Donate, object and approve on testnet in about ten minutes.</td><td><a href="getting-started/demo.md">demo.md</a></td></tr>
<tr><td><h3><i class="fa-hand-holding-heart">:hand-holding-heart:</i></h3></td><td><strong>I want to give</strong></td><td>Passkey wallet, receipt code and how to object anonymously.</td><td><a href="guides/donors.md">donors.md</a></td></tr>
<tr><td><h3><i class="fa-building-columns">:building-columns:</i></h3></td><td><strong>I'm on a board</strong></td><td>Create a program, request a stage and approve with two other stewards.</td><td><a href="guides/stewards.md">stewards.md</a></td></tr>
<tr><td><h3><i class="fa-diagram-project">:diagram-project:</i></h3></td><td><strong>Architecture</strong></td><td>Who holds what, and one stage end to end.</td><td><a href="how-it-works/architecture.md">architecture.md</a></td></tr>
<tr><td><h3><i class="fa-file-lines">:file-lines:</i></h3></td><td><strong>Whitepaper</strong></td><td>The design, trust model, privacy and roadmap in depth.</td><td><a href="whitepaper.md">whitepaper.md</a></td></tr>
</tbody></table>

## Resources

| Resource | Link |
| --- | --- |
| Live app (testnet) | [app.interelij.com](https://app.interelij.com) |
| Demo program | [Masjid Al-Ikhlas renovation](https://app.interelij.com/programs/rju56dze) |
| Public dashboard | [app.interelij.com/dashboard](https://app.interelij.com/dashboard) |
| Landing page | [interelij.com](https://interelij.com) |
| Source code | [github.com/yazidalg/interelij-app](https://github.com/yazidalg/interelij-app) |

## Built on Stellar

| Piece | What it does in intereliJ |
| --- | --- |
| **Trustless Work** | Multi-release escrow that holds donations per stage |
| **Stellar multisig** | The escrow's approver account: 3 stewards, any 2 must sign |
| **ZK on Soroban** | Groth16 proofs checked on chain for anonymous objections |
| **Smart Account Kit** | Passkey wallets for donors: Face ID or fingerprint, no seed phrase, no fees |
| **Reflector** | USDC/USD oracle check before every payout |
| **Gaian** | USDC to rupiah payout to the vendor's QR code (labelled mock on testnet) |

More detail in [Stellar components](how-it-works/stellar-components.md).

## Proof it works

| | |
| --- | --- |
| **Full demo path** | Runs end to end on Stellar testnet, desktop and phone |
| **130+ tests** | Unit and API route tests, plus 16 registry contract tests |
| **0.6 s** | Time to build an objection proof in the browser |
| **~31M of 400M** | Soroban instructions used to verify one Groth16 proof |

See [Proof it works](project/proof.md) for test coverage and transactions you can check yourself.

{% hint style="info" %}
New to escrow, stewards or zero-knowledge proofs? The [Glossary](project/glossary.md) explains every term in one line.
{% endhint %}

[^1]: World Bank, ["In 2024, remittance flows to low- and middle-income countries are expected to reach $685 billion"](https://blogs.worldbank.org/en/peoplemove/in-2024--remittance-flows-to-low--and-middle-income-countries-ar), People Move blog, December 2024.
