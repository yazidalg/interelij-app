---
description: What is tested, how, and transactions you can check yourself.
icon: badge-check
---

# Proof it works

Everything below runs against **real Stellar testnet**, Trustless Work and Supabase. Only the rupiah settlement is simulated, and it is labelled MOCK wherever it appears.

## At a glance

| | |
| --- | --- |
| **Full demo path** | Passes end to end on a desktop (1440 wide) and an iPhone (390 wide) viewport |
| **130+ tests** | Unit and API route tests (Vitest) for every step from program creation to payout |
| **16 tests** | For the Soroban registry contract, including the double-objection case |
| **0.6 s** | Time to build an objection proof in the browser |
| **~31M of 400M** | Soroban instructions used to verify one Groth16 proof on chain |
| **13,518 stroops** | Fee for that verification transaction |

## What the end-to-end run covers

{% stepper %}
{% step %}
### Public dashboard

Loads in English and Indonesian.
{% endstep %}

{% step %}
### Steward requests a stage

Steward 1 signs in and requests stage 1 with an invoice.
{% endstep %}

{% step %}
### Donor gives

A donor creates a passkey wallet, takes test USDC, donates and gets a receipt and secret.
{% endstep %}

{% step %}
### Anonymous objection

The donor objects with a ZK proof built in the page. A second objection from the same donation is refused.
{% endstep %}

{% step %}
### Lookup

`/lookup` finds the donation by its receipt code.
{% endstep %}

{% step %}
### Approval, release and payout

2 of 3 stewards approve; the stage is released and paid out with the oracle reading.
{% endstep %}
{% endstepper %}

How to run it yourself is in [Testing](../developers/testing.md).

## Day-one checks we ran before building

| Check | Result |
| --- | --- |
| Poseidon hash in Soroban matches circomlib | **Pass** on every test input |
| Groth16 proof verified on Stellar testnet | **Pass** ([transaction](https://stellar.expert/explorer/testnet/tx/319d8646b9989c9253821ccc5adbcca81348df8d9492ea246f966664b74b3107)); a tampered input is rejected |
| Trustless Work multi-release escrow, 2 of 3 approval, release | **Pass** with a multisig approver ([escrow](https://stellar.expert/explorer/testnet/contract/CABUIJOBYP5VSEONSQEOY7VMRDZIGS2QOL4LIBNVSO5WVBEQBDUS5P2D)); one signature alone fails with `tx_bad_auth` |
| Passkey signs a Trustless Work approval | **Fail**, so stewards sign with Freighter |
| Reflector rupiah feed | **Not available** on testnet, so the guard checks USDC/USD |
| Gaian sandbox | **Unavailable** (errors on every call), so settlement is a labelled mock |

<figure><img src="../.gitbook/assets/dashboard.png" alt="The full public dashboard with programs, payouts and stewards"><figcaption><p>The public dashboard, live on testnet.</p></figcaption></figure>

## Check it yourself

* Open the [demo program](https://app.interelij.com/programs/rju56dze) and follow any link to Stellar Expert.
* Look up a receipt code at [/lookup](https://app.interelij.com/lookup).
* See every program's totals on the [public dashboard](https://app.interelij.com/dashboard).
* Step-by-step help is in [Verify anything on Stellar](../guides/verify.md).
