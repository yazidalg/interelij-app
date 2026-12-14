import { beforeEach, describe, expect, it, vi } from "vitest";

const { USDC, ISSUER, ESCROW } = vi.hoisted(() => {
  const v = {
    USDC: "CADQOBYHA4DQOBYHA4DQOBYHA4DQOBYHA4DQOBYHA4DQOBYHA4DQP5KR",
    ISSUER: "GCPYL6QXI6HTRNDV2UBV2HYQZYNWM6KU57KOVKXRNDGXYOF5LO657HCC",
    ESCROW: "CAEQSCIJBEEQSCIJBEEQSCIJBEEQSCIJBEEQSCIJBEEQSCIJBEEQTD2L",
  };
  process.env.NEXT_PUBLIC_USDC_CONTRACT_ID = v.USDC;
  process.env.NEXT_PUBLIC_USDC_ISSUER = v.ISSUER;
  return v;
});

const loadAccount = vi.fn();
const prepareTransaction = vi.fn();
vi.mock("@stellar/stellar-sdk", async (importOriginal) => {
  const sdk = await importOriginal<typeof import("@stellar/stellar-sdk")>();
  return {
    ...sdk,
    Horizon: { ...sdk.Horizon, Server: class { loadAccount = loadAccount } },
    rpc: { ...sdk.rpc, Server: class { prepareTransaction = prepareTransaction } },
  };
});

const sdk = await import("@stellar/stellar-sdk");
const { Account, Address, BASE_FEE, Contract, Keypair, Networks, Operation, TransactionBuilder, nativeToScVal } = sdk;
const { DonorAccountError, NotADonationError, buildDonationTx, parseDonationTx } = await import("./donation-tx");

const donor = Keypair.random();

function accountWith(balances: object[]) {
  const acc = new Account(donor.publicKey(), "41");
  return Object.assign(acc, { balances });
}
const usdcLine = (balance: string) => ({ asset_type: "credit_alphanum4", asset_code: "USDC", asset_issuer: ISSUER, balance });

function transferTx(opts: { contract?: string; method?: string; from?: string; to?: string; units?: bigint; extraOp?: boolean } = {}) {
  const b = new TransactionBuilder(new Account(donor.publicKey(), "41"), { fee: BASE_FEE, networkPassphrase: Networks.TESTNET })
    .setTimeout(60)
    .addOperation(
      new Contract(opts.contract ?? USDC).call(
        opts.method ?? "transfer",
        new Address(opts.from ?? donor.publicKey()).toScVal(),
        new Address(opts.to ?? ESCROW).toScVal(),
        nativeToScVal(opts.units ?? BigInt(10_000_000), { type: "i128" }),
      ),
    );
  if (opts.extraOp) b.addOperation(Operation.bumpSequence({ bumpTo: "100" }));
  const tx = b.build();
  tx.sign(donor);
  return tx.toXDR();
}

beforeEach(() => {
  vi.clearAllMocks();
  prepareTransaction.mockImplementation(async (tx) => tx);
});

describe("buildDonationTx", () => {
  it("builds a USDC SAC transfer from the donor into the escrow, donor as source", async () => {
    loadAccount.mockResolvedValue(accountWith([usdcLine("5.0000000")]));
    const xdr = await buildDonationTx(donor.publicKey(), ESCROW, 2.5);
    const tx = TransactionBuilder.fromXdr(xdr, Networks.TESTNET);
    expect(tx).not.toBeInstanceOf(sdk.FeeBumpTransaction);
    expect(parseDonationTx(xdr, ESCROW)).toMatchObject({ from: donor.publicKey(), amountUsdc: 2.5 });
    expect(prepareTransaction).toHaveBeenCalledTimes(1);
  });

  it("says when the account does not exist", async () => {
    loadAccount.mockRejectedValue(Object.assign(new Error("Not Found"), { response: { status: 404 } }));
    await expect(buildDonationTx(donor.publicKey(), ESCROW, 1)).rejects.toThrow(/does not exist on testnet/);
  });

  it("says when the account has no USDC trustline", async () => {
    loadAccount.mockResolvedValue(accountWith([{ asset_type: "native", balance: "100" }]));
    await expect(buildDonationTx(donor.publicKey(), ESCROW, 1)).rejects.toThrow(/no USDC trustline/);
  });

  it("refuses an amount above the USDC balance before simulating", async () => {
    loadAccount.mockResolvedValue(accountWith([usdcLine("0.5000000")]));
    const err = await buildDonationTx(donor.publicKey(), ESCROW, 1).catch((e) => e);
    expect(err).toBeInstanceOf(DonorAccountError);
    expect(err.message).toMatch(/Not enough USDC/);
    expect(prepareTransaction).not.toHaveBeenCalled();
  });

  it("maps a SAC balance error from simulation to the friendly text", async () => {
    loadAccount.mockResolvedValue(accountWith([usdcLine("5")]));
    prepareTransaction.mockRejectedValue(new Error("HostError: Error(Contract, #10)"));
    await expect(buildDonationTx(donor.publicKey(), ESCROW, 1)).rejects.toThrow(/Not enough USDC/);
  });
});

describe("parseDonationTx", () => {
  it("accepts a signed USDC transfer into the escrow", () => {
    expect(parseDonationTx(transferTx(), ESCROW)).toMatchObject({ from: donor.publicKey(), amountUsdc: 1 });
  });

  it.each([
    ["garbage", () => "not-xdr"],
    ["another contract", () => transferTx({ contract: ESCROW })],
    ["another method", () => transferTx({ method: "approve" })],
    ["another escrow", () => transferTx({ to: USDC })],
    ["someone else's funds", () => transferTx({ from: Keypair.random().publicKey() })],
    ["a zero amount", () => transferTx({ units: BigInt(0) })],
    ["extra operations", () => transferTx({ extraOp: true })],
  ])("rejects %s", (_name, xdr) => {
    expect(() => parseDonationTx(xdr(), ESCROW)).toThrow(NotADonationError);
  });

  it("rejects a classic payment", () => {
    const tx = new TransactionBuilder(new Account(donor.publicKey(), "1"), { fee: BASE_FEE, networkPassphrase: Networks.TESTNET })
      .setTimeout(60)
      .addOperation(Operation.payment({ destination: Keypair.random().publicKey(), asset: sdk.Asset.native(), amount: "1" }))
      .build();
    expect(() => parseDonationTx(tx.toXDR(), ESCROW)).toThrow(NotADonationError);
  });
});
