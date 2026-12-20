import type { xdr as XdrT } from "@stellar/stellar-sdk";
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
const REGISTRY = "CACCFBEAW4NAC6U6G4OZUPTR7VREE3JIEXVOGLDQEOT4OMXB2I4QG3VX";
const V1 = { id: "prog1", escrowContractId: ESCROW };
const V2 = { id: "prog2", escrowContractId: ESCROW, version: 2 as const, registryContractId: REGISTRY };
const COMMITMENT = BigInt("12345678901234567890");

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
    const xdr = await buildDonationTx(donor.publicKey(), V1, 2.5);
    const tx = TransactionBuilder.fromXdr(xdr, Networks.TESTNET);
    expect(tx).not.toBeInstanceOf(sdk.FeeBumpTransaction);
    expect(parseDonationTx(xdr, V1)).toMatchObject({ from: donor.publicKey(), amountUsdc: 2.5 });
    expect(prepareTransaction).toHaveBeenCalledTimes(1);
  });

  it("says when the account does not exist", async () => {
    loadAccount.mockRejectedValue(Object.assign(new Error("Not Found"), { response: { status: 404 } }));
    await expect(buildDonationTx(donor.publicKey(), V1, 1)).rejects.toThrow(/does not exist on testnet/);
  });

  it("says when the account has no USDC trustline", async () => {
    loadAccount.mockResolvedValue(accountWith([{ asset_type: "native", balance: "100" }]));
    await expect(buildDonationTx(donor.publicKey(), V1, 1)).rejects.toThrow(/no USDC trustline/);
  });

  it("refuses an amount above the USDC balance before simulating", async () => {
    loadAccount.mockResolvedValue(accountWith([usdcLine("0.5000000")]));
    const err = await buildDonationTx(donor.publicKey(), V1, 1).catch((e) => e);
    expect(err).toBeInstanceOf(DonorAccountError);
    expect(err.message).toMatch(/Not enough USDC/);
    expect(prepareTransaction).not.toHaveBeenCalled();
  });

  it("maps a SAC balance error from simulation to the friendly text", async () => {
    loadAccount.mockResolvedValue(accountWith([usdcLine("5")]));
    prepareTransaction.mockRejectedValue(new Error("HostError: Error(Contract, #10)"));
    await expect(buildDonationTx(donor.publicKey(), V1, 1)).rejects.toThrow(/Not enough USDC/);
  });
});

describe("parseDonationTx", () => {
  it("accepts a signed USDC transfer into the escrow", () => {
    expect(parseDonationTx(transferTx(), V1)).toMatchObject({ from: donor.publicKey(), amountUsdc: 1 });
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
    expect(() => parseDonationTx(xdr(), V1)).toThrow(NotADonationError);
  });

  it("rejects a classic payment", () => {
    const tx = new TransactionBuilder(new Account(donor.publicKey(), "1"), { fee: BASE_FEE, networkPassphrase: Networks.TESTNET })
      .setTimeout(60)
      .addOperation(Operation.payment({ destination: Keypair.random().publicKey(), asset: sdk.Asset.native(), amount: "1" }))
      .build();
    expect(() => parseDonationTx(tx.toXDR(), V1)).toThrow(NotADonationError);
  });
});

// --- Version 2 programs: registry donate(program, from, amount, commitment) ---

const { xdr } = sdk;
type CallArgs = XdrT.InvokeContractArgs;
type DonateOpts = {
  contract?: string;
  method?: string;
  program?: string;
  from?: string;
  units?: bigint;
  commitment?: bigint;
  /** Replaces the auth entry's root call (default: the same donate call) or its nested call. */
  authRoot?: CallArgs;
  authSub?: CallArgs;
  extraOp?: boolean;
};
const contractArgs = (contract: string, fn: string, args: XdrT.ScVal[]) =>
  new xdr.InvokeContractArgs({ contractAddress: new Address(contract).toScAddress(), functionName: fn, args });
const invocation = (args: CallArgs, subs: XdrT.SorobanAuthorizedInvocation[] = []) =>
  new xdr.SorobanAuthorizedInvocation({
    function: xdr.SorobanAuthorizedFunction.sorobanAuthorizedFunctionTypeContractFn(args),
    subInvocations: subs,
  });

function donateTx(o: DonateOpts = {}) {
  const from = o.from ?? donor.publicKey();
  const units = o.units ?? BigInt(20_000_000);
  const call = contractArgs(o.contract ?? REGISTRY, o.method ?? "donate", [
    nativeToScVal(o.program ?? "prog2", { type: "symbol" }),
    new Address(from).toScVal(),
    nativeToScVal(units, { type: "i128" }),
    nativeToScVal(o.commitment ?? COMMITMENT, { type: "u256" }),
  ]);
  const transfer = contractArgs(USDC, "transfer", [
    new Address(from).toScVal(),
    new Address(ESCROW).toScVal(),
    nativeToScVal(units, { type: "i128" }),
  ]);
  const auth = new xdr.SorobanAuthorizationEntry({
    credentials: xdr.SorobanCredentials.sorobanCredentialsSourceAccount(),
    rootInvocation: invocation(o.authRoot ?? call, [invocation(o.authSub ?? transfer)]),
  });
  const b = new TransactionBuilder(new Account(donor.publicKey(), "41"), { fee: BASE_FEE, networkPassphrase: Networks.TESTNET })
    .setTimeout(60)
    .addOperation(Operation.invokeHostFunction({ func: xdr.HostFunction.hostFunctionTypeInvokeContract(call), auth: [auth] }));
  if (o.extraOp) b.addOperation(Operation.bumpSequence({ bumpTo: "100" }));
  const tx = b.build();
  tx.sign(donor);
  return tx.toXDR();
}

describe("buildDonationTx, version 2 program", () => {
  it("builds registry donate(program, donor, amount, commitment) on the program's registry", async () => {
    loadAccount.mockResolvedValue(accountWith([usdcLine("5")]));
    const out = await buildDonationTx(donor.publicKey(), V2, 2, COMMITMENT);
    // parseDonationTx checks the contract is the program's registry and the function is donate.
    expect(parseDonationTx(out, V2)).toMatchObject({ from: donor.publicKey(), amountUsdc: 2, commitment: COMMITMENT });
  });

  it("needs the commitment", async () => {
    loadAccount.mockResolvedValue(accountWith([usdcLine("5")]));
    await expect(buildDonationTx(donor.publicKey(), V2, 2)).rejects.toThrow(/commitment/);
  });

  it("refuses less than 1 USDC before reading the account", async () => {
    await expect(buildDonationTx(donor.publicKey(), V2, 0.5, COMMITMENT)).rejects.toThrow(/smallest donation/);
    expect(loadAccount).not.toHaveBeenCalled();
  });

  it("maps the registry's approver check to a plain message", async () => {
    loadAccount.mockResolvedValue(accountWith([usdcLine("5")]));
    prepareTransaction.mockRejectedValue(new Error("HostError: Error(Contract, #12)"));
    await expect(buildDonationTx(donor.publicKey(), V2, 2, COMMITMENT)).rejects.toThrow(/cannot take donations/);
  });
});

describe("parseDonationTx, version 2 program", () => {
  it("accepts donate on the program's registry with auth for donate and the nested USDC transfer", () => {
    expect(parseDonationTx(donateTx(), V2)).toMatchObject({ from: donor.publicKey(), amountUsdc: 2, commitment: COMMITMENT });
  });

  it.each([
    ["a bare USDC transfer", () => transferTx()],
    ["donate on another registry", () => donateTx({ contract: "CASKSNK6YOI7KZK63J7BI4YSDG7JQQN77UDYHPNBKXTJ4UGX7K6VCEUQ" })],
    ["another registry function", () => donateTx({ method: "register_commitment" })],
    ["another program", () => donateTx({ program: "prog1" })],
    ["someone else's funds", () => donateTx({ from: Keypair.random().publicKey() })],
    ["less than 1 USDC", () => donateTx({ units: BigInt(9_999_999) })],
    ["a commitment outside the field", () => donateTx({ commitment: BigInt(2) ** BigInt(255) })],
    ["extra operations", () => donateTx({ extraOp: true })],
    ["auth for another call", () => donateTx({ authRoot: contractArgs(USDC, "approve", [new Address(donor.publicKey()).toScVal()]) })],
    [
      "auth for a nested call other than the USDC transfer",
      () => donateTx({ authSub: contractArgs(ESCROW, "transfer", [new Address(donor.publicKey()).toScVal()]) }),
    ],
  ])("rejects %s", (_name, xdrFn) => {
    expect(() => parseDonationTx(xdrFn(), V2)).toThrow(NotADonationError);
  });

  it("keeps version 1 programs on the bare transfer", () => {
    expect(() => parseDonationTx(donateTx({ program: "prog1" }), V1)).toThrow(NotADonationError);
  });
});
