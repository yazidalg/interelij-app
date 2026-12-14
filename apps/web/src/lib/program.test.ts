import { Keypair } from "@stellar/stellar-sdk";
import { describe, expect, it } from "vitest";
import { createProgramSchema, houseConflict } from "./program";

const board = ["GA", "GB", "GC"];
const existing = [{ name: "Masjid Al-Ikhlas", worshipType: "mosque" as const, country: "ID" as const, city: "Bandung", stewards: board }];

describe("houseConflict", () => {
  it("lets a board add programs for its own house", () => {
    expect(houseConflict({ worshipType: "mosque", country: "ID", city: " bandung ", stewards: board }, existing)).toBeNull();
    // Input without a country is Indonesian, like rows from before the ASEAN migration.
    expect(houseConflict({ worshipType: "mosque", city: "Bandung", stewards: board }, existing)).toBeNull();
  });

  it("treats the same faith and town name in another country as another house", () => {
    expect(houseConflict({ worshipType: "mosque", country: "MY", city: "Bandung", stewards: board }, existing)).toContain(
      "already serves another house of worship (Masjid Al-Ikhlas)",
    );
  });
});

describe("createProgramSchema", () => {
  const stewards = [0, 1, 2].map(() => Keypair.random().publicKey());
  const base = {
    name: "Surau roof", worshipType: "mosque", city: "Kuala Lumpur", description: "Fix the leaking roof.",
    preset: "collective-2-of-3", stewards, creator: stewards[0],
  };
  it("defaults to Indonesia and adds stages up in cents", () => {
    const myr = createProgramSchema.parse({ ...base, country: "MY", targetFiat: 0.3, stages: [{ title: "One", amountFiat: 0.1 }, { title: "Two", amountFiat: 0.2 }] });
    expect(myr.country).toBe("MY");
    const idr = createProgramSchema.parse({ ...base, targetFiat: 3, stages: [{ title: "One", amountFiat: 1 }, { title: "Two", amountFiat: 2 }] });
    expect(idr.country).toBe("ID");
    const off = createProgramSchema.safeParse({ ...base, targetFiat: 3, stages: [{ title: "One", amountFiat: 1 }, { title: "Two", amountFiat: 1 }] });
    expect(off.error?.issues.map((i) => i.message)).toContain("Stage amounts must add up to the target");
  });
});

