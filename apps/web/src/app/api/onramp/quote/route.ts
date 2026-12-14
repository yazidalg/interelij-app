import { z } from "zod";
import { COUNTRY_CODES, CURRENCIES } from "@/lib/asean";
import { getQuote, onRampErrorResponse } from "@/lib/server/onramp";

// Local-currency top-up, step 1: a quote (labelled mock unless ONRAMP_MODE=live). See src/lib/server/onramp.ts.

const bodySchema = z.object({
  country: z.enum(COUNTRY_CODES),
  currency: z.enum(CURRENCIES).optional(),
  fiatAmount: z.number().positive("fiatAmount must be above zero"),
  destination: z.string().trim().min(1, "destination is required"),
});

export async function POST(request: Request) {
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: parsed.error.issues[0].message }, { status: 400 });
  try {
    return Response.json({ quote: await getQuote(parsed.data) });
  } catch (e) {
    return onRampErrorResponse(e);
  }
}
