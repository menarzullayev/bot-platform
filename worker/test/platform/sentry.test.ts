import { describe, expect, it, vi } from "vitest";
import { buildEnvelope, parseDsn, reportError, scrubText } from "../../src/infrastructure/sentry";

const DSN = "https://publickey123@o1.ingest.sentry.io/4511111";
const NOW = new Date("2026-12-09T10:00:00.000Z");
const TOKEN = "123456789:AAFabcdefghijklmnopqrstuvwxyz_ABCDE";

describe("parseDsn", () => {
  it("returns the public key and the envelope URL of a valid DSN", () => {
    expect(parseDsn(DSN)).toEqual({
      publicKey: "publickey123",
      envelopeUrl: "https://o1.ingest.sentry.io/api/4511111/envelope/",
    });
  });

  it("is null when the DSN is absent", () => {
    expect(parseDsn(undefined)).toBeNull();
    expect(parseDsn("")).toBeNull();
  });

  it("rejects malformed, non-https and keyless DSNs", () => {
    expect(parseDsn("not a url")).toBeNull();
    expect(parseDsn("http://publickey123@o1.ingest.sentry.io/4511111")).toBeNull();
    expect(parseDsn("https://o1.ingest.sentry.io/4511111")).toBeNull();
    expect(parseDsn("https://publickey123@o1.ingest.sentry.io/not-a-number")).toBeNull();
  });
});

describe("scrubText", () => {
  it("masks bot tokens inside free text", () => {
    expect(scrubText(`failed for ${TOKEN} today`)).toBe("failed for [redacted] today");
  });

  it("caps long messages", () => {
    expect(scrubText("x".repeat(5000))).toHaveLength(2000);
  });
});

describe("buildEnvelope", () => {
  it("writes header, item header and event, with the token masked and no user data", () => {
    const { id, body } = buildEnvelope(
      { name: "Error", message: `boom ${TOKEN}` },
      { component: "admin", environment: "production", now: NOW, fields: { chatId: 42, token: TOKEN } },
    );
    const [envelopeHeader, itemHeader, event] = body.split("\n");
    expect(JSON.parse(envelopeHeader!)).toEqual({ event_id: id, sent_at: NOW.toISOString() });
    expect(JSON.parse(itemHeader!)).toEqual({ type: "event", content_type: "application/json" });
    const parsed = JSON.parse(event!) as Record<string, unknown>;
    expect(parsed.event_id).toBe(id);
    expect(id).toMatch(/^[0-9a-f]{32}$/);
    expect(parsed.level).toBe("error");
    expect(parsed.tags).toEqual({ component: "admin" });
    expect(parsed.exception).toEqual({ values: [{ type: "Error", value: "boom [redacted]" }] });
    expect(body).not.toContain(TOKEN);
    expect(parsed.user).toBeUndefined();
    expect(parsed.request).toBeUndefined();
  });
});

describe("reportError", () => {
  it("posts the envelope to the DSN's endpoint with the Sentry auth header", async () => {
    const fetchFn = vi.fn(async () => new Response("", { status: 200 }));
    const ok = await reportError(DSN, new TypeError("bad"), { component: "card", environment: "production" }, fetchFn);
    expect(ok).toBe(true);
    expect(fetchFn).toHaveBeenCalledTimes(1);
    const [url, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://o1.ingest.sentry.io/api/4511111/envelope/");
    expect(init.method).toBe("POST");
    expect(init.headers).toMatchObject({
      "content-type": "application/x-sentry-envelope",
      "x-sentry-auth": expect.stringContaining("sentry_key=publickey123") as unknown as string,
    });
    expect(String(init.body)).toContain('"type":"TypeError"');
  });

  it("sends nothing when no DSN is configured", async () => {
    const fetchFn = vi.fn(async () => new Response("", { status: 200 }));
    expect(await reportError(undefined, new Error("x"), { component: "c", environment: "e" }, fetchFn)).toBe(false);
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it("returns false on a rejected status and on a network failure, never throws", async () => {
    const rejected = vi.fn(async () => new Response("", { status: 429 }));
    expect(await reportError(DSN, new Error("x"), { component: "c", environment: "e" }, rejected)).toBe(false);
    const down = vi.fn(async (): Promise<Response> => {
      throw new Error("network down");
    });
    expect(await reportError(DSN, new Error("x"), { component: "c", environment: "e" }, down)).toBe(false);
  });

  it("wraps non-Error values in an Error before sending", async () => {
    const fetchFn = vi.fn(async () => new Response("", { status: 200 }));
    await reportError(DSN, "plain string", { component: "c", environment: "e" }, fetchFn);
    const [, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit];
    expect(String(init.body)).toContain('"value":"plain string"');
  });
});
