# Verify anything on Stellar

You do not have to trust intereliJ. Every number on the site can be checked on Stellar testnet through [Stellar Expert](https://stellar.expert/explorer/testnet).

## On a program page

| What you see | What to check on Stellar Expert |
|---|---|
| Escrow balance | The escrow contract's USDC balance |
| Stewards and "2 of 3" | The approver account: three signers of weight 1, thresholds 2, master key weight 0 |
| A donation | The USDC transfer from the donor's wallet to the escrow |
| A stage request | The registry call that opened the objection window, and the invoice hash on the escrow milestone |
| Objections | The registry contract's objection count for that stage |
| Approval and release | The approval transaction (two steward signatures) and the release to the payout account |
| Payout | The USDC payment from the payout account and the Reflector USDC/USD reading taken just before it |

## Receipts

Anyone with a receipt code can look it up at [/lookup](https://app.interelij.com/lookup): the program, the amount, the stage status and the transaction links. A receipt code does not reveal a donor's secret, so it cannot be used to object.

## Public dashboard

[/dashboard](https://app.interelij.com/dashboard) adds up every program: rupiah paid out, USDC held and released, anonymous donations, verified objections and stages on hold.

## Check the invoice

The program page lets you open each invoice. Its SHA-256 hash is stored on the escrow milestone when the stage is requested, so a swapped file would no longer match.
