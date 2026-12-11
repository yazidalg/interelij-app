// Receipt codes like IJ-7K3F: 4 chars from an alphabet without look-alikes (no 0/O, 1/I/L, U).
const ALPHABET = "23456789ABCDEFGHJKMNPQRSTVWXYZ";

export const RECEIPT_RE = new RegExp(`^IJ-[${ALPHABET}]{4}$`);

export function newReceiptCode(random: (n: number) => Uint8Array = (n) => crypto.getRandomValues(new Uint8Array(n))): string {
  // Rejection sampling keeps the distribution uniform.
  const out: string[] = [];
  while (out.length < 4) {
    for (const b of random(8)) {
      if (b < 240 && out.length < 4) out.push(ALPHABET[b % ALPHABET.length]);
    }
  }
  return `IJ-${out.join("")}`;
}

/** Accepts what people type (`7k3f`, `ij 7k3f`, `IJ7K3F`) and returns `IJ-7K3F`, or null if it cannot be a code. */
export function normalizeReceiptCode(input: string): string | null {
  const s = input.toUpperCase().replace(/[\s-]/g, "");
  const body = s.startsWith("IJ") && s.length === 6 ? s.slice(2) : s;
  const code = `IJ-${body}`;
  return RECEIPT_RE.test(code) ? code : null;
}
