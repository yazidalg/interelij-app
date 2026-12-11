import { Keypair, StrKey } from "@stellar/stellar-sdk";
import { DEMO_FAUCET_USDC } from "@/lib/config";
import { optionalEnv } from "@/lib/server/env";
import { ContractError, sendUsdc } from "@/lib/server/stellar";

// Waits on Stellar transactions (submit + poll); several in a row on some paths.
export const maxDuration = 60;

// Demo only (testnet): tops up a fresh donor wallet with test USDC so the donate step can be shown.
const COOLDOWN_MS = 10 * 60_000;
const lastSent = new Map<string, number>();

export async function POST(request: Request) {
  const secret = optionalEnv("DEMO_FAUCET_SECRET");
  if (!secret) return Response.json({ error: "Demo faucet is not configured" }, { status: 503 });

  const body = await request.json().catch(() => null);
  const address = typeof body?.address === "string" ? body.address.trim() : "";
  if (!StrKey.isValidContract(address) && !StrKey.isValidEd25519PublicKey(address)) {
    return Response.json({ error: "Send a Stellar G- or C-address" }, { status: 400 });
  }
  const last = lastSent.get(address) ?? 0;
  if (Date.now() - last < COOLDOWN_MS) {
    return Response.json({ error: "This wallet was topped up recently. Try again in a few minutes." }, { status: 429 });
  }
  lastSent.set(address, Date.now());
  try {
    const txHash = await sendUsdc(Keypair.fromSecret(secret), address, DEMO_FAUCET_USDC);
    return Response.json({ txHash, amountUsdc: DEMO_FAUCET_USDC });
  } catch (e) {
    lastSent.delete(address);
    // USDC Stellar Asset Contract error #10: the faucet's own balance is too low.
    if (e instanceof ContractError && e.code === 10) {
      console.error("demo faucet is out of USDC: run pnpm --filter web faucet:refill");
      return Response.json({ error: "The demo faucet is out of test USDC right now. Please try again later." }, { status: 503 });
    }
    console.error("faucet failed", e);
    return Response.json({ error: "Faucet transfer failed. G-addresses need a USDC trustline." }, { status: 502 });
  }
}
