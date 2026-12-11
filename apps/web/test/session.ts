import { createSessionCookie } from "@/lib/server/auth";

/** `cookie` header value for a signed-in steward, as the browser would send it. */
export const sessionCookie = (address: string) => createSessionCookie(address).split(";")[0];
