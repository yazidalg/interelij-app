import { Keypair } from "@stellar/stellar-sdk";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Program, StageState } from "@/lib/program";

const createApproverAccount = vi.fn();
const deployMultiRelease = vi.fn();
const insertProgram = vi.fn();
const deployStewardAccount = vi.fn();
const bindEscrow = vi.fn();
const setProgramEscrow = vi.fn();
let existing: Program[] = [];
let stagesOf: Record<string, Pick<StageState, "stage" | "status">[]> = {};
let acceptsAnyCountry = true;

vi.mock("@/lib/server/stellar", () => ({ createApproverAccount }));
vi.mock("@/lib/server/trustless-work", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/server/trustless-work")>()),
  deployMultiRelease,
}));
vi.mock("@/lib/server/steward-account", () => ({ deployStewardAccount, bindEscrow }));
vi.mock("@/lib/server/registry", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/server/registry")>()),
  setProgramEscrow,
}));
vi.mock("@/lib/server/store", () => ({
  ASEAN_MIGRATION: "20261215000001_asean_currency.sql",
  getStore: () => ({
    insertProgram,
    listPrograms: async () => existing,
    listStages: async (id: string) => stagesOf[id] ?? [],
    acceptsAnyCountry: async () => acceptsAnyCountry,
  }),
}));

const { GET, POST } = await import("./route");
const { sessionCookie } = await import("../../../../test/session");
const { TrustlessWorkError } = await import("@/lib/server/trustless-work");

const releaseSigner = Keypair.random();
const payout = Keypair.random().publicKey();
const stewards = [0, 1, 2].map(() => Keypair.random().publicKey());

const validBody = () => ({
  name: "Masjid Al-Ikhlas roof repair",
  worshipType: "mosque",
  city: "Bandung",
  description: "Replace the leaking roof before the rainy season.",
  targetFiat: 32_600_000,
  stages: [
    { title: "Materials", amountFiat: 16_300_000 },
    { title: "Labor", amountFiat: 16_300_000 },
  ],
  preset: "collective-2-of-3",
  stewards,
  creator: stewards[0],
});

const post = (body: unknown, as: string | null = stewards[0]) =>
  POST(
    new Request("http://test/api/programs", {
      method: "POST",
      body: JSON.stringify(body),
      headers: as ? { cookie: sessionCookie(as) } : {},
    }),
  );

beforeEach(() => {
  vi.clearAllMocks();
  existing = [];
  stagesOf = {};
  acceptsAnyCountry = true;
  process.env.RELEASE_SIGNER_SECRET = releaseSigner.secret();
  process.env.PAYOUT_ACCOUNT_PUBLIC_KEY = payout;
  process.env.NEXT_PUBLIC_IDR_PER_USDC = "16300";
  createApproverAccount.mockResolvedValue({ publicKey: "GAPPROVER", txHash: "a".repeat(64) });
  deployMultiRelease.mockResolvedValue({ contractId: "CESCROW", txHash: "b".repeat(64) });
  deployStewardAccount.mockResolvedValue({ contractId: "CSTEWARDS", txHash: "c".repeat(64) });
  bindEscrow.mockResolvedValue("d".repeat(64));
  setProgramEscrow.mockResolvedValue("e".repeat(64));
  delete process.env.STEWARD_ACCOUNT_WASM_HASH;
  delete process.env.NEXT_PUBLIC_REGISTRY_V3_CONTRACT_ID;
});

describe("POST /api/programs, version 2 (Full Orbit)", () => {
  it("deploys the steward account, names it the escrow approver, binds both and registers the escrow for donate()", async () => {
    process.env.STEWARD_ACCOUNT_WASM_HASH = "ab".repeat(32);
    process.env.NEXT_PUBLIC_REGISTRY_V3_CONTRACT_ID = "CREGISTRYV3";
    const res = await post(validBody());
    expect(res.status).toBe(201);
    const { program } = (await res.json()) as { program: Program };

    expect(createApproverAccount).not.toHaveBeenCalled();
    expect(deployStewardAccount).toHaveBeenCalledWith(
      expect.objectContaining({ wasmHash: "ab".repeat(32), stewards, threshold: 2, registry: "CREGISTRYV3", program: program.id }),
    );
    expect(deployMultiRelease.mock.calls[0][0].approver).toBe("CSTEWARDS");
    expect(bindEscrow).toHaveBeenCalledWith(expect.any(Keypair), "CSTEWARDS", "CESCROW");
    expect(setProgramEscrow).toHaveBeenCalledWith("CREGISTRYV3", program.id, "CESCROW", "CSTEWARDS", BigInt(10_000_000));
    expect(program).toMatchObject({ version: 2, registryContractId: "CREGISTRYV3", approverAccount: "CSTEWARDS", approverTxHash: "c".repeat(64) });
    expect(insertProgram.mock.calls[0][0]).toMatchObject({ version: 2, registryContractId: "CREGISTRYV3" });
  });

  it("stays version 1 unless both the wasm hash and the v3 registry are set", async () => {
    process.env.STEWARD_ACCOUNT_WASM_HASH = "ab".repeat(32);
    const res = await post(validBody());
    const { program } = (await res.json()) as { program: Program };
    expect(deployStewardAccount).not.toHaveBeenCalled();
    expect(setProgramEscrow).not.toHaveBeenCalled();
    expect(program.version).toBeUndefined();
  });
});

describe("POST /api/programs", () => {
  it("creates the 2-of-3 approver, the escrow and the program row", async () => {
    const res = await post(validBody());
    expect(res.status).toBe(201);
    const { program } = (await res.json()) as { program: Program };

    expect(createApproverAccount).toHaveBeenCalledWith(stewards, 2, expect.any(Keypair));
    expect(createApproverAccount.mock.calls[0][2].publicKey()).toBe(releaseSigner.publicKey());

    const [init, signer] = deployMultiRelease.mock.calls[0];
    expect(signer.publicKey()).toBe(releaseSigner.publicKey());
    expect(init).toMatchObject({
      title: "Masjid Al-Ikhlas roof repair",
      approver: "GAPPROVER",
      releaseSigner: releaseSigner.publicKey(),
      milestones: [
        { description: "Materials", amount: 1000, receiver: payout },
        { description: "Labor", amount: 1000, receiver: payout },
      ],
    });
    expect(init.engagementId).toBe(`interelij-${program.id}`);

    expect(program).toMatchObject({
      approverAccount: "GAPPROVER",
      escrowContractId: "CESCROW",
      deployTxHash: "b".repeat(64),
      approvalsTarget: 2,
      payoutAccount: payout,
      country: "ID",
      currency: "IDR",
      targetFiat: 32_600_000,
      fiatPerUsdc: 16_300,
      stages: [
        { title: "Materials", amountFiat: 16_300_000, amountUsdc: 1000 },
        { title: "Labor", amountFiat: 16_300_000, amountUsdc: 1000 },
      ],
    });
    expect(insertProgram).toHaveBeenCalledWith(program);
  });

  it("creates a Malaysian program in ringgit, sizing stages at the ringgit rate", async () => {
    const body = { ...validBody(), country: "MY", city: "Kuala Lumpur", targetFiat: 8_900, stages: [
      { title: "Materials", amountFiat: 4_450 },
      { title: "Labor", amountFiat: 4_450 },
    ] };
    const res = await post(body);
    expect(res.status).toBe(201);
    const { program } = (await res.json()) as { program: Program };
    expect(program).toMatchObject({ country: "MY", currency: "MYR", targetFiat: 8_900, fiatPerUsdc: 4.45 });
    expect(program.stages.map((s) => s.amountUsdc)).toEqual([1000, 1000]);
    expect(deployMultiRelease.mock.calls[0][0].milestones.map((m: { amount: number }) => m.amount)).toEqual([1000, 1000]);
  });

  it("accepts sen for ringgit but only whole rupiah", async () => {
    const sen = { ...validBody(), country: "MY", targetFiat: 10.5, stages: [{ title: "A one", amountFiat: 5.25 }, { title: "B two", amountFiat: 5.25 }] };
    expect((await post(sen)).status).toBe(201);
    const rp = { ...validBody(), targetFiat: 100_000.5, stages: [{ title: "A one", amountFiat: 50_000.25 }, { title: "B two", amountFiat: 50_000.25 }] };
    expect((await post(rp)).status).toBe(400);
  });

  it("refuses a country it cannot store yet (503) before touching the chain", async () => {
    acceptsAnyCountry = false;
    const res = await post({ ...validBody(), country: "MY" });
    expect(res.status).toBe(503);
    expect((await res.json()).error).toContain("20261215000001_asean_currency.sql");
    expect(createApproverAccount).not.toHaveBeenCalled();
    // Indonesian programs keep working without the migration.
    expect((await post(validBody())).status).toBe(201);
  });

  it.each([
    ["stage amounts that do not add up to the target", { targetFiat: 1_000 }],
    ["a country outside ASEAN", { country: "US" }],
    ["duplicate stewards", { stewards: [stewards[0], stewards[0], stewards[1]] }],
    ["only two stewards", { stewards: stewards.slice(0, 2) }],
    ["an invalid steward address", { stewards: [stewards[0], stewards[1], "not-an-address"] }],
    ["three stages", { stages: [...validBody().stages, { title: "Paint", amountFiat: 1 }] }],
    ["an unknown preset", { preset: "solo" }],
  ])("rejects %s with 400 and touches nothing on chain", async (_, patch) => {
    const res = await post({ ...validBody(), ...patch });
    expect(res.status).toBe(400);
    expect(createApproverAccount).not.toHaveBeenCalled();
    expect(deployMultiRelease).not.toHaveBeenCalled();
    expect(insertProgram).not.toHaveBeenCalled();
  });

  it("lets a board add another program for its own house of worship", async () => {
    existing = [{ ...validBody(), name: "Masjid Al-Ikhlas ablutions", city: " bandung " } as unknown as Program];
    expect((await post(validBody())).status).toBe(201);
  });

  it.each([
    ["another faith", { worshipType: "church" }],
    ["another city, same faith", { city: "Tarakan" }],
    ["a town of the same name in another country", { country: "MY" }],
    ["another board in the same house", { stewards: [stewards[0], ...[0, 1].map(() => Keypair.random().publicKey())] }],
  ])("refuses a steward who already serves %s (409) before touching the chain", async (_, other) => {
    existing = [{ ...validBody(), ...other, name: "Gereja Toraja" } as unknown as Program];
    const res = await post(validBody());
    expect(res.status).toBe(409);
    expect((await res.json()).error).toContain("already serves another house of worship (Gereja Toraja)");
    expect(createApproverAccount).not.toHaveBeenCalled();
    expect(deployMultiRelease).not.toHaveBeenCalled();
  });

  const ownHouse = (n: number) =>
    Array.from({ length: n }, (_, i) => ({ ...validBody(), id: `p${i}`, name: `Program ${i + 1}` }) as unknown as Program);
  const released = [0, 1].map((stage) => ({ stage, status: "released" as const }));

  it("refuses a fourth running program for the same house (409) before touching the chain", async () => {
    existing = ownHouse(3);
    stagesOf = { p0: [{ stage: 0, status: "released" }] };
    const res = await post(validBody());
    expect(res.status).toBe(409);
    expect((await res.json()).error).toContain("already runs 3 programs (Program 1, Program 2, Program 3)");
    expect(createApproverAccount).not.toHaveBeenCalled();
    expect(deployMultiRelease).not.toHaveBeenCalled();
  });

  it("lets a house start a new program once one of its three has released every stage", async () => {
    existing = ownHouse(3);
    stagesOf = { p1: released };
    expect((await post(validBody())).status).toBe(201);
  });

  it("names the running programs of the steward's house on GET ?steward=", async () => {
    existing = ownHouse(3);
    stagesOf = { p2: released };
    const res = await GET(new Request(`http://test/api/programs?steward=${stewards[1]}`));
    expect(await res.json()).toMatchObject({ running: ["p0", "p1"] });
    const plain = await (await GET(new Request("http://test/api/programs"))).json();
    expect(plain.running).toBeUndefined();
  });

  it("rejects a non-JSON body", async () => {
    const res = await POST(
      new Request("http://test/api/programs", { method: "POST", body: "nope", headers: { cookie: sessionCookie(stewards[0]) } }),
    );
    expect(res.status).toBe(400);
  });

  it("requires a signed-in steward (401) and takes the creator from the session, not the body", async () => {
    expect((await post(validBody(), null)).status).toBe(401);
    expect(createApproverAccount).not.toHaveBeenCalled();

    const outsider = Keypair.random().publicKey();
    const res = await post({ ...validBody(), creator: stewards[0] }, outsider);
    expect(res.status).toBe(400);
    expect(JSON.stringify(await res.json())).toContain("The creating steward must be one of the three stewards");

    const asSecond = await post({ ...validBody(), creator: outsider }, stewards[1]);
    expect(asSecond.status).toBe(201);
    expect((await asSecond.json()).program.creator).toBe(stewards[1]);
  });

  it("rejects stages worth less than a cent of USDC", async () => {
    const body = { ...validBody(), targetFiat: 100, stages: [{ title: "Tiny", amountFiat: 50 }, { title: "Tiny 2", amountFiat: 50 }] };
    const res = await post(body);
    expect(res.status).toBe(400);
    expect(createApproverAccount).not.toHaveBeenCalled();
  });

  it("returns 502 and saves nothing when Trustless Work fails", async () => {
    deployMultiRelease.mockRejectedValue(new TrustlessWorkError("Trustless Work POST /deployer/multi-release: boom", 500, {}));
    const res = await post(validBody());
    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({ error: "Trustless Work POST /deployer/multi-release: boom" });
    expect(insertProgram).not.toHaveBeenCalled();
  });

  it("says the escrow exists on chain when only the database save fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    insertProgram.mockRejectedValueOnce(new Error("Supabase insert program: TypeError: fetch failed"));
    const res = await post(validBody());
    expect(res.status).toBe(500);
    const { error } = await res.json();
    expect(error).toContain("The escrow was created on Stellar (CESCROW)");
    expect(error).toContain("Do not create it again");
  });

  it("returns 500 without leaking internals when Stellar submission fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    createApproverAccount.mockRejectedValue(new Error("tx_insufficient_balance secret stuff"));
    const res = await post(validBody());
    expect(res.status).toBe(500);
    expect(JSON.stringify(await res.json())).not.toContain("secret");
  });
});
