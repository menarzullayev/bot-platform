import { afterEach, describe, expect, it, vi } from "vitest";
import worker from "../../src/runtime";
import type { Env } from "../../src/infrastructure/env";
import { ADMIN_TOKEN, FakeCtx } from "../p5-helpers";
import { TEST_KEY } from "../helpers";

const DSN = "https://publickey123@o1.ingest.sentry.io/4511111";
const ENVELOPE_URL = "https://o1.ingest.sentry.io/api/4511111/envelope/";

// A database that fails on every statement: the card route turns that into a 500 and must report it.
const brokenDb = {
  prepare(): never {
    throw new Error("db unavailable");
  },
};

function envWith(extra: Partial<Env>): Env {
  return {
    DB: brokenDb as unknown as Env["DB"],
    TOKEN_KEY: TEST_KEY,
    ADMIN_TOKEN,
    PUBLIC_BASE_URL: "https://example.test",
    APP_ENV: "production",
    INITDATA_MAX_AGE_S: "3600",
    ...extra,
  } as Env;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("runtime error reporting", () => {
  it("reports a failing card request to Sentry when SENTRY_DSN is set", async () => {
    const fetchSpy = vi.fn(async () => new Response("", { status: 200 }));
    vi.stubGlobal("fetch", fetchSpy);
    const ctx = new FakeCtx();
    const res = await worker.fetch(
      new Request("https://example.test/card/AAAAAAAAAAAAAAAAAAAAAA.png"),
      envWith({ SENTRY_DSN: DSN }),
      ctx as unknown as ExecutionContext,
    );
    expect(res.status).toBe(500);
    await ctx.settle();
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const [url, init] = fetchSpy.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(ENVELOPE_URL);
    expect(String(init.body)).toContain('"component":"card"');
  });

  it("sends nothing for the same failure when no DSN is configured", async () => {
    const fetchSpy = vi.fn(async () => new Response("", { status: 200 }));
    vi.stubGlobal("fetch", fetchSpy);
    const ctx = new FakeCtx();
    const res = await worker.fetch(
      new Request("https://example.test/card/AAAAAAAAAAAAAAAAAAAAAA.png"),
      envWith({}),
      ctx as unknown as ExecutionContext,
    );
    expect(res.status).toBe(500);
    await ctx.settle();
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
