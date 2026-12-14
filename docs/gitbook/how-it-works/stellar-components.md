# Stellar components

| Component | What intereliJ uses it for |
|---|---|
| **Trustless Work** multi-release escrow | Holds each program's funds, one milestone per stage; approve and release per milestone |
| **Classic multisig account** | The escrow's approver: 3 steward signers, weight 1, threshold 2 |
| **Soroban registry contract** (ours) | Commitments in a Poseidon Merkle tree, Groth16 verification, nullifiers, objection counts and the hold rule |
| **Soroban BN254 and Poseidon host functions** | Proof verification and tree hashing on chain |
| **Smart Account Kit** (passkeys) | Donor wallets: a passkey instead of a seed phrase |
| **Fee relay** (ours, `/api/relay`) | Pays network fees for donor wallets. It relays only wallet deploys and USDC transfers |
| **Freighter** via Stellar Wallets Kit | Steward sign-in and approval signatures: the browser extension, or the phone app over WalletConnect |
| **Reflector** (CEX/DEX oracle) | USDC/USD rate guard before each payout |
| **Testnet USDC** (Circle) and its Stellar Asset Contract | The donated asset |
| **Stellar Expert** | Public links for every account, contract and transaction |

## Contracts and accounts per program

Creating a program makes, on testnet:

* one **approver account** (classic, 2 of 3 stewards),
* one **escrow contract** (Trustless Work),
* a program entry in the shared **registry contract**.

The **payout account** and the **release signer** are shared server accounts. The registry contract is shared by all programs, with separate trees, windows and counts per program.
