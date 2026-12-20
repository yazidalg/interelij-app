import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Donation } from "@/lib/program";

const getRegistryRoot = vi.fn();
let donations: Partial<Donation>[] = [];

vi.mock("@/lib/server/registry", () => ({ getRegistryRoot }));
vi.mock("@/lib/server/store", () => ({
  getStore: () => ({
    getProgram: async (id: string) => (id === "prog1" ? { id } : null),
    listDonations: async () => donations,
  }),
}));

const { GET } = await import("./route");
const get = (id = "prog1") => GET(new Request("http://test"), { params: Promise.resolve({ id }) });

beforeEach(() => {
  vi.clearAllMocks();
  getRegistryRoot.mockResolvedValue(BigInt(42));
});

describe("GET /api/programs/[id]/leaves", () => {
  it("returns commitments in leaf order with the on-chain root, skipping unregistered donations", async () => {
    donations = [
      { commitment: "30", leafIndex: 2 },
      { commitment: null, leafIndex: null },
      { commitment: "10", leafIndex: 0 },
      { commitment: "20", leafIndex: 1 },
    ];
    expect(await (await get()).json()).toEqual({ leaves: ["10", "20", "30"], root: "42" });
    // The root comes from the program's own registry (version 2 programs name theirs).
    expect(getRegistryRoot).toHaveBeenCalledWith({ id: "prog1" });
  });

  it("refuses to serve a tree with a gap (the proof would use a wrong root)", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    donations = [{ commitment: "10", leafIndex: 0 }, { commitment: "30", leafIndex: 2 }];
    expect((await get()).status).toBe(500);
  });

  it("returns 404 for an unknown program", async () => {
    expect((await get("nope")).status).toBe(404);
  });
});
