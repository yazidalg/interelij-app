"use client";

import { createAvatar } from "@dicebear/core";
import * as notionists from "@dicebear/notionists";
import { useMemo } from "react";

// The app's steward face (apps/web StewardAvatar): DiceBear "Notionists" (art by Zoish, CC0 1.0; library MIT) on the
// same four backgrounds. Here a seed plus a few chosen features draw example stewards; nobody real is pictured.

const BACKGROUNDS = ["dcebe8", "e3ece4", "dde7f0", "ece6dc"];
// smiles only, so no example steward looks startled or cross
const FRIENDLY_LIPS = ["variant03", "variant05", "variant22", "variant25"];

export type Look = {
  hair?: string; // a Notionists hair variant; omit for a shaved head
  beard?: string;
  glasses?: string;
  body?: string;
  bg?: number; // index into BACKGROUNDS
};

export function StewardFace({ seed, look, size = 56, className = "" }: { seed: string; look: Look; size?: number; className?: string }) {
  const src = useMemo(
    () =>
      createAvatar(notionists, {
        seed,
        size: size * 2,
        radius: 50,
        backgroundColor: [BACKGROUNDS[(look.bg ?? 0) % BACKGROUNDS.length]],
        hair: (look.hair ? [look.hair] : []) as never,
        beard: (look.beard ? [look.beard] : undefined) as never,
        beardProbability: look.beard ? 100 : 0,
        glasses: (look.glasses ? [look.glasses] : undefined) as never,
        glassesProbability: look.glasses ? 100 : 0,
        body: (look.body ? [look.body] : undefined) as never,
        lips: FRIENDLY_LIPS as never,
        gestureProbability: 0,
        bodyIconProbability: 0,
      }).toDataUri(),
    [seed, look, size],
  );
  return (
    // eslint-disable-next-line @next/next/no-img-element -- a local SVG data URL, nothing to optimise
    <img src={src} width={size} height={size} alt="" aria-hidden="true" className={className} style={{ width: size, height: size }} />
  );
}
