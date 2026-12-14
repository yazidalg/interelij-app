# Payouts and rates

On chain everything is USDC. Rupiah appears in two places only: amounts shown on screen, and the final payout to the vendor.

## The payout

After a stage is released, USDC sits in the program's **payout account** (the escrow keeps Trustless Work's 0.3% fee). The server then runs the payout through a `GaianClient`:

1. **Quote**: rupiah amount, vendor QR, USDC needed. If the full rupiah amount would cost more USDC than the release delivered, it re-quotes for what the USDC buys.
2. **Order**: the provider returns a Stellar transaction. The server checks it is paid **from the payout account** before signing.
3. **Send and verify**: the USDC payment is submitted and its hash reported to the provider.
4. **Status**: the program page polls the order until it completes.

A quote lives 120 seconds, which is why stewards approve in the escrow first and the payout runs right after the release.

{% hint style="warning" %}
**The rupiah leg is a labelled mock.** The Gaian v2 sandbox returned errors on every call during the hackathon. The mock simulates the quote and the rupiah settlement and is marked MOCK in the app; the USDC payment from the payout account is a real testnet transaction. Payouts go to a sandbox test QR, not a real vendor. Setting `GAIAN_MODE=live` switches to the real client.
{% endhint %}

## The rate guard (Reflector)

Just before paying out, the server reads **USDC/USD from Reflector**, Stellar's oracle, and stores the reading with the payout.

* If a **fresh** reading shows USDC more than **2%** away from 1 USD, the payout is **paused**. The USDC stays in the payout account and a steward can **Retry release** once it recovers.
* A **stale** reading (older than 15 minutes) or a missing one does not block, because testnet Reflector often lags. It is shown as stale or unavailable instead.

Reflector has **no IDR feed** on testnet, so the guard cannot check the rupiah rate itself. The rupiah rate of a payout is the provider's quote, and intereliJ never shows a rupiah rate as an oracle rate.

## Rupiah on screen

Rupiah amounts in the app (targets, stage sizes, donation equivalents) use a **live market rate**: CoinGecko USDC/IDR, or open.er-api USD/IDR if that fails, cached for 5 minutes. It is labelled a market rate. If both sources are down, the app falls back to a fixed rate (`NEXT_PUBLIC_IDR_PER_USDC`) labelled "indicative". A new program stores the rate it was created with.
