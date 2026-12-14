"use client";

import { decodeNote, encodeNote, type DepositNote } from "@/lib/zk";

// Deposit secrets kept on this device for convenience. The backup string the donor saves is the source of
// truth: storage can be cleared, and the secret is never sent to our server.
const KEY = "interelij:notes";

type Stored = { note: string; receiptCode: string | null };

function read(): Stored[] {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "[]");
  } catch {
    return [];
  }
}

function write(list: Stored[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    // Private mode or blocked storage: the on-screen backup still works.
  }
}

export function saveNote(note: DepositNote, receiptCode: string | null = null) {
  const s = encodeNote(note);
  write([...read().filter((x) => x.note !== s), { note: s, receiptCode }]);
}

export function notesForProgram(programId: string): { note: DepositNote; receiptCode: string | null }[] {
  return read()
    .map((x) => ({ note: decodeNote(x.note), receiptCode: x.receiptCode }))
    .filter((x): x is { note: DepositNote; receiptCode: string | null } => x.note?.programId === programId);
}

/** Receipt codes of donations made on this device (newest last). */
export function storedReceiptCodes(): string[] {
  return read()
    .map((x) => x.receiptCode)
    .filter((c): c is string => !!c);
}
