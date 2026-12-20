import { beforeEach, describe, expect, it, vi } from "vitest";
import { REAL_BURN_TX, REAL_MESSAGE, REAL_RECIPIENT } from "@/lib/cctp.fixture";
import type { Donation } from "@/lib/program";
import {
  AlreadyMintedError, CctpRejectedError, IrisError, crossChainOf, fetchFastFeeBps, fetchIrisMessages, linkDonation, relayBurn, type IrisMessage,
} from "./cctp";
import { getCctpStore, resetCctpStoreForTests } from "./cctp-store";
import { getStore } from "./store";

const ATTESTATION = "0x" + "ab".repeat(130);
const complete: IrisMessage = { status: "complete", message: REAL_MESSAGE, attestation: ATTESTATION };
const input = { sourceDomain: 0, burnTxHash: REAL_BURN_TX, recipient: REAL_RECIPIENT };
const MINT_TX = "c".repeat(64);

const deps = (messages: IrisMessage[] = [complete]) => ({
  fetchMessages: vi.fn(async () => messages),
  submitMint: vi.fn(async () => MINT_TX),
});

beforeEach(() => resetCctpStoreForTests());

describe("Iris client (mocked fetch)", () => {
  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

  it("returns the messages, [] while Iris has not seen the burn, and throws on errors", async () => {
    const f = vi.fn(async () => json({ messages: [complete] }));
    expect(await fetchIrisMessages(6, REAL_BURN_TX, f as unknown as typeof fetch)).toEqual([complete]);
    expect(String((f.mock.calls[0] as unknown[])[0])).toBe(`https://iris-api-sandbox.circle.com/v2/messages/6?transactionHash=${REAL_BURN_TX}`);
    expect(await fetchIrisMessages(6, REAL_BURN_TX, (async () => json({ error: "not found" }, 404)) as unknown as typeof fetch)).toEqual([]);
    await expect(fetchIrisMessages(6, REAL_BURN_TX, (async () => json({}, 500)) as unknown as typeof fetch)).rejects.toBeInstanceOf(IrisError);
    // TLS interception or DNS failure: retryable, not a crash.
    const tls = Object.assign(new TypeError("fetch failed"), { cause: { code: "ERR_TLS_CERT_ALTNAME_INVALID" } });
    await expect(fetchIrisMessages(6, REAL_BURN_TX, (async () => Promise.reject(tls)) as unknown as typeof fetch)).rejects.toThrow(/ERR_TLS_CERT_ALTNAME_INVALID/);
  });

  it("reads the fast-transfer minimum fee in basis points", async () => {
    const f = (async () => json([{ finalityThreshold: 1000, minimumFee: 1 }, { finalityThreshold: 2000, minimumFee: 0 }])) as unknown as typeof fetch;
    expect(await fetchFastFeeBps(6, f)).toBe(1);
    expect(await fetchFastFeeBps(6, (async () => json([{ finalityThreshold: 2000, minimumFee: 0 }])) as unknown as typeof fetch)).toBeNull();
    expect(await fetchFastFeeBps(6, (async () => json({}, 503)) as unknown as typeof fetch)).toBeNull();
  });
});

describe("relayBurn", () => {
  it("waits while the attestation is pending, then mints once and stays idempotent", async () => {
    const pending = deps([{ status: "pending_confirmations", message: "0x", attestation: "PENDING" }]);
    expect((await relayBurn(input, pending)).status).toBe("attesting");
    expect(pending.submitMint).not.toHaveBeenCalled();

    const ready = deps();
    const minted = await relayBurn({ ...input, burnTxHash: REAL_BURN_TX.toUpperCase().replace("0X", "0x") }, ready);
    expect(minted).toMatchObject({ status: "minted", mintTxHash: MINT_TX, mintedUnits: "10000000", burnTxHash: REAL_BURN_TX });
    expect(ready.submitMint).toHaveBeenCalledWith(REAL_MESSAGE, ATTESTATION);

    const again = deps();
    expect((await relayBurn(input, again)).status).toBe("minted");
    expect(again.fetchMessages).not.toHaveBeenCalled();
    expect(again.submitMint).not.toHaveBeenCalled();
  });

  it("refuses a burn for another recipient or chain, and marks it failed", async () => {
    const d = deps();
    await expect(relayBurn({ ...input, recipient: "GDQAN2WXJ67EZVLQTL7PYEWB756DWBXHZ34E7XOL4T4M3ZOU2KCR5SLS" }, d)).rejects.toThrow(/another Stellar recipient/);
    expect(d.submitMint).not.toHaveBeenCalled();
    expect((await getCctpStore().get(REAL_BURN_TX))?.status).toBe("failed");
    // The burn stays bound to the first recipient and chain it was registered with.
    await expect(relayBurn(input, deps())).rejects.toBeInstanceOf(CctpRejectedError);
  });

  it("treats an already used nonce as minted, and retries after a transient failure", async () => {
    const used = deps();
    used.submitMint.mockRejectedValueOnce(new AlreadyMintedError("Already minted"));
    expect((await relayBurn(input, used)).status).toBe("minted");

    resetCctpStoreForTests();
    vi.spyOn(console, "error").mockImplementation(() => {});
    const flaky = deps();
    flaky.submitMint.mockRejectedValueOnce(new Error("rpc down"));
    await expect(relayBurn(input, flaky)).rejects.toThrow("rpc down");
    expect((await getCctpStore().get(REAL_BURN_TX))?.status).toBe("attesting");
    expect((await relayBurn(input, flaky)).status).toBe("minted");
  });
});

describe("linkDonation", () => {
  const donation: Donation = {
    receiptCode: "IJ-CCTP", programId: "p1", txHash: "d".repeat(64), amountUsdc: 1, createdAt: "2026-12-21T00:00:00Z",
    commitment: "1", leafIndex: 0, commitmentTxHash: "e".repeat(64),
  };

  it("links a minted transfer to a donation paid from the minted-to wallet", async () => {
    await relayBurn(input, deps());
    await expect(linkDonation(REAL_BURN_TX, donation.txHash, async () => [REAL_RECIPIENT])).rejects.toThrow(/not recorded/);
    await getStore().insertDonation(donation);
    await expect(linkDonation(REAL_BURN_TX, donation.txHash, async () => ["GSOMEONEELSE"])).rejects.toThrow(/not paid from/);
    expect((await linkDonation(REAL_BURN_TX, donation.txHash, async () => [REAL_RECIPIENT])).donationTxHash).toBe(donation.txHash);
    await expect(linkDonation(REAL_BURN_TX, "f".repeat(64), async () => [REAL_RECIPIENT])).rejects.toThrow(/another donation/);
    expect(await crossChainOf(donation.txHash)).toEqual({
      sourceChain: "Ethereum Sepolia", burnTxHash: REAL_BURN_TX, burnTxUrl: `https://sepolia.etherscan.io/tx/${REAL_BURN_TX}`, mintTxHash: MINT_TX,
    });
    expect(await crossChainOf("0".repeat(64))).toBeNull();
  });

  it("refuses a transfer that has not been minted", async () => {
    await expect(linkDonation(REAL_BURN_TX, donation.txHash, async () => [REAL_RECIPIENT])).rejects.toThrow(/not been minted/);
  });
});
