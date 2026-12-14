# Limitations

intereliJ is a hackathon build on testnet. This is the honest list.

* **The rupiah payout is a labelled mock.** The Gaian v2 sandbox returned errors on every call. The USDC payment from the payout account is real; the rupiah settlement is simulated and marked MOCK. Payouts go to a sandbox test QR, not a real vendor.
* **Reflector is USD only.** There is no IDR feed on testnet. The rate guard checks USDC/USD; the rupiah rate is the payout provider's quote, and rupiah on screen uses a labelled market rate. intereliJ never shows a rupiah rate as an oracle rate.
* **The objection hold is enforced by our server.** It refuses to collect or submit approvals for a held stage, but three stewards signing outside the app could still submit an approval to Stellar directly.
* **Small anonymity set.** An objector is hidden among the program's registered donations: 1 in 5 with 5 demo donors, and less if timing gives them away. Each objection is per donation, not per person.
* **Commitments are registered by our server** after it checks the deposit, because the passkey transfer and the registry call are separate transactions.
* **Trusted setup** is one local phase 2 contribution on the public Perpetual Powers of Tau. A real launch needs a multi-party ceremony.
* **Freighter on phones is new.** Steward sign-in through the Freighter app over WalletConnect has not been tried on every device. The extension on a computer works the same way.
* **Not audited.** Testnet keys only. The demo faucet gives test USDC to anyone.
