import { Address, StrKey } from "@stellar/stellar-sdk";
import type { NextRequest } from "next/server";
import { publicConfig } from "@/lib/config";
import { fromUnits, readContract } from "@/lib/server/stellar";

/** Testnet USDC balance of a wallet (G- or C-address), read from the USDC Stellar Asset Contract. */
export async function GET(request: NextRequest) {
  const address = request.nextUrl.searchParams.get("address") ?? "";
  if (!StrKey.isValidContract(address) && !StrKey.isValidEd25519PublicKey(address)) {
    return Response.json({ error: "Send a Stellar G- or C-address" }, { status: 400 });
  }
  try {
    const units = (await readContract(publicConfig.usdcContractId, "balance", [new Address(address).toScVal()])) as bigint;
    return Response.json({ usdc: fromUnits(units) });
  } catch (e) {
    console.error("balance read failed", e);
    return Response.json({ error: "Could not read the balance from Stellar" }, { status: 502 });
  }
}
