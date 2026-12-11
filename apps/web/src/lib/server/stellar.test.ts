import { describe, expect, it } from "vitest";
import { xdr } from "@stellar/stellar-sdk";
import fixture from "./__fixtures__/faucet-transfer-tx.json";
import { extractTransfers, fromUnits, toUnits } from "./stellar";

// Real testnet tx: the demo faucet sending 10 USDC to a program escrow.
const USDC = "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA";
const ESCROW = "CBQSS4YPUN4ILCETRPYTMNT2DVQDZFRKPGJNO24L5VI2M765QL5QVF2U";
const FAUCET = "GBDA3FA5WOEK3OP7BUSQLDOYNZJQOEH7J4JO32MJOPAFIQQMSZ6NBQSP";
const events = fixture.contractEventsXdr.map((op) => op.map((e) => xdr.ContractEvent.fromXdr(e, "base64")));

describe("extractTransfers", () => {
  it("reads the USDC SAC transfer from real testnet events", () => {
    expect(extractTransfers(events, USDC)).toEqual([{ from: FAUCET, to: ESCROW, amount: toUnits(10) }]);
  });

  it("ignores events from other token contracts", () => {
    expect(extractTransfers(events, ESCROW)).toEqual([]);
  });
});

describe("USDC units", () => {
  it("round-trips 7-decimal amounts", () => {
    expect(toUnits(12.3456789)).toBe(BigInt(123456789));
    expect(fromUnits(BigInt(123456789))).toBe(12.3456789);
  });
});
