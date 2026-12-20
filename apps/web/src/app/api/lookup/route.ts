import type { NextRequest } from "next/server";
import { normalizeReceiptCode } from "@/lib/receipt";
import { crossChainOf } from "@/lib/server/cctp";
import { getProgramView } from "@/lib/server/program-view";
import { getStore } from "@/lib/server/store";
import { stagePhase } from "@/lib/stage-phase";

// Receipt lookup. Codes are short (30^4), so limit guesses per client to slow enumeration. In-memory, per
// server instance: enough for the demo, not a real rate limiter.
const WINDOW_MS = 60_000;
const MAX_PER_WINDOW = 20;
const hits = new Map<string, number[]>();

function limited(client: string, now = Date.now()) {
  const recent = (hits.get(client) ?? []).filter((t) => now - t < WINDOW_MS);
  recent.push(now);
  hits.set(client, recent);
  return recent.length > MAX_PER_WINDOW;
}

export async function GET(request: NextRequest) {
  const client = request.headers.get("x-forwarded-for")?.split(",")[0].trim() || "local";
  if (limited(client)) return Response.json({ error: "Too many lookups. Wait a minute and try again." }, { status: 429 });

  const code = normalizeReceiptCode(request.nextUrl.searchParams.get("code") ?? "");
  if (!code) return Response.json({ error: "A receipt code looks like IJ-7K3F" }, { status: 400 });

  const donation = await getStore().getDonationByCode(code);
  if (!donation) return Response.json({ error: `No donation found for ${code}` }, { status: 404 });
  const view = await getProgramView(donation.programId);
  if (!view) return Response.json({ error: `No donation found for ${code}` }, { status: 404 });

  const { program: p } = view;
  return Response.json({
    // The commitment value and leaf index stay private: the code holder only needs proof it was registered.
    donation: {
      receiptCode: donation.receiptCode,
      amountUsdc: donation.amountUsdc,
      createdAt: donation.createdAt,
      txHash: donation.txHash,
      commitmentTxHash: donation.commitmentTxHash,
    },
    // Given from another chain (CCTP): the EVM burn and the Stellar mint that funded this donation.
    crossChain: await crossChainOf(donation.txHash),
    program: {
      id: p.id, name: p.name, worshipType: p.worshipType, country: p.country, currency: p.currency, city: p.city,
      escrowContractId: p.escrowContractId,
    },
    escrow: view.escrow,
    stages: p.stages.map((s, i) => {
      const v = view.stages[i];
      return {
        title: s.title,
        amountFiat: s.amountFiat,
        amountUsdc: s.amountUsdc,
        status: stagePhase(v),
        objections: v.objections ? { objections: v.objections.objections, donors: v.objections.donors, held: v.objections.held } : null,
        releaseTxHash: v.state?.releaseTxHash ?? null,
        payout: v.state?.payout
          ? { fiatAmount: v.state.payout.fiatAmount, fiatCurrency: v.state.payout.fiatCurrency, status: v.state.payout.status, mock: v.state.payout.mock }
          : null,
      };
    }),
  });
}
