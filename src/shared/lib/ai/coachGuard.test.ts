import { describe, expect, it } from "vitest";
import { checkChatRequest, clampContext, clampHistory, isLocalRequest, safeUpstreamError } from "./coachGuard";

const ok = { remoteAddress: "127.0.0.1", host: "localhost:5173", contentType: "application/json", allowRemote: false };

describe("coach guard", () => {
  it("accepts local same-origin JSON", () => {
    expect(checkChatRequest(ok)).toBeNull();
    expect(checkChatRequest({ ...ok, origin: "http://localhost:5173" })).toBeNull();
    expect(checkChatRequest({ ...ok, remoteAddress: "::1", host: "[::1]:5173", contentType: "application/json; charset=utf-8" })).toBeNull();
  });
  it("rejects non-loopback sockets and non-local hosts (tunnels, LAN)", () => {
    expect(isLocalRequest("192.168.1.5", "localhost:5173")).toBe(false);
    expect(isLocalRequest("127.0.0.1", "abc.trycloudflare.com")).toBe(false);
    expect(isLocalRequest("127.0.0.1", "localhost.evil.com")).toBe(false);
    expect(checkChatRequest({ ...ok, host: "abc.trycloudflare.com" })?.status).toBe(403);
    expect(checkChatRequest({ ...ok, remoteAddress: "10.0.0.2" })?.status).toBe(403);
  });
  it("allows remote only with the explicit flag", () => {
    expect(checkChatRequest({ ...ok, host: "abc.trycloudflare.com", remoteAddress: "10.0.0.2", allowRemote: true })).toBeNull();
  });
  it("requires application/json (CSRF via form posts)", () => {
    expect(checkChatRequest({ ...ok, contentType: "text/plain" })?.status).toBe(415);
    expect(checkChatRequest({ ...ok, contentType: undefined })?.status).toBe(415);
  });
  it("rejects a foreign Origin", () => {
    expect(checkChatRequest({ ...ok, origin: "https://evil.example" })?.status).toBe(403);
    expect(checkChatRequest({ ...ok, origin: "http://localhost:9999" })?.status).toBe(403);
  });
  it("caps history and context", () => {
    const h = clampHistory(Array.from({ length: 20 }, (_, i) => ({ role: "user", text: `m${i}` })));
    expect(h).toHaveLength(8);
    expect((h[7] as { text: string }).text).toBe("m19");
    expect(clampHistory("x")).toEqual([]);
    expect(clampContext({ a: 1 })).toEqual({ a: 1 });
    expect(clampContext({ big: "x".repeat(200_000) })).toEqual({ note: "Context omitted: too large." });
  });
  it("redacts upstream messages that look like keys", () => {
    expect(safeUpstreamError("OpenAI", 401, "Incorrect API key provided: sk-abcdefghijklmnop")).toBe("OpenAI request failed (HTTP 401).");
    expect(safeUpstreamError("Anthropic", 401, "bad Bearer abc123")).toBe("Anthropic request failed (HTTP 401).");
    expect(safeUpstreamError("Gemini", 400, "API key AIzaSyA1234567890abcdef invalid")).toBe("Gemini request failed (HTTP 400).");
    expect(safeUpstreamError("OpenAI", 429, "Rate limit reached")).toBe("OpenAI request failed (HTTP 429): Rate limit reached");
    expect(safeUpstreamError("OpenAI", undefined, "OpenAI request timed out.")).toBe("OpenAI request timed out.");
  });
});
