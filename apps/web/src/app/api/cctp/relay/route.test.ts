import { Keypair } from "@stellar/stellar-sdk";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { REAL_BURN_TX, REAL_MESSAGE, REAL_RECIPIENT } from "@/lib/cctp.fixture";
import { resetCctpStoreForTests } from "@/lib/server/cctp-store";

// Mocked Stellar RPC: records the mint_and_forward call instead of sending it.

const rpcMock = vi.hoisted(() => ({ prepareError: null as Error | null, sent: [] as { op: string; args: number }[] }));
const sent = rpcMock.sent;
vi.mock("@stellar/stellar-sdk", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@stellar/stellar-sdk")>();
  class FakeServer {
    async getAccount(id: string) {
      return new actual.Account(id, "1");
    }
    async prepareTransaction(tx: import("@stellar/stellar-sdk").Transaction) {
      if (rpcMock.prepareError) throw rpcMock.prepareError;
      return tx;
    }
    async sendTransaction(tx: import("@stellar/stellar-sdk").Transaction) {
      const op = tx.operations[0] as unknown as { func: unknown };
      const ic = JSON.parse(JSON.stringify(op.func)).invoke_contract;
      rpcMock.sent.push({ op: `${ic.contract_address}.${ic.function_name}`, args: ic.args.length });
      return { status: "PENDING", hash: "9".repeat(64) };
    }
    async pollTransaction() {
      return { status: "SUCCESS" };
    }
  }
  return { ...actual, rpc: { ...actual.rpc, Server: FakeServer } };
});
const { POST } = await import("./route");

const post = (body: unknown) => POST(new Request("http://test/api/cctp/relay", { method: "POST", body: JSON.stringify(body) }));
const body = { sourceDomain: 0, burnTxHash: REAL_BURN_TX, recipient: REAL_RECIPIENT };
// Mocked Iris.
let iris: { status: number; json: unknown };
const fetchMock = vi.fn(async () => new Response(JSON.stringify(iris.json), { status: iris.status }));

beforeEach(() => {
  resetCctpStoreForTests();
  sent.length = 0;
  rpcMock.prepareError = null;
  process.env.RELEASE_SIGNER_SECRET = Keypair.random().secret();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

describe("POST /api/cctp/relay", () => {
  it("validates the request", async () => {
    expect((await post({ ...body, sourceDomain: 5 })).status).toBe(400);
    expect((await post({ ...body, burnTxHash: "0x12" })).status).toBe(400);
    expect((await post({ ...body, recipient: "0xabc" })).status).toBe(400);
  });

  it("reports attesting until Iris has the attestation, then mints through the forwarder once", async () => {
    iris = { status: 404, json: { error: "Message not found" } };
    let res = await post(body);
    expect((await res.json()).transfer).toMatchObject({ status: "attesting", mintTxHash: null });

    iris = { status: 200, json: { messages: [{ status: "complete", message: REAL_MESSAGE, attestation: "0x" + "ab".repeat(130) }] } };
    res = await post(body);
    expect((await res.json()).transfer).toMatchObject({ status: "minted", mintTxHash: "9".repeat(64), mintedUnits: "10000000" });
    expect(sent).toEqual([{ op: "CA66Q2WFBND6V4UEB7RD4SAXSVIWMD6RA4X3U32ELVFGXV5PJK4T4VSZ.mint_and_forward", args: 2 }]);

    // Idempotent: a second poll neither asks Iris nor mints again.
    fetchMock.mockClear();
    res = await post(body);
    expect((await res.json()).transfer.status).toBe("minted");
    expect(fetchMock).not.toHaveBeenCalled();
    expect(sent).toHaveLength(1);
  });

  it("refuses a message for another wallet with 422 and never mints", async () => {
    iris = { status: 200, json: { messages: [{ status: "complete", message: REAL_MESSAGE, attestation: "0xab" }] } };
    const res = await post({ ...body, recipient: Keypair.random().publicKey() });
    expect(res.status).toBe(422);
    expect((await res.json()).error).toMatch(/another Stellar recipient/);
    expect(sent).toHaveLength(0);
  });

  it("answers 502 when Iris is down and treats a used nonce as already minted", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    iris = { status: 503, json: {} };
    expect((await post(body)).status).toBe(502);

    iris = { status: 200, json: { messages: [{ status: "complete", message: REAL_MESSAGE, attestation: "0xab" }] } };
    rpcMock.prepareError = new Error("HostError: Error(Contract, #6908)");
    const res = await post(body);
    expect((await res.json()).transfer.status).toBe("minted");
    expect(sent).toHaveLength(0);
  });
});

