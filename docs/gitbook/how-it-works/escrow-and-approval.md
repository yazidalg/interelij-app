# Escrow and 2 of 3 approval

## The escrow

Each program gets a [Trustless Work](https://www.trustlesswork.com/) **multi-release escrow** on Stellar, with one milestone per stage. Donors pay USDC straight into it. A milestone can only be released after it is approved, and its funds go to one fixed receiver: the program's payout account.

## The approver: a classic Stellar multisig account

Trustless Work escrows have a single approver, not a list. So intereliJ makes the approver a classic Stellar account with:

* the three stewards as signers, weight 1 each,
* the master key set to weight 0 (nobody holds it),
* thresholds set to 2.

Any transaction from that account, including the escrow approval, needs two steward signatures. This is enforced by Stellar itself: a transaction with one signature is rejected by the network, whatever our server does.

## Collecting signatures

1. A steward chooses **Review and approve**. The server builds the Trustless Work approval transaction for that milestone, with a 24 hour time bound.
2. The steward signs it in Freighter. The server stores the signed transaction.
3. A second steward signs the same transaction. The server checks both signatures belong to stewards of this program, then submits it.
4. Once it lands, the server closes the objection window, releases the milestone to the payout account with its release signer, and starts the payout.

Stewards sign with Freighter because Trustless Work approvals need a classic `G…` signer; passkey smart accounts (`C…`) cannot sign them (day 1 spike result).

## The objection hold

Before collecting or submitting an approval, the server asks the registry contract `is_held(program, stage)`: true when objections are at least a third of registered donations. A held stage cannot be approved in the app.

{% hint style="info" %}
This hold is enforced by intereliJ's server, not by the escrow. Three stewards who sign an approval outside the app could still submit it directly to Stellar. The objections stay public on chain either way.
{% endhint %}

## Sign-in

Steward sessions use a SEP-10 style challenge: the server sends a transaction that can never be valid on chain (sequence 0), the steward signs it in Freighter, and the server checks the signature before setting a session cookie. All steward routes require that session.
