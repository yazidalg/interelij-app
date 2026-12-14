# For donors

You can give to any house of worship on intereliJ, of any faith, from anywhere. Giving is anonymous by default and free.

## 1. Find a program

Open [app.interelij.com/give](https://app.interelij.com/give) and search your home town. You see the houses of worship near it and their programs. **Explore** lists every program, filtered by faith.

## 2. Create your wallet

In the **Donate** panel on a program page, choose **Create passkey wallet**. Your phone or computer asks for your fingerprint, face or PIN. That passkey is your wallet: there is no seed phrase to write down, and intereliJ pays the network fees.

Already made one on this device? Choose **Use existing passkey**.

## 3. Donate

On testnet, use the faucet button to get 10 test USDC. Enter an amount and confirm with your passkey. The USDC goes straight from your wallet into the program's escrow on Stellar. intereliJ never holds it.

You then get:

* **A receipt code** (like `IJ-7K3F`). Use it at [/lookup](https://app.interelij.com/lookup) to follow your donation. It also appears under **My donations** on this device.
* **A secret** (`ijsecret-…`). Save it somewhere safe. It is the only way to object later, and nobody, including intereliJ, can recover it.

## 4. Follow the money

Your receipt shows where your program stands: which stage is waiting, approved, released or paid out, with links to each transaction on Stellar Expert. After each stage the stewards post the paid receipt and photos of the work, which appear on the program page and in **News**.

## 5. Object if something looks wrong

When the stewards request a stage, they upload the invoice and an objection window opens. If you disagree with it:

1. On the program page, choose **Object anonymously**.
2. Paste your secret.
3. Your browser builds a zero-knowledge proof that you are one of the donors, without revealing which. Only the proof is sent.

Each donation can object **once per stage**. If objections reach **a third of donors**, the stage is put on hold and the stewards cannot approve it. See [Anonymous objections](../how-it-works/anonymous-objections.md) for how this works.

{% hint style="info" %}
Your secret never leaves your device. The objection is sent through intereliJ's relay, so your wallet address is not attached to it either.
{% endhint %}
