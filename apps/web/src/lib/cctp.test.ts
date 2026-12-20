import { describe, expect, it } from "vitest";
import {
  CCTP_STELLAR, FORWARDER_BYTES32, SOURCE_CHAINS, STELLAR_DOMAIN, TOKEN_MESSENGER_MINTER_BYTES32, burnArgs, contractBytes32,
  decodeCctpMessage, decodeHookData, encodeHookData, fastMaxFee, messageProblem, mintedUnits, parseUsdc6,
} from "./cctp";
import { REAL_MESSAGE, REAL_RECIPIENT } from "./cctp.fixture";

describe("CCTP encoding", () => {
  it("gives the forwarder's and the TokenMessengerMinter's 32-byte ids (spike 10, read back on chain)", () => {
    expect(FORWARDER_BYTES32).toBe("0x3de86ac50b47eaf2840fe23e48179551660fd1072fba6f445d4a6bd7af4ab93e");
    expect(TOKEN_MESSENGER_MINTER_BYTES32).toBe("0xda6f9ee0786c812344d82817ef19b648b4af120f8bd10bf658e6b99eacff24b8");
    expect(contractBytes32(CCTP_STELLAR.forwarder)).toBe(FORWARDER_BYTES32);
  });

  it("encodes hookData as 24 zero bytes, u32 BE version 0, u32 BE length, strkey (matches spike 10 byte for byte)", () => {
    const g = "GDQAN2WXJ67EZVLQTL7PYEWB756DWBXHZ34E7XOL4T4M3ZOU2KCR5SLS";
    expect(encodeHookData(g)).toBe(
      "0x0000000000000000000000000000000000000000000000000000000000000038474451414e3257584a3637455a564c51544c37505945574237353644574258485a33344537584f4c3454344d335a4f55324b435235534c53",
    );
    expect(decodeHookData(encodeHookData(g))).toEqual({ version: 0, recipient: g });
    const c = "CA66Q2WFBND6V4UEB7RD4SAXSVIWMD6RA4X3U32ELVFGXV5PJK4T4VSZ";
    expect(decodeHookData(encodeHookData(c))?.recipient).toBe(c);
    expect(() => encodeHookData("not-an-address")).toThrow();
    expect(decodeHookData("0x00")).toBeNull();
  });

  it("decodes a real Stellar-bound message relayed on testnet (Ethereum Sepolia -> Stellar)", () => {
    const m = decodeCctpMessage(REAL_MESSAGE);
    expect(m).toMatchObject({
      version: 1, sourceDomain: 0, destinationDomain: STELLAR_DOMAIN, recipient: TOKEN_MESSENGER_MINTER_BYTES32,
      destinationCaller: FORWARDER_BYTES32, minFinalityThreshold: 2000, finalityThresholdExecuted: 2000,
    });
    expect(m.burn.mintRecipient).toBe(FORWARDER_BYTES32);
    expect(BigInt(m.burn.burnToken)).toBe(BigInt(SOURCE_CHAINS.find((c) => c.domain === 0)!.usdc));
    expect(m.burn.amount).toBe(BigInt(1_000_000));
    expect(m.burn.feeExecuted).toBe(BigInt(0));
    expect(m.burn.hook).toEqual({ version: 0, recipient: REAL_RECIPIENT });
    // The on-chain mint_and_forward event of that tx reported 10000000 (7 decimals).
    expect(mintedUnits(m)).toBe(BigInt(10_000_000));
    expect(() => decodeCctpMessage("0x0001")).toThrow();
  });

  it("accepts only a burn into the forwarder for the expected recipient, chain and token", () => {
    const m = decodeCctpMessage(REAL_MESSAGE);
    expect(messageProblem(m, { sourceDomain: 0, recipient: REAL_RECIPIENT })).toBeNull();
    expect(messageProblem(m, { sourceDomain: 6, recipient: REAL_RECIPIENT })).toMatch(/another chain/);
    expect(messageProblem(m, { sourceDomain: 0, recipient: "GDQAN2WXJ67EZVLQTL7PYEWB756DWBXHZ34E7XOL4T4M3ZOU2KCR5SLS" })).toMatch(/another Stellar recipient/);
    expect(messageProblem({ ...m, destinationDomain: 5 }, { sourceDomain: 0, recipient: REAL_RECIPIENT })).toMatch(/not Stellar/);
    expect(messageProblem({ ...m, burn: { ...m.burn, mintRecipient: TOKEN_MESSENGER_MINTER_BYTES32 } }, { sourceDomain: 0, recipient: REAL_RECIPIENT })).toMatch(/forwarder/);
    expect(messageProblem({ ...m, destinationCaller: TOKEN_MESSENGER_MINTER_BYTES32 }, { sourceDomain: 0, recipient: REAL_RECIPIENT })).toMatch(/Another contract/);
    expect(messageProblem({ ...m, burn: { ...m.burn, burnToken: FORWARDER_BYTES32 } }, { sourceDomain: 0, recipient: REAL_RECIPIENT })).toMatch(/not USDC/);
    expect(messageProblem({ ...m, burn: { ...m.burn, hook: { version: 1, recipient: REAL_RECIPIENT } } }, { sourceDomain: 0, recipient: REAL_RECIPIENT })).toMatch(/version 0/);
    expect(messageProblem({ ...m, burn: { ...m.burn, feeExecuted: m.burn.amount } }, { sourceDomain: 0, recipient: REAL_RECIPIENT })).toMatch(/Nothing left/);
  });

  it("builds depositForBurnWithHook arguments for Stellar", () => {
    const base = SOURCE_CHAINS[0];
    const args = burnArgs({ amount: BigInt(2_500_000), chain: base, recipient: REAL_RECIPIENT, fast: false, maxFee: BigInt(0) });
    expect(args).toEqual([BigInt(2_500_000), 27, FORWARDER_BYTES32, base.usdc, FORWARDER_BYTES32, BigInt(0), 2000, encodeHookData(REAL_RECIPIENT)]);
    expect(burnArgs({ amount: BigInt(1), chain: base, recipient: REAL_RECIPIENT, fast: true, maxFee: BigInt(1) })[6]).toBe(1000);
  });

  it("parses amounts as 6-decimal bigint and caps the fast fee with headroom", () => {
    expect(parseUsdc6("2.5")).toBe(BigInt(2_500_000));
    expect(parseUsdc6("1")).toBe(BigInt(1_000_000));
    expect(parseUsdc6("0.000001")).toBe(BigInt(1));
    expect(parseUsdc6("0")).toBeNull();
    expect(parseUsdc6("1.0000001")).toBeNull();
    expect(parseUsdc6("-1")).toBeNull();
    // 1 USDC at 1 bp minimum (+1 bp headroom) = 200 units; 0.5 bp -> 150; always rounded up.
    expect(fastMaxFee(BigInt(1_000_000), 1)).toBe(BigInt(200));
    expect(fastMaxFee(BigInt(1_000_000), 0.5)).toBe(BigInt(150));
    expect(fastMaxFee(BigInt(1), 1)).toBe(BigInt(1));
  });
});
