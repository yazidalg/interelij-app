import { Keypair } from "@stellar/stellar-sdk";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Program, StageReport, StageState } from "@/lib/program";

const stewards = [0, 1, 2].map(() => Keypair.random().publicKey());
const program = {
  id: "prog1",
  stewards,
  stages: [
    { title: "Materials", amountFiat: 81_500, amountUsdc: 5 },
    { title: "Labor", amountFiat: 81_500, amountUsdc: 5 },
  ],
} as Program;
let stages: StageState[] = [];
let reports: StageReport[] = [];

vi.mock("@/lib/server/store", () => ({
  // No Supabase under tests: report files get stub storage URLs.
  supabaseAdmin: () => null,
  getStore: () => ({
    getProgram: async (id: string) => (id === program.id ? program : null),
    getStage: async (_p: string, s: number) => stages.find((x) => x.stage === s) ?? null,
    getReport: async (_p: string, s: number) => reports.find((r) => r.stage === s) ?? null,
    insertReport: async (r: StageReport) => {
      reports.push(r);
    },
  }),
}));

const { POST } = await import("./route");
const { sessionCookie } = await import("../../../../../../../../test/session");

const file = (name: string, type: string) => new File([new Uint8Array([1, 2, 3, 4])], name, { type });
function post(stage: number, fields: { steward?: string | null; receipts?: File[]; photos?: File[]; note?: string } = {}) {
  const form = new FormData();
  const steward = fields.steward === undefined ? stewards[0] : fields.steward;
  form.set("note", fields.note ?? "Roof done, tiles delivered");
  for (const f of fields.receipts ?? [file("kwitansi.pdf", "application/pdf")]) form.append("receipt", f);
  for (const f of fields.photos ?? [file("atap.jpg", "image/jpeg"), file("genteng.png", "image/png")]) form.append("photo", f);
  return POST(new Request("http://test", { method: "POST", body: form, headers: steward ? { cookie: sessionCookie(steward) } : {} }), {
    params: Promise.resolve({ id: "prog1", stage: String(stage) }),
  });
}

beforeEach(() => {
  stages = [{ programId: "prog1", stage: 0, status: "released" } as StageState];
  reports = [];
});

describe("POST /api/programs/:id/stages/:stage/report", () => {
  it("stores the paid receipt and work photos for a released stage", async () => {
    const res = await post(0);
    expect(res.status).toBe(201);
    const { report } = await res.json();
    expect(report).toMatchObject({ programId: "prog1", stage: 0, createdBy: stewards[0], note: "Roof done, tiles delivered" });
    expect(report.receipts).toHaveLength(1);
    expect(report.photos.map((p: { contentType: string }) => p.contentType)).toEqual(["image/jpeg", "image/png"]);
    expect(report.receipts[0].url).toMatch(/report-stage0-receipt-/);
  });

  it("only lets the program's stewards post, signed in", async () => {
    expect((await post(0, { steward: null })).status).toBe(401);
    expect((await post(0, { steward: Keypair.random().publicKey() })).status).toBe(403);
    expect(reports).toHaveLength(0);
  });

  it("needs a released stage, and takes one report per stage", async () => {
    expect((await post(1)).status).toBe(409);
    expect((await post(0)).status).toBe(201);
    const again = await post(0);
    expect(again.status).toBe(409);
    expect((await again.json()).error).toContain("already has its report");
  });

  it("requires a receipt and a photo, and checks file types", async () => {
    expect((await post(0, { receipts: [] })).status).toBe(400);
    expect((await post(0, { photos: [] })).status).toBe(400);
    const pdfPhoto = await post(0, { photos: [file("atap.pdf", "application/pdf")] });
    expect(pdfPhoto.status).toBe(400);
    expect((await pdfPhoto.json()).error).toContain("PNG, JPEG or WebP");
    expect(reports).toHaveLength(0);
  });
});
