"use client";

import { createAvatar } from "@dicebear/core";
import * as notionists from "@dicebear/notionists";
import { useMemo } from "react";

// A face for a steward, drawn here from their Stellar address with DiceBear's "Notionists" style (art by Zoish,
// CC0 1.0; library MIT). The same address always draws the same face, nothing is fetched, and it is never a real
// photo: the app keeps steward addresses, not names or pictures.

const BACKGROUNDS = ["dcebe8", "e3ece4", "dde7f0", "ece6dc"];

export function StewardAvatar({ address, size = 40, className = "" }: { address: string; size?: number; className?: string }) {
  const src = useMemo(
    () => createAvatar(notionists, { seed: address, size: size * 2, radius: 50, backgroundColor: BACKGROUNDS }).toDataUri(),
    [address, size],
  );
  return (
    // eslint-disable-next-line @next/next/no-img-element -- a local SVG data URL, nothing to optimise
    <img src={src} width={size} height={size} alt="" aria-hidden="true" className={`steward-ava ${className}`} style={{ width: size, height: size }} />
  );
}
