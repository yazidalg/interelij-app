import { sessionAddress } from "@/lib/server/auth";

export async function GET(request: Request) {
  return Response.json({ address: sessionAddress(request) });
}
