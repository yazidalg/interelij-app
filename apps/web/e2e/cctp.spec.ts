import { expect, test } from "@playwright/test";

// Give from another chain (Circle CCTP V2), against real Iris and real Stellar testnet. Skipped unless E2E_CCTP=1,
// because it needs a burn made beforehand (spikes/10-cctp/run.mjs, or the UI with a browser EVM wallet) and a
// server that can reach iris-api-sandbox.circle.com.
//   E2E_CCTP=1 E2E_CCTP_BURN_TX=0x... E2E_CCTP_RECIPIENT=G...|C... [E2E_CCTP_SOURCE_DOMAIN=6] pnpm --filter web e2e cctp
const ON = process.env.E2E_CCTP === "1";

test.describe("cross-chain gift (CCTP)", () => {
  test.skip(!ON, "set E2E_CCTP=1 (see the comment at the top of this file)");

  test("the relay mints the burn on Stellar, and a repeat call is idempotent", async ({ request }) => {
    const body = {
      sourceDomain: Number(process.env.E2E_CCTP_SOURCE_DOMAIN ?? 6),
      burnTxHash: process.env.E2E_CCTP_BURN_TX,
      recipient: process.env.E2E_CCTP_RECIPIENT,
    };
    expect(body.burnTxHash, "E2E_CCTP_BURN_TX").toMatch(/^0x[0-9a-fA-F]{64}$/);
    let transfer: { status: string; mintTxHash: string | null; mintedUnits: string | null } | null = null;
    // Standard burns wait for source-chain finality; allow up to 25 minutes.
    for (let i = 0; i < 300 && transfer?.status !== "minted"; i++) {
      const res = await request.post("/api/cctp/relay", { data: body });
      if (res.status() === 422) throw new Error(`relay refused: ${(await res.json()).error}`);
      if (res.ok()) transfer = (await res.json()).transfer;
      if (transfer?.status !== "minted") await new Promise((r) => setTimeout(r, 5_000));
    }
    expect(transfer?.status).toBe("minted");
    expect(BigInt(transfer?.mintedUnits ?? "0")).toBeGreaterThan(BigInt(0));
    console.log(`mint_and_forward tx: ${transfer?.mintTxHash ?? "(minted by an earlier relay)"}`);

    const again = await request.post("/api/cctp/relay", { data: body });
    expect((await again.json()).transfer.status).toBe("minted");
  });

  test("the donate sheet offers giving from another chain", async ({ page }) => {
    test.skip(!process.env.E2E_CCTP_PROGRAM_ID, "set E2E_CCTP_PROGRAM_ID to a program id");
    await page.goto(`/programs/${process.env.E2E_CCTP_PROGRAM_ID}#donate`);
    await expect(page.getByText(/Give from another chain/).first()).toBeVisible({ timeout: 30_000 });
  });
});
