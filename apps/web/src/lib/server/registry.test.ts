import { beforeEach, describe, expect, it, vi } from "vitest";
import fixture from "./__fixtures__/donate-tx.json";

// Real testnet tx: a G-account donor's registry v3 donate() of 2 USDC to the throwaway version 2 program `fo2mxw4uddv`
// (docs/evidence/item-2.md). Its events: the USDC SAC transfer into the escrow, then the registry's `donated`.
const { USDC, REGISTRY } = vi.hoisted(() => {
  const v = {
    USDC: "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA",
    REGISTRY: "CACCFBEAW4NAC6U6G4OZUPTR7VREE3JIEXVOGLDQEOT4OMXB2I4QG3VX",
  };
  process.env.NEXT_PUBLIC_USDC_CONTRACT_ID = v.USDC;
  return v;
});
const ESCROW = "CA7U5JWQ7SOVZQ3HYN5JMHSXEGSOD6BM73R6J4GK5DI6EV2QLNFJ7GSL";
const PROGRAM = { id: "fo2mxw4uddv", escrowContractId: ESCROW, registryContractId: REGISTRY };
const COMMITMENT = BigInt("20550578189226750834534239837721870747062395241449740559546101143263279067560");

const getTransaction = vi.fn();
vi.mock("@stellar/stellar-sdk", async (importOriginal) => {
  const sdk = await importOriginal<typeof import("@stellar/stellar-sdk")>();
  return { ...sdk, rpc: { ...sdk.rpc, Server: class { getTransaction = getTransaction } } };
});

const { xdr } = await import("@stellar/stellar-sdk");
const { extractDonatedEvents, verifyAtomicDonation } = await import("./registry");
const { DonationVerifyError } = await import("./stellar");

const events = fixture.contractEventsXdr.map((op) => op.map((e) => xdr.ContractEvent.fromXdr(e, "base64")));
const success = (evs = events) => ({ status: "SUCCESS", events: { contractEventsXdr: evs } });

beforeEach(() => {
  vi.clearAllMocks();
  getTransaction.mockResolvedValue(success());
});

describe("extractDonatedEvents", () => {
  it("reads the registry's donated event from a real testnet donate tx", () => {
    expect(extractDonatedEvents(events, REGISTRY)).toEqual([
      expect.objectContaining({ programId: PROGRAM.id, commitment: COMMITMENT, leafIndex: 0, amountUnits: BigInt(20_000_000) }),
    ]);
  });

  it("ignores events from other contracts", () => {
    expect(extractDonatedEvents(events, USDC)).toEqual([]);
    expect(extractDonatedEvents(events, "CASKSNK6YOI7KZK63J7BI4YSDG7JQQN77UDYHPNBKXTJ4UGX7K6VCEUQ")).toEqual([]);
  });
});

describe("verifyAtomicDonation", () => {
  it("returns the amount and leaf index when the transfer and the commitment are in the tx", async () => {
    expect(await verifyAtomicDonation(fixture.hash, PROGRAM, COMMITMENT)).toEqual({ amountUsdc: 2, leafIndex: 0 });
  });

  it("refuses another commitment than the one the donor posts", async () => {
    await expect(verifyAtomicDonation(fixture.hash, PROGRAM, BigInt(7))).rejects.toThrow(/different commitment/);
  });

  it("refuses a donation to another program or through another registry", async () => {
    await expect(verifyAtomicDonation(fixture.hash, { ...PROGRAM, id: "other" }, COMMITMENT)).rejects.toThrow(DonationVerifyError);
    await expect(
      verifyAtomicDonation(fixture.hash, { ...PROGRAM, registryContractId: "CASKSNK6YOI7KZK63J7BI4YSDG7JQQN77UDYHPNBKXTJ4UGX7K6VCEUQ" }, COMMITMENT),
    ).rejects.toThrow(DonationVerifyError);
  });

  it("refuses when the USDC did not reach this program's escrow", async () => {
    await expect(verifyAtomicDonation(fixture.hash, { ...PROGRAM, escrowContractId: USDC }, COMMITMENT)).rejects.toThrow(/escrow/);
  });

  it("refuses a tx without the donated event (a bare transfer)", async () => {
    getTransaction.mockResolvedValue(success([[events[0][0]]]));
    await expect(verifyAtomicDonation(fixture.hash, PROGRAM, COMMITMENT)).rejects.toThrow(/not a donation/);
  });

  it("refuses failed and unknown transactions", async () => {
    getTransaction.mockResolvedValue({ status: "FAILED" });
    await expect(verifyAtomicDonation(fixture.hash, PROGRAM, COMMITMENT)).rejects.toThrow(/failed/);
    getTransaction.mockResolvedValue({ status: "NOT_FOUND" });
    await expect(verifyAtomicDonation(fixture.hash, PROGRAM, COMMITMENT)).rejects.toThrow(/not found/);
  });
});
