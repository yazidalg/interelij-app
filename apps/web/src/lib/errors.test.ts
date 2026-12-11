import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError, INSUFFICIENT_USDC, NETWORK_ERROR, PASSKEY_CANCELLED, TIMEOUT_ERROR, api, friendlyError } from "./errors";

afterEach(() => vi.unstubAllGlobals());

describe("friendlyError", () => {
  it("keeps server messages", () => {
    expect(friendlyError(new ApiError("You already objected to this stage.", 409))).toBe("You already objected to this stage.");
  });

  it("explains a cancelled passkey prompt", () => {
    const e = Object.assign(new Error("The operation either timed out or was not allowed."), { name: "NotAllowedError" });
    expect(friendlyError(e)).toBe(PASSKEY_CANCELLED);
  });

  it.each([
    ["HostError: Error(Contract, #10)"],
    ["balance is not sufficient to spend: 0 < 10000000"],
    ["resulting balance is not within the allowed range (insufficient)"],
  ])("maps a USDC balance failure (%s)", (msg) => {
    expect(friendlyError(new Error(msg))).toBe(INSUFFICIENT_USDC);
  });

  it("maps a failed fetch to a network error, also when a library rewraps it", () => {
    expect(friendlyError(new TypeError("Failed to fetch"))).toBe(NETWORK_ERROR);
    expect(friendlyError(new Error("Failed to fetch"))).toBe(NETWORK_ERROR);
    expect(friendlyError(new Error("Load failed"))).toBe(NETWORK_ERROR);
  });
});

describe("api", () => {
  it("returns JSON on success and the server's message on failure", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(Response.json({ ok: 1 })).mockResolvedValueOnce(Response.json({ error: "No such stage" }, { status: 404 })));
    expect(await api("/x")).toEqual({ ok: 1 });
    await expect(api("/x")).rejects.toMatchObject({ message: "No such stage", status: 404 });
  });

  it("turns a dropped connection into a network error", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));
    await expect(api("/x")).rejects.toMatchObject({ message: NETWORK_ERROR, status: 0 });
  });

  it("turns a non-JSON gateway timeout into a clear message", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("<html>An error occurred</html>", { status: 504 })));
    await expect(api("/x")).rejects.toMatchObject({ message: TIMEOUT_ERROR });
  });
});
