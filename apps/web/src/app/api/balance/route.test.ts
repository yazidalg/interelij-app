import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const readContract = vi.fn();
vi.mock("@/lib/server/stellar", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/server/stellar")>()),
  readContract,
}));
const { GET } = await import("./route");

const get = (address: string) => GET(new NextRequest(`http://test/api/balance?address=${address}`));
const C = "CBQSS4YPUN4ILCETRPYTMNT2DVQDZFRKPGJNO24L5VI2M765QL5QVF2U";

beforeEach(() => vi.clearAllMocks());

describe("GET /api/balance", () => {
  it("returns the USDC balance in whole units", async () => {
    readContract.mockResolvedValue(BigInt(25_000_000));
    expect(await (await get(C)).json()).toEqual({ usdc: 2.5 });
    expect(readContract.mock.calls[0][1]).toBe("balance");
  });

  it("rejects a non-address and reports RPC failures", async () => {
    expect((await get("nope")).status).toBe(400);
    vi.spyOn(console, "error").mockImplementation(() => {});
    readContract.mockRejectedValue(new Error("rpc"));
    expect((await get(C)).status).toBe(502);
  });
});
