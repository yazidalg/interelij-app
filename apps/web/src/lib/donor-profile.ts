"use client";

import { useSyncExternalStore } from "react";
import type { Place } from "@/lib/places";

// The donor's optional profile, as in the prototype: kept only in this browser, never sent to our server or the
// chain. It greets the donor, centres the home page on their home town and remembers programs they follow and
// receipt codes they added by hand.

export type DonorProfile = {
  name: string;
  /** Profile photo as a small JPEG data URL (downscaled on this device, never uploaded). */
  photo: string;
  religion: string;
  hometown: Place | null;
  livingIn: string;
  follows: string[];
  codes: string[];
};

const KEY = "ij-donor";
const EVENT = "ij:donor";
const BLANK: DonorProfile = { name: "", photo: "", religion: "", hometown: null, livingIn: "", follows: [], codes: [] };

let cache: { raw: string | null; value: DonorProfile } = { raw: null, value: BLANK };

function read(): DonorProfile {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(KEY);
  } catch {
    return cache.value;
  }
  if (raw === cache.raw) return cache.value;
  let value = BLANK;
  try {
    value = { ...BLANK, ...(JSON.parse(raw ?? "{}") as Partial<DonorProfile>) };
  } catch {
    // corrupt value: start over
  }
  cache = { raw, value };
  return value;
}

export function saveProfile(next: Partial<DonorProfile>) {
  const value = { ...read(), ...next };
  try {
    localStorage.setItem(KEY, JSON.stringify(value));
  } catch {
    cache = { raw: cache.raw, value };
  }
  window.dispatchEvent(new Event(EVENT));
}

export function forgetProfile() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // nothing stored
  }
  cache = { raw: null, value: BLANK };
  window.dispatchEvent(new Event(EVENT));
}

const subscribe = (cb: () => void) => {
  window.addEventListener(EVENT, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(EVENT, cb);
    window.removeEventListener("storage", cb);
  };
};

export const useDonorProfile = () => useSyncExternalStore(subscribe, read, () => BLANK);

/** Reads an image file and downscales it to a square JPEG data URL small enough for localStorage. */
export function readPhoto(file: File, size = 256): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith("image/")) return reject(new Error("type"));
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const side = Math.min(img.width, img.height);
      const c = document.createElement("canvas");
      c.width = c.height = size;
      c.getContext("2d")!.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, size, size);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL("image/jpeg", 0.82));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("read"));
    };
    img.src = url;
  });
}

export const RELIGIONS: [string, string, string][] = [
  ["", "Prefer not to say", "Tidak ingin mengisi"],
  ["islam", "Islam", "Islam"],
  ["kristen", "Protestant Christian", "Kristen"],
  ["katolik", "Catholic", "Katolik"],
  ["hindu", "Hindu", "Hindu"],
  ["buddha", "Buddhist", "Buddha"],
  ["konghucu", "Confucian", "Konghucu"],
  ["yahudi", "Jewish", "Yahudi"],
];

const GREET: Record<string, string> = {
  islam: "Assalamualaikum",
  kristen: "Salam sejahtera",
  katolik: "Salam sejahtera",
  hindu: "Om Swastyastu",
  buddha: "Namo Buddhaya",
  konghucu: "Salam kebajikan",
  yahudi: "Shalom",
};

export const greeting = (p: DonorProfile, hello: string) => `${GREET[p.religion] ?? hello}${p.name ? `, ${p.name}` : ""}`;
