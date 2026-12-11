import "server-only";
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";
import { optionalEnv } from "./env";

// Invoice storage: Supabase Storage (public bucket) when configured, else apps/web/.data/invoices for dev.

export const INVOICE_TYPES: Record<string, string> = { "application/pdf": "pdf", "image/png": "png", "image/jpeg": "jpg" };
export const MAX_INVOICE_BYTES = 5 * 1024 * 1024;
const LOCAL_DIR = () => path.join(process.cwd(), ".data", "invoices");
export const LOCAL_NAME_RE = /^[a-z0-9]{1,32}$|^stage\d-[0-9a-f]{16}\.(pdf|png|jpg)$/;

export type StoredInvoice = { url: string; name: string; contentType: string; sha256: string };

export async function saveInvoice(programId: string, stage: number, file: File): Promise<StoredInvoice> {
  const ext = INVOICE_TYPES[file.type];
  if (!ext) throw new RangeError("Invoice must be a PDF, PNG or JPEG");
  if (file.size > MAX_INVOICE_BYTES) throw new RangeError("Invoice must be 5 MB or smaller");
  const body = Buffer.from(await file.arrayBuffer());
  const sha256 = createHash("sha256").update(body).digest("hex");
  const fileName = `stage${stage}-${sha256.slice(0, 16)}.${ext}`;
  const meta = { name: file.name.slice(0, 200), contentType: file.type, sha256 };

  const url = optionalEnv("NEXT_PUBLIC_SUPABASE_URL");
  const key = optionalEnv("SUPABASE_SERVICE_ROLE_KEY");
  if (url && key) {
    const bucket = optionalEnv("SUPABASE_INVOICE_BUCKET") ?? "invoices";
    const storage = createClient(url, key, { auth: { persistSession: false } }).storage.from(bucket);
    const { error } = await storage.upload(`${programId}/${fileName}`, body, { contentType: file.type, upsert: true });
    if (error) throw new Error(`Supabase upload: ${error.message}`);
    return { url: storage.getPublicUrl(`${programId}/${fileName}`).data.publicUrl, ...meta };
  }
  const dir = path.join(LOCAL_DIR(), programId);
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, fileName), body);
  return { url: `/api/invoices/${programId}/${fileName}`, ...meta };
}

/** Reads a locally stored invoice (dev fallback only). Names are validated by the caller. */
export async function readLocalInvoice(programId: string, fileName: string): Promise<Buffer | null> {
  try {
    return await readFile(path.join(LOCAL_DIR(), programId, fileName));
  } catch {
    return null;
  }
}
