import { Address, Operation, contract, nativeToScVal, rpc } from "@stellar/stellar-sdk";
import { publicConfig } from "@/lib/config";

// The registry's donate(program, from, amount, commitment) for passkey wallets (Smart Account Kit). Built like the
// kit's own token transfers: simulated with no source account, so the result carries the one auth entry the smart
// wallet must sign (donate, with the nested USDC transfer under it). The kit then signs it with the passkey,
// re-simulates and submits through our fee relay, which allows donate on the version 3 registry only.

const USDC_DECIMALS = 7;

/** USDC with up to 7 decimals to stroops, exactly (no floating point beyond the input). */
export function usdcToUnits(amount: number): bigint {
  const [whole, frac = ""] = amount.toFixed(USDC_DECIMALS).split(".");
  return BigInt(whole) * BigInt(10 ** USDC_DECIMALS) + BigInt(frac.padEnd(USDC_DECIMALS, "0"));
}

// Registry errors a donor can act on (contracts/contracts/registry Error enum).
const REGISTRY_ERRORS: Record<string, string> = {
  "#2": "This anonymous key is already registered. Please try again.",
  "#10": "This program cannot take donations through the registry yet.",
  "#11": "The smallest donation to this program is 1 USDC.",
  "#12": "This program cannot take donations right now: its escrow no longer matches what was set at creation.",
  "#13": "This program cannot take donations right now: its escrow no longer matches what was set at creation.",
};

export async function buildDonateCall(input: {
  registryId: string;
  programId: string;
  from: string;
  amount: number;
  commitment: bigint;
}): Promise<contract.AssembledTransaction<unknown>> {
  const op = Operation.invokeContractFunction({
    contract: input.registryId,
    function: "donate",
    args: [
      nativeToScVal(input.programId, { type: "symbol" }),
      new Address(input.from).toScVal(),
      nativeToScVal(usdcToUnits(input.amount), { type: "i128" }),
      nativeToScVal(input.commitment, { type: "u256" }),
    ],
  });
  const tx = await contract.AssembledTransaction.buildWithOp(op, {
    contractId: input.registryId,
    networkPassphrase: publicConfig.networkPassphrase,
    rpcUrl: publicConfig.rpcUrl,
    method: "donate",
    parseResultXdr: (v) => v,
    timeoutInSeconds: 120,
  });
  const sim = tx.simulation;
  if (sim && rpc.Api.isSimulationError(sim)) {
    const code = sim.error.match(/Error\(Contract, (#\d+)\)/)?.[1];
    // The nested USDC transfer's own errors reuse low codes (#10 balance), so check its balance message first.
    if (/resulting balance is not within|insufficient|balance/i.test(sim.error)) {
      throw new Error("Not enough USDC in your wallet for this amount.");
    }
    throw new Error((code && REGISTRY_ERRORS[code]) || "Could not prepare the donation on Stellar. Try again.");
  }
  return tx;
}
