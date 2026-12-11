// User-facing error messages for client actions. Server routes already return readable `error` strings;
// this covers what happens before or around them: the network, timeouts, wallets and passkeys.

export class ApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

export const NETWORK_ERROR = "Network error: could not reach intereliJ. Check your connection and try again.";
export const TIMEOUT_ERROR = "The server took too long to answer. Stellar may be busy: wait a moment and try again.";
export const INSUFFICIENT_USDC = "Not enough USDC in your wallet for this amount. Get test USDC or lower the amount.";
export const PASSKEY_CANCELLED = "The passkey prompt was cancelled or timed out. Try again and confirm with your device.";

/** fetch + JSON with readable errors. Throws ApiError with the server's message, or a network/timeout message. */
export async function api<T = Record<string, unknown>>(url: string, init: RequestInit = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, init);
  } catch {
    throw new ApiError(NETWORK_ERROR, 0);
  }
  const json = await res.json().catch(() => null);
  if (!json) throw new ApiError(res.status === 504 || res.status === 502 ? TIMEOUT_ERROR : `Unexpected server response (${res.status}). Try again.`, res.status);
  if (!res.ok) throw new ApiError(String(json.error ?? `Request failed (${res.status})`), res.status);
  return json as T;
}

export const postJson = <T = Record<string, unknown>>(url: string, body?: unknown) =>
  api<T>(url, { method: "POST", body: body === undefined ? undefined : JSON.stringify(body) });

/** Turns anything thrown in a client action into one sentence for the user. */
export function friendlyError(e: unknown): string {
  if (e instanceof ApiError) return e.message;
  const name = e instanceof Error ? e.name : "";
  const msg = e instanceof Error ? e.message : String(e);
  if (name === "NotAllowedError" || name === "AbortError" || /not allowed|timed out or was not allowed|ceremony/i.test(msg)) return PASSKEY_CANCELLED;
  // Browsers say "Failed to fetch" / "Load failed"; libraries (e.g. the passkey kit) often rewrap it as a plain Error.
  if (/^(failed to fetch|load failed|networkerror)/i.test(msg) || (e instanceof TypeError && /fetch|network/i.test(msg))) return NETWORK_ERROR;
  // Stellar Asset Contract: balance errors surface as Error(Contract, #10) or "insufficient balance" text.
  if (/insufficient|balance is not sufficient|Error\(Contract, #10\)|underfunded/i.test(msg)) return INSUFFICIENT_USDC;
  return msg || "Something went wrong. Try again.";
}
