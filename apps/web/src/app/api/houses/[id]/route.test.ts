import { Keypair } from "@stellar/stellar-sdk";
import { describe, expect, it, vi } from "vitest";
import { houseId } from "@/lib/house";
import type { Program } from "@/lib/program";
import type { ProgramView } from "@/lib/server/program-view";

const stewards = [0, 1, 2].map(() => Keypair.random().publicKey());
const view = {
  program: { id: "prog1", name: "Gereja renovation", worshipType: "church", country: "ID", city: "Kota Tarakan", stewards, createdAt: "2026-12-14T00:00:00.000Z" } as Program,
  donations: [],
} as unknown as ProgramView;
const id = houseId(stewards);

vi.mock("@/lib/server/store", () => ({ supabaseAdmin: () => null, getStore: () => ({ listDonations: async () => [] }) }));
vi.mock("@/lib/server/overview", () => ({ loadViews: async () => [view] }));

const { POST } = await import("./route");
const { sessionCookie } = await import("../../../../../test/session");

function post(houseIdParam: string, fields: Record<string, string | File>, steward: string | null = stewards[0]) {
  const form = new FormData();
  for (const [k, v] of Object.entries(fields)) form.set(k, v);
  return POST(new Request("http://test", { method: "POST", body: form, headers: steward ? { cookie: sessionCookie(steward) } : {} }), {
    params: Promise.resolve({ id: houseIdParam }),
  });
}

describe("POST /api/houses/:id", () => {
  it("lets one steward save the profile with contacts and a photo", async () => {
    const photo = new File([new Uint8Array([1, 2, 3])], "gereja.jpg", { type: "image/jpeg" });
    const res = await post(id, { name: "GKT Tarakan", address: "Jl. Mulawarman 12", about: "Gereja", whatsapp: "0812 3456 7890", instagram: "@gkt", photo }, stewards[1]);
    expect(res.status).toBe(200);
    const { profile } = await res.json();
    expect(profile).toMatchObject({ id, name: "GKT Tarakan", updatedBy: stewards[1], links: { whatsapp: "+6281234567890", instagram: "https://www.instagram.com/gkt" } });
    expect(profile.photo.url).toMatch(new RegExp(`houses/${id}/cover-`));
    expect(profile.stewards).toEqual([...stewards].sort());
  });

  it("keeps the photo on the next save and drops it when asked", async () => {
    const kept = await (await post(id, { name: "GKT Tarakan" })).json();
    expect(kept.profile.photo).not.toBeNull();
    const dropped = await (await post(id, { name: "GKT Tarakan", removePhoto: "1" })).json();
    expect(dropped.profile.photo).toBeNull();
  });

  it("refuses anyone who is not a steward of this house", async () => {
    expect((await post(id, { name: "Ambil alih" }, Keypair.random().publicKey())).status).toBe(403);
    expect((await post(id, { name: "Ambil alih" }, null)).status).toBe(401);
  });

  it("answers 400 for a bad contact and 404 for an unknown house", async () => {
    const bad = await post(id, { name: "GKT Tarakan", maps: "https://evil.example/x" });
    expect(bad.status).toBe(400);
    expect((await bad.json()).error).toMatch(/Location/);
    expect((await post("h0000000000000", { name: "GKT Tarakan" })).status).toBe(404);
    expect((await post("not-a-house", { name: "GKT Tarakan" })).status).toBe(404);
  });
});
