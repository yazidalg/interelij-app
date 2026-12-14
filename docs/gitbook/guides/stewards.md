# For stewards

Stewards are the board of a house of worship: the people who request money for each stage and approve its release. Every program has **three stewards, and any two must approve** a release.

## What you need

* [Freighter](https://www.freighter.app/) set to **Testnet**: the browser extension on a computer, or the Freighter app on a phone (intereliJ connects to it over WalletConnect).
* The Stellar addresses of the two other stewards.

## Sign in

Go to [/login](https://app.interelij.com/login) or **I’m on a board** on the start page. Freighter asks you to sign a short challenge. This proves you own the address; it does not move any money.

## Create a program

On [/programs/new](https://app.interelij.com/programs/new), fill in:

* **The house of worship**: faith (mosque, church, pura, vihara, klenteng, synagogue or other), city and board name. One steward account serves one house of worship, but a house can run several programs.
* **The target in rupiah and its stages.** Rupiah turns into USDC at the live market rate when you create the program.
* **The other two stewards.**

intereliJ then creates, on Stellar:

1. **An approver account** whose only signers are the three stewards, any two required.
2. **An escrow** (Trustless Work) with one milestone per stage, which only that approver account can approve.

## Request a stage

When a stage is due, open the program and choose **Request this stage**. Upload the invoice (PDF, PNG or JPEG, up to 5 MB) and say what it covers. intereliJ records the invoice's hash on the escrow milestone and opens the objection window for donors.

## Approve a stage

The approval queue is on the **steward board** ([/board/approvals](https://app.interelij.com/board/approvals)) and on the program page.

1. Choose **Review and approve**.
2. Check the invoice, tick the box and type `APPROVE`.
3. Sign in Freighter (on a phone, the Freighter app opens).

The first signature is stored; the stage waits for one more steward. When a second steward signs, the approval is submitted to Stellar, the stage is released from the escrow and the rupiah payout starts. A pending approval expires after 24 hours and can be signed again.

{% hint style="warning" %}
You cannot approve a stage that is **on hold**: a third or more of donors objected to it.
{% endhint %}

If the release or payout does not finish (for example the payout paused because USDC was off its peg), any steward can use **Retry release**.

## Report on a stage

After a stage is released, post the report: the **paid receipt** (stamped or signed as paid, up to 4 files) and **photos of the work** (up to 8). Donors see it on the program page and in the news. **The next stage can only be requested after this report.** The board overview reminds you with "Report needed".
