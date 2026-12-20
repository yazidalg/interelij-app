import { Asset, Keypair, Networks, Operation, TransactionBuilder, Account } from "@stellar/stellar-sdk";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { GuardVerdict, PriceGuardRecord } from "@/lib/price-guard";
import type { Program, StageState } from "@/lib/program";
import type { GaianClient } from "@/lib/server/gaian";

const releaseMilestone = vi.fn();
const submitSignedXdr = vi.fn();
const readPriceGuard = vi.fn();

/** A guard result like the contract's, at 14 decimals: Reflector 1.0003 (60 s old), RedStone 1.0001 (2 h old). */
const guard = (verdict: GuardVerdict = "ok", reflector = "100030000000000", fresh = true): PriceGuardRecord => ({
  contractId: "CGUARD", asset: "USDC", verdict, median: verdict === "too_few_fresh" ? reflector : "100020000000000",
  decimals: 14, freshCount: fresh ? 2 : 1, maxSpreadBps: 100, maxDepegBps: 200, checkedAt: "2026-12-20T17:30:00.000Z",
  sources: [
    { name: "Reflector", contractId: "CREFLECTOR", available: true, price: reflector, timestamp: "2026-12-20T17:29:00.000Z", ageSeconds: 60, maxAgeSeconds: 900, fresh: true },
    { name: "RedStone", contractId: "CREDSTONE", available: true, price: "100010000000000", timestamp: "2026-12-20T15:30:00.000Z", ageSeconds: fresh ? 7200 : 50_000, maxAgeSeconds: 46_800, fresh },
  ],
});
const payoutKp = Keypair.random();
const stewards = [Keypair.random().publicKey(), Keypair.random().publicKey(), Keypair.random().publicKey()];
const program = {
  id: "prog1",
  escrowContractId: "CESCROW1",
  stewards,
  country: "ID",
  currency: "IDR",
  stages: [{ title: "Materials", amountFiat: 81_500, amountUsdc: 5 }],
} as unknown as Program;
let state: StageState | null;

/** A payment from the payout account, like a Gaian order's encodedTransaction. */
const orderTx = (source = payoutKp.publicKey()) =>
  new TransactionBuilder(new Account(source, "1"), { fee: "100", networkPassphrase: Networks.TESTNET })
    .setTimeout(300)
    .addOperation(Operation.payment({ destination: Keypair.random().publicKey(), asset: Asset.native(), amount: "1" }))
    .build()
    .toXdr();

const gaian = {
  mock: true,
  quote: vi.fn(),
  placeOrder: vi.fn(),
  verify: vi.fn(),
  status: vi.fn(),
} satisfies GaianClient;

vi.mock("@/lib/server/trustless-work", () => ({ releaseMilestone }));
vi.mock("@/lib/server/stellar", () => ({ submitSignedXdr }));
vi.mock("@/lib/server/gaian", () => ({ getGaianClient: () => gaian }));
vi.mock("@/lib/server/price-guard", async (original) => ({ ...(await original<object>()), readPriceGuard }));
vi.mock("@/lib/server/files", () => ({}));
vi.mock("@/lib/server/registry", () => ({}));
vi.mock("@/lib/server/store", () => ({
  getStore: () => ({
    getProgram: async (id: string) => (id === program.id ? program : null),
    getStage: async () => state,
    saveStage: async (s: StageState) => {
      state = s;
    },
  }),
}));

const { POST: release } = await import("./route");
const { sessionCookie } = await import("../../../../../../../../test/session");
const { POST: poll } = await import("../payout/route");

const params = { params: Promise.resolve({ id: "prog1", stage: "0" }) };
const post = (as: string | null = stewards[0]) =>
  release(new Request("http://test", { method: "POST", headers: as ? { cookie: sessionCookie(as) } : {} }), params);

beforeEach(() => {
  vi.clearAllMocks();
  process.env.RELEASE_SIGNER_SECRET = Keypair.random().secret();
  process.env.PAYOUT_ACCOUNT_SECRET = payoutKp.secret();
  state = { programId: "prog1", stage: 0, status: "approved", payout: null } as StageState;
  releaseMilestone.mockResolvedValue("r".repeat(64));
  submitSignedXdr.mockResolvedValue("d".repeat(64));
  gaian.quote.mockImplementation(async ({ fiatAmount }: { fiatAmount: number }) => ({
    quoteId: `q_${fiatAmount}`, fiatAmount, fiatCurrency: "IDR", settlementUsdc: fiatAmount / 16218.5, exchangeRate: 16218.5, expiresAt: "x",
  }));
  gaian.placeOrder.mockImplementation(async (quoteId: string) => ({ orderId: `ord_${quoteId}`, encodedTransaction: orderTx(), depositAddress: "GD", settlementUsdc: 4.98 }));
  gaian.status.mockResolvedValue({ status: "completed", terminal: true, ok: true });
  readPriceGuard.mockResolvedValue(guard());
});

describe("release + payout", () => {
  it("releases the milestone, then quotes, orders, pays from the payout account and verifies", async () => {
    const res = await post();
    expect(res.status).toBe(200);
    const { stage } = (await res.json()) as { stage: StageState };
    expect(releaseMilestone).toHaveBeenCalledWith("CESCROW1", 0, expect.any(Keypair));
    expect(stage).toMatchObject({ status: "released", releaseTxHash: "r".repeat(64) });

    // 81,500 IDR costs 5.025 USDC at this rate, more than the 4.985 released after TW's 0.3%: re-quoted down.
    expect(gaian.quote).toHaveBeenCalledTimes(2);
    const second = gaian.quote.mock.calls[1][0];
    expect(second.fiatAmount).toBeLessThan(81_500);
    expect(second.fiatAmount / 16218.5).toBeLessThanOrEqual(4.985);
    expect(second.country).toBe("ID");
    expect(second.fromAddress).toBe(payoutKp.publicKey());

    const signed = TransactionBuilder.fromXdr(submitSignedXdr.mock.calls[0][0], Networks.TESTNET);
    expect(signed.signatures).toHaveLength(1);
    expect(gaian.verify).toHaveBeenCalledWith(`ord_q_${second.fiatAmount}`, "d".repeat(64));
    expect(stage.payout).toMatchObject({ mock: true, status: "processing", depositTxHash: "d".repeat(64), fiatCurrency: "IDR" });
    // The guard result is stored with the payout; Reflector's reading still fills the original oracle fields.
    expect(stage.payout?.priceGuard).toEqual(guard());
    expect(stage.payout?.oracle).toEqual({ usdcUsd: 1.0003, timestamp: "2026-12-20T17:29:00.000Z", contractId: "CREFLECTOR", stale: false });
    expect(readPriceGuard.mock.invocationCallOrder[0]).toBeLessThan(gaian.placeOrder.mock.invocationCallOrder[0]);
  });

  it("pauses the payout when the price guard cannot be read", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    readPriceGuard.mockRejectedValue(new Error("rpc down"));
    const res = await post();
    expect(res.status).toBe(423);
    expect((await res.json()).error).toMatch(/price guard could not be read/);
    expect(gaian.quote).not.toHaveBeenCalled();
    expect(state).toMatchObject({ status: "released", payout: null });
  });

  it("pauses while the guard says off peg, and pays on retry once it passes", async () => {
    readPriceGuard.mockResolvedValue({ ...guard("off_peg", "97000000000000"), median: "97005000000000" });
    const res = await post();
    expect(res.status).toBe(423);
    expect((await res.json()).error).toMatch(/median USDC price 0\.9700 is more than 2% off 1 USD/);
    expect(gaian.quote).not.toHaveBeenCalled();
    expect(submitSignedXdr).not.toHaveBeenCalled();
    expect(state).toMatchObject({ status: "released", payout: null });

    readPriceGuard.mockResolvedValue(guard());
    const { stage } = await (await post()).json();
    expect(releaseMilestone).toHaveBeenCalledTimes(1);
    expect(stage.payout).toMatchObject({ status: "processing", priceGuard: { verdict: "ok" } });
  });

  it("pauses with only one fresh oracle, naming the stale one", async () => {
    readPriceGuard.mockResolvedValue(guard("too_few_fresh", "100030000000000", false));
    const res = await post();
    expect(res.status).toBe(423);
    expect((await res.json()).error).toMatch(/only 1 fresh oracle reading, 2 needed .*RedStone 1\.0001 \(13\.8 h old, stale, limit 13 h\)/);
  });

  it("pauses when the oracles disagree", async () => {
    readPriceGuard.mockResolvedValue(guard("disagree", "102000000000000"));
    const res = await post();
    expect(res.status).toBe(423);
    expect((await res.json()).error).toMatch(/oracles are more than 1% apart/);
  });

  it("does not release twice; a retry only finishes a missing payout", async () => {
    state = { ...state!, status: "released", releaseTxHash: "r".repeat(64) };
    await post();
    expect(releaseMilestone).not.toHaveBeenCalled();
    expect(gaian.placeOrder).toHaveBeenCalledTimes(1);
  });

  it("refuses an order that is not paid from the payout account", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    gaian.placeOrder.mockResolvedValue({ orderId: "ord_x", encodedTransaction: orderTx(Keypair.random().publicKey()), depositAddress: "GD", settlementUsdc: 1 });
    expect((await post()).status).toBe(502);
    expect(submitSignedXdr).not.toHaveBeenCalled();
    expect(state?.status).toBe("released");
    expect(state?.payout).toBeNull();
  });

  it("only releases approved stages, for stewards", async () => {
    state = { ...state!, status: "requested" };
    expect((await post()).status).toBe(409);
    state = { ...state!, status: "approved" };
    expect((await post(Keypair.random().publicKey())).status).toBe(403);
    expect((await post(null)).status).toBe(401);
    expect(releaseMilestone).not.toHaveBeenCalled();
  });

  it("polls the order until it is terminal, then stops polling", async () => {
    await post();
    const first = await (await poll(new Request("http://test", { method: "POST" }), params)).json();
    expect(first.stage.payout.status).toBe("completed");
    await poll(new Request("http://test", { method: "POST" }), params);
    expect(gaian.status).toHaveBeenCalledTimes(1);
  });
});
