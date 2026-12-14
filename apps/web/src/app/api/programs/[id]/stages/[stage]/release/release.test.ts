import { Asset, Keypair, Networks, Operation, TransactionBuilder, Account } from "@stellar/stellar-sdk";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Program, StageState } from "@/lib/program";
import type { GaianClient } from "@/lib/server/gaian";

const releaseMilestone = vi.fn();
const submitSignedXdr = vi.fn();
const readUsdcUsd = vi.fn();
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
vi.mock("@/lib/server/reflector", () => ({ readUsdcUsd }));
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
  readUsdcUsd.mockResolvedValue({ usdcUsd: 1.0003, timestamp: "2026-12-11T08:05:00.000Z", contractId: "CREFLECTOR", stale: false });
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
    expect(stage.payout?.oracle).toEqual({ usdcUsd: 1.0003, timestamp: "2026-12-11T08:05:00.000Z", contractId: "CREFLECTOR", stale: false });
    expect(readUsdcUsd.mock.invocationCallOrder[0]).toBeLessThan(gaian.placeOrder.mock.invocationCallOrder[0]);
  });

  it("records a null oracle reading instead of blocking the payout when Reflector is unreachable", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    readUsdcUsd.mockRejectedValue(new Error("rpc down"));
    const { stage } = await (await post()).json();
    expect(stage.payout.oracle).toBeNull();
    expect(stage.payout.depositTxHash).toBe("d".repeat(64));
  });

  it("pauses the payout while a fresh reading shows USDC off its peg, and pays on retry once it recovers", async () => {
    readUsdcUsd.mockResolvedValue({ usdcUsd: 0.97, timestamp: "2026-12-11T08:05:00.000Z", contractId: "CREFLECTOR", stale: false });
    const res = await post();
    expect(res.status).toBe(423);
    expect((await res.json()).error).toMatch(/Payout paused: Reflector shows USDC at 0\.9700/);
    expect(gaian.quote).not.toHaveBeenCalled();
    expect(submitSignedXdr).not.toHaveBeenCalled();
    expect(state).toMatchObject({ status: "released", payout: null });

    readUsdcUsd.mockResolvedValue({ usdcUsd: 0.995, timestamp: "2026-12-11T08:10:00.000Z", contractId: "CREFLECTOR", stale: false });
    const { stage } = await (await post()).json();
    expect(releaseMilestone).toHaveBeenCalledTimes(1);
    expect(stage.payout).toMatchObject({ status: "processing", oracle: { usdcUsd: 0.995 } });
  });

  it("does not let a stale off-peg reading block the payout; it is recorded as stale", async () => {
    readUsdcUsd.mockResolvedValue({ usdcUsd: 0.9, timestamp: "2026-12-11T06:00:00.000Z", contractId: "CREFLECTOR", stale: true });
    const { stage } = await (await post()).json();
    expect(stage.payout.oracle).toMatchObject({ usdcUsd: 0.9, stale: true });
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
