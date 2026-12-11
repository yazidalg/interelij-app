import { INVOICE_TYPES, LOCAL_NAME_RE, readLocalInvoice } from "@/lib/server/files";

// Serves invoices from the local dev store. With Supabase configured, invoice URLs point at Storage instead.
export async function GET(_req: Request, ctx: RouteContext<"/api/invoices/[program]/[file]">) {
  const { program, file } = await ctx.params;
  if (!LOCAL_NAME_RE.test(program) || !LOCAL_NAME_RE.test(file)) return new Response("Not found", { status: 404 });
  const body = await readLocalInvoice(program, file);
  if (!body) return new Response("Not found", { status: 404 });
  const ext = file.split(".").pop();
  const type = Object.keys(INVOICE_TYPES).find((t) => INVOICE_TYPES[t] === ext) ?? "application/octet-stream";
  return new Response(new Uint8Array(body), { headers: { "content-type": type, "cache-control": "public, max-age=31536000, immutable" } });
}
