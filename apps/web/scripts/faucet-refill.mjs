// Buys test USDC for the demo faucet on the testnet DEX with the faucet's own XLM.
//   pnpm --filter web faucet:refill [amount]      (default 300 USDC; reads DEMO_FAUCET_SECRET from .env.local)
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { Asset, Horizon, Keypair, Networks, Operation, TransactionBuilder } from "@stellar/stellar-sdk";

const env = Object.fromEntries(
  readFileSync(fileURLToPath(new URL("../.env.local", import.meta.url)), "utf8").split("\n")
    .map((l) => l.match(/^([A-Z0-9_]+)=(.*)$/)).filter(Boolean).map((m) => [m[1], m[2].replace(/^"|"$/g, "")]),
);
const amount = process.argv[2] ?? "300";
const faucet = Keypair.fromSecret(env.DEMO_FAUCET_SECRET);
const usdc = new Asset("USDC", env.NEXT_PUBLIC_USDC_ISSUER);
const horizon = new Horizon.Server(env.NEXT_PUBLIC_STELLAR_HORIZON_URL ?? "https://horizon-testnet.stellar.org");

const paths = await horizon.strictReceivePaths([Asset.native()], usdc, amount).call();
const best = paths.records[0];
if (!best) throw new Error("No XLM to USDC path on the testnet DEX right now");
const sendMax = (Number(best.source_amount) * 1.05).toFixed(7);
const tx = new TransactionBuilder(await horizon.loadAccount(faucet.publicKey()), { fee: "1000", networkPassphrase: Networks.TESTNET })
  .setTimeout(60)
  .addOperation(Operation.pathPaymentStrictReceive({ sendAsset: Asset.native(), sendMax, destination: faucet.publicKey(), destAsset: usdc, destAmount: amount, path: [] }))
  .build();
tx.sign(faucet);
const res = await horizon.submitTransaction(tx);
const acc = await horizon.loadAccount(faucet.publicKey());
console.log(`bought ${amount} USDC for at most ${sendMax} XLM: ${res.hash}`);
console.log("faucet now:", acc.balances.map((b) => `${b.asset_code ?? "XLM"} ${b.balance}`).join(", "));
