import { Keypair } from "@stellar/stellar-sdk";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Program, StageState } from "@/lib/program";

const saveInvoice = vi.fn();
const setObjectionWindow = vi.fn();
const changeMilestoneStatus = vi.fn();
const reported = new Set<number>();
const stages: StageState[] = [];
const stewards = [0, 1, 2].map(() => Keypair.random().publicKey());
const program = {
  id: "prog1",
  escrowContractId: "CESCROW1",
  stewards,
  stages: [
    { title: "Materials", amountFiat: 81_500, amountUsdc: 5 },
    { title: "Labor", amountFiat: 81_500, amountUsdc: 5 },
  ],
} as Program;

vi.mock("@/lib/server/files", () => ({ saveInvoice }));
vi.mock("@/lib/server/registry", () => ({ setObjectionWindow }));
vi.mock("@/lib/server/trustless-work", () => ({ changeMilestoneStatus }));
vi.mock("@/lib/server/store", () => ({
  getStore: () => ({
    getProgram: async (id: string) => (id === program.id ? program : null),
    getStage: async (_p: string, s: number) => stages.find((x) => x.stage === s) ?? null,
    getReport: async (_p: string, s: number) => (reported.has(s) ? { stage: s } : null),
    saveStage: async (st: StageState) => {
      stages.splice(0, stages.length, ...stages.filter((x) => x.stage !== st.stage), st);
    },
  }),
}));

const { POST } = await import("./route");
const { sessionCookie } = await import("../../../../../../../../test/session");

const invoiceFile = () => new File([new Uint8Array([37, 80, 68, 70])], "nota-semen.pdf", { type: "application/pdf" });
function post(stage: number, fields: { steward?: string | null; note?: string; invoice?: File | null } = {}) {
  const form = new FormData();
  const steward = fields.steward === undefined ? stewards[1] : fields.steward;
  form.set("note", fields.note ?? "Cement and roof tiles");
  if (fields.invoice !== null) form.set("invoice", fields.invoice ?? invoiceFile());
  return POST(new Request("http://test", { method: "POST", body: form, headers: steward ? { cookie: sessionCookie(steward) } : {} }), {
    params: Promise.resolve({ id: "prog1", stage: String(stage) }),
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  reported.clear();
  stages.length = 0;
  process.env.RELEASE_SIGNER_SECRET = Keypair.random().secret();
  saveInvoice.mockResolvedValue({ url: "/api/invoices/prog1/stage0-abc.pdf", name: "nota-semen.pdf", contentType: "application/pdf", sha256: "ab".repeat(32) });
  setObjectionWindow.mockResolvedValue("1".repeat(64));
  changeMilestoneStatus.mockResolvedValue("2".repeat(64));
});

describe("POST /api/programs/[id]/stages/[stage]/request", () => {
  it("stores the invoice, opens the objection window and records evidence on the milestone", async () => {
    const res = await post(0);
    expect(res.status).toBe(201);
    const { stage } = (await res.json()) as { stage: StageState };
    expect(setObjectionWindow).toHaveBeenCalledWith(expect.objectContaining({ id: "prog1" }), 0, true);
    const [contractId, index, status, evidence] = changeMilestoneStatus.mock.calls[0];
    expect([contractId, index, status]).toEqual(["CESCROW1", 0, "requested"]);
    expect(evidence).toContain("/api/invoices/prog1/stage0-abc.pdf");
    expect(evidence).toContain(`sha256:${"ab".repeat(32)}`);
    expect(stage).toMatchObject({
      status: "requested",
      requestedBy: stewards[1],
      note: "Cement and roof tiles",
      windowTxHash: "1".repeat(64),
      evidenceTxHash: "2".repeat(64),
      approval: null,
    });
    expect(stages).toHaveLength(1);
  });

  it("still opens the stage when the Trustless Work evidence update fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    changeMilestoneStatus.mockRejectedValue(new Error("TW down"));
    const res = await post(0);
    expect(res.status).toBe(201);
    expect((await res.json()).stage.evidenceTxHash).toBeNull();
  });

  it("only lets the program's stewards request", async () => {
    const res = await post(0, { steward: Keypair.random().publicKey() });
    expect(res.status).toBe(403);
    expect(saveInvoice).not.toHaveBeenCalled();
    expect(setObjectionWindow).not.toHaveBeenCalled();
  });

  it("refuses a second request for the same stage", async () => {
    await post(0);
    const res = await post(0, { steward: stewards[2] });
    expect(res.status).toBe(409);
    expect(setObjectionWindow).toHaveBeenCalledTimes(1);
  });

  it("keeps stages in order: stage 2 waits for stage 1's release", async () => {
    expect((await post(1)).status).toBe(409);
    await post(0);
    expect((await post(1)).status).toBe(409);
    stages[0] = { ...stages[0], status: "released" };
    const noReport = await post(1);
    expect(noReport.status).toBe(409);
    expect((await noReport.json()).error).toContain("Post the report for stage 1 first");
    reported.add(0);
    expect((await post(1)).status).toBe(201);
  });

  it("requires an invoice and a signed-in steward", async () => {
    expect((await post(0, { invoice: null })).status).toBe(400);
    expect((await post(0, { steward: null })).status).toBe(401);
    expect(setObjectionWindow).not.toHaveBeenCalled();
  });

  it("maps invoice validation errors to 400", async () => {
    saveInvoice.mockRejectedValue(new RangeError("Invoice must be a PDF, PNG or JPEG"));
    const res = await post(0);
    expect(res.status).toBe(400);
    expect(setObjectionWindow).not.toHaveBeenCalled();
  });

  it("returns 404 for unknown stages", async () => {
    expect((await post(5)).status).toBe(404);
  });

  it("returns 502 and saves nothing when the registry call fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    setObjectionWindow.mockRejectedValue(new Error("rpc"));
    expect((await post(0)).status).toBe(502);
    expect(stages).toHaveLength(0);
  });
});
