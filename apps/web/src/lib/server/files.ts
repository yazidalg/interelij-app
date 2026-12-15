import "server-only";
import { createHash } from "node:crypto";
import { isTestEnv, optionalEnv } from "./env";
import { supabaseAdmin } from "./store";

// Invoices live in Supabase Storage (public bucket "invoices", see supabase/migrations). Tests get a stub URL.

export const INVOICE_TYPES: Record<string, string> = { "application/pdf": "pdf", "image/png": "png", "image/jpeg": "jpg" };
export const MAX_INVOICE_BYTES = 5 * 1024 * 1024;

export type StoredInvoice = { url: string; name: string; contentType: string; sha256: string };

export const PHOTO_TYPES: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" };

/** A report file: the paid receipt (PDF or image) or a photo of the work (image), stored like invoices. */
export async function saveReportFile(programId: string, stage: number, kind: "receipt" | "photo", file: File): Promise<StoredInvoice> {
  const types = kind === "receipt" ? { ...INVOICE_TYPES, "image/webp": "webp" } : PHOTO_TYPES;
  const ext = types[file.type];
  if (!ext) throw new RangeError(kind === "receipt" ? "A paid receipt must be a PDF, PNG, JPEG or WebP" : "Work photos must be PNG, JPEG or WebP");
  if (file.size > MAX_INVOICE_BYTES) throw new RangeError("Each file must be 5 MB or smaller");
  const body = Buffer.from(await file.arrayBuffer());
  const sha256 = createHash("sha256").update(body).digest("hex");
  const objectPath = `${programId}/report-stage${stage}-${kind}-${sha256.slice(0, 16)}.${ext}`;
  const meta = { name: file.name.slice(0, 200), contentType: file.type, sha256 };
  const db = supabaseAdmin();
  if (!db) {
    if (isTestEnv()) return { url: `https://storage.test/invoices/${objectPath}`, ...meta };
    throw new Error("Supabase is not configured: reports need Supabase Storage");
  }
  const storage = db.storage.from(optionalEnv("SUPABASE_INVOICE_BUCKET") ?? "invoices");
  const { error } = await storage.upload(objectPath, body, { contentType: file.type, upsert: true });
  if (error) throw new Error(`Supabase upload: ${error.message}`);
  return { url: storage.getPublicUrl(objectPath).data.publicUrl, ...meta };
}

/** A house of worship's cover photo, stored with the invoices under houses/<id>/. */
export async function saveHousePhoto(houseId: string, file: File): Promise<StoredInvoice> {
  const ext = PHOTO_TYPES[file.type];
  if (!ext) throw new RangeError("The photo must be PNG, JPEG or WebP");
  if (file.size > MAX_INVOICE_BYTES) throw new RangeError("The photo must be 5 MB or smaller");
  const body = Buffer.from(await file.arrayBuffer());
  const sha256 = createHash("sha256").update(body).digest("hex");
  const objectPath = `houses/${houseId}/cover-${sha256.slice(0, 16)}.${ext}`;
  const meta = { name: file.name.slice(0, 200), contentType: file.type, sha256 };
  const db = supabaseAdmin();
  if (!db) {
    if (isTestEnv()) return { url: `https://storage.test/invoices/${objectPath}`, ...meta };
    throw new Error("Supabase is not configured: photos need Supabase Storage");
  }
  const storage = db.storage.from(optionalEnv("SUPABASE_INVOICE_BUCKET") ?? "invoices");
  const { error } = await storage.upload(objectPath, body, { contentType: file.type, upsert: true });
  if (error) throw new Error(`Supabase upload: ${error.message}`);
  return { url: storage.getPublicUrl(objectPath).data.publicUrl, ...meta };
}

export async function saveInvoice(programId: string, stage: number, file: File): Promise<StoredInvoice> {
  const ext = INVOICE_TYPES[file.type];
  if (!ext) throw new RangeError("Invoice must be a PDF, PNG or JPEG");
  if (file.size > MAX_INVOICE_BYTES) throw new RangeError("Invoice must be 5 MB or smaller");
  const body = Buffer.from(await file.arrayBuffer());
  const sha256 = createHash("sha256").update(body).digest("hex");
  // Content-addressed name: re-uploading the same file is idempotent, and the URL itself commits to the bytes.
  const objectPath = `${programId}/stage${stage}-${sha256.slice(0, 16)}.${ext}`;
  const meta = { name: file.name.slice(0, 200), contentType: file.type, sha256 };

  const db = supabaseAdmin();
  if (!db) {
    if (isTestEnv()) return { url: `https://storage.test/invoices/${objectPath}`, ...meta };
    throw new Error("Supabase is not configured: invoices need Supabase Storage");
  }
  const storage = db.storage.from(optionalEnv("SUPABASE_INVOICE_BUCKET") ?? "invoices");
  const { error } = await storage.upload(objectPath, body, { contentType: file.type, upsert: true });
  if (error) throw new Error(`Supabase upload: ${error.message}`);
  return { url: storage.getPublicUrl(objectPath).data.publicUrl, ...meta };
}
