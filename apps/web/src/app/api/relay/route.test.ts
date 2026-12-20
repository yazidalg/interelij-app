import { Address, Contract, Keypair, Operation, nativeToScVal, xdr } from "@stellar/stellar-sdk";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { publicConfig } from "@/lib/config";

vi.hoisted(() => {
  process.env.NEXT_PUBLIC_USDC_CONTRACT_ID = "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA";
  process.env.NEXT_PUBLIC_SMART_ACCOUNT_WASM_HASH = "c514d35ea67eaea9bfc1fb3327854c0c06111bc1ddebd4fe217c504c1004b9e1";
  process.env.NEXT_PUBLIC_REGISTRY_V3_CONTRACT_ID = "CACCFBEAW4NAC6U6G4OZUPTR7VREE3JIEXVOGLDQEOT4OMXB2I4QG3VX";
  process.env.NEXT_PUBLIC_REGISTRY_CONTRACT_ID = "CASKSNK6YOI7KZK63J7BI4YSDG7JQQN77UDYHPNBKXTJ4UGX7K6VCEUQ";
});

const relay = vi.fn();
vi.mock("@/lib/server/relay", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/server/relay")>()),
  relay,
}));
const { POST } = await import("./route");
const { relayPolicy, RelayRefused } = await import("@/lib/server/relay");

type Op = { body: { invokeHostFunctionOp: { hostFunction: xdr.HostFunction } } };
const hostFn = (op: xdr.Operation) => (op as unknown as Op).body.invokeHostFunctionOp.hostFunction;
const someone = Keypair.random().publicKey();
const call = (contract: string, fn: string) =>
  hostFn(new Contract(contract).call(fn, new Address(someone).toScVal(), new Address(someone).toScVal(), nativeToScVal(BigInt(1), { type: "i128" })));
const deploy = (wasmHex: string) =>
  hostFn(Operation.createCustomContract({ address: new Address(someone), wasmHash: Buffer.from(wasmHex, "hex") }));
const OTHER_CONTRACT = "CBQSS4YPUN4ILCETRPYTMNT2DVQDZFRKPGJNO24L5VI2M765QL5QVF2U";

describe("relayPolicy", () => {
  it("allows USDC transfer, donate on the version 3 registry and passkey wallet deployment", () => {
    expect(relayPolicy(call(publicConfig.usdcContractId, "transfer"))).toBeNull();
    expect(relayPolicy(call(publicConfig.registryV3ContractId, "donate"))).toBeNull();
    expect(relayPolicy(deploy(publicConfig.smartAccount.wasmHash))).toBeNull();
  });

  it.each([
    ["another function on USDC", () => call(publicConfig.usdcContractId, "approve")],
    ["a transfer on another contract", () => call(OTHER_CONTRACT, "transfer")],
    ["another function on the version 3 registry", () => call(publicConfig.registryV3ContractId, "set_program_escrow")],
    ["donate on the legacy registry", () => call(publicConfig.registryContractId, "donate")],
    ["donate on another contract", () => call(OTHER_CONTRACT, "donate")],
    ["deploying other code", () => deploy("ab".repeat(32))],
  ])("refuses %s", (_, fn) => {
    expect(relayPolicy(fn())).toMatch(/Only/);
  });
});

describe("POST /api/relay (Smart Account Kit relayer protocol)", () => {
  const post = (body: unknown, ip = "1.1.1.1") =>
    POST(new Request("http://test/api/relay", { method: "POST", body: JSON.stringify(body), headers: { "x-forwarded-for": ip } }));
  const valid = { func: call(publicConfig.usdcContractId, "transfer").toXdr("base64"), auth: [] };

  beforeEach(() => vi.clearAllMocks());

  it("returns { success, data: { hash } } as the kit expects", async () => {
    relay.mockResolvedValue({ hash: "a".repeat(64), status: "PENDING" });
    const res = await post(valid, "2.2.2.2");
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ success: true, data: { hash: "a".repeat(64), status: "PENDING" } });
  });

  it("maps a refused call to 403 UNAUTHORIZED and bad input to 400", async () => {
    relay.mockRejectedValue(new RelayRefused("Only USDC transfers are relayed"));
    const refused = await post(valid, "3.3.3.3");
    expect(refused.status).toBe(403);
    expect(await refused.json()).toMatchObject({ success: false, code: "UNAUTHORIZED" });
    expect((await post({ func: 1 }, "3.3.3.3")).status).toBe(400);
  });

  it("rate-limits one client", async () => {
    relay.mockResolvedValue({ hash: "b".repeat(64), status: "PENDING" });
    const statuses = [];
    for (let i = 0; i < 31; i++) statuses.push((await post(valid, "4.4.4.4")).status);
    expect(statuses.at(-1)).toBe(429);
  });
});
