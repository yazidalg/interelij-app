import "server-only";
import { Address, BASE_FEE, Keypair, Operation, TransactionBuilder, rpc, xdr } from "@stellar/stellar-sdk";
import { publicConfig } from "@/lib/config";
import { serverEnv } from "./env";

// Fee-sponsoring relay for donor passkey wallets (Smart Account Kit `relayerUrl`). The kit posts the host
// function and the wallet's signed auth entries; we wrap them in a transaction paid by our sponsor account.
// The SDF relayer proxy only accepts its own demo origin (CORS 403 for ours, found by the e2e tests), so we
// sponsor fees ourselves. Only three calls are relayed: deploying a wallet from the known passkey account
// WASM, USDC `transfer` (version 1 programs) and `donate` on the version 3 registry (version 2 programs: the USDC
// transfer and the commitment in one call). Everything else is refused, so the sponsor cannot be drained.

export type RelayRequest = { func: string; auth: string[] };

/** Null when allowed, else the reason it is refused. */
export function relayPolicy(func: xdr.HostFunction): string | null {
  if (func.type === "hostFunctionTypeInvokeContract") {
    const call = func.value as xdr.InvokeContractArgs;
    const contract = Address.fromScAddress(call.contractAddress).toString();
    const fn = String(call.functionName);
    if (contract === publicConfig.usdcContractId && fn === "transfer") return null;
    if (publicConfig.registryV3ContractId && contract === publicConfig.registryV3ContractId && fn === "donate") return null;
    return `Only USDC transfers and registry donations are relayed (got ${fn} on ${contract})`;
  }
  if (func.type === "hostFunctionTypeCreateContractV2") {
    const args = func.value as xdr.CreateContractArgsV2;
    const exe = args.executable;
    if (exe.type !== "contractExecutableWasm") return "Only passkey wallet deployments are relayed";
    const hash = Buffer.from((exe as xdr.ContractExecutableWasm).wasmHash.toXdrObject()).toString("hex");
    if (hash === publicConfig.smartAccount.wasmHash) return null;
    return `Only the passkey account WASM is deployed (got ${hash.slice(0, 12)}…)`;
  }
  return "Only wallet deployments, USDC transfers and registry donations are relayed";
}

export class RelayRefused extends Error {}

/** Builds, simulates (enforcing the given auth), signs as sponsor and submits. Returns the tx hash. */
export async function relay(req: RelayRequest): Promise<{ hash: string; status: string }> {
  let func: xdr.HostFunction;
  let auth: xdr.SorobanAuthorizationEntry[];
  try {
    func = xdr.HostFunction.fromXdr(req.func, "base64");
    auth = req.auth.map((a) => xdr.SorobanAuthorizationEntry.fromXdr(a, "base64"));
  } catch {
    throw new RelayRefused("Invalid XDR");
  }
  const refused = relayPolicy(func);
  if (refused) throw new RelayRefused(refused);

  const sponsor = Keypair.fromSecret(serverEnv("RELAY_SPONSOR_SECRET"));
  const server = new rpc.Server(publicConfig.rpcUrl);
  const tx = new TransactionBuilder(await server.getAccount(sponsor.publicKey()), {
    fee: BASE_FEE,
    networkPassphrase: publicConfig.networkPassphrase,
  })
    .setTimeout(60)
    .addOperation(Operation.invokeHostFunction({ func, auth }))
    .build();
  const prepared = await server.prepareTransaction(tx);
  prepared.sign(sponsor);
  const sent = await server.sendTransaction(prepared);
  if (sent.status === "ERROR") throw new Error("Stellar rejected the relayed transaction");
  return { hash: sent.hash, status: sent.status };
}
