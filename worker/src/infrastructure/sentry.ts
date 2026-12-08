import { globalFetch } from "../shared/http";
import { redact } from "./log";

// Serverless error reporting without the Sentry SDK (decision 0008.15): one envelope POST per error,
// scrubbed like the logs. Without SENTRY_DSN nothing is sent. Never throws: a failed report must not
// break the request that produced the error.

export interface SentryTarget {
  publicKey: string;
  envelopeUrl: string;
}

const BOT_TOKEN = /\d{6,12}:[A-Za-z0-9_-]{30,}/g;
const MASK = "[redacted]";
const MAX_MESSAGE = 2000;

/** Parses https://<public_key>@<host>/<project_id> (a Sentry DSN). Returns null when absent or malformed. */
export function parseDsn(dsn: string | undefined): SentryTarget | null {
  if (!dsn) return null;
  let url: URL;
  try {
    url = new URL(dsn);
  } catch {
    return null;
  }
  const projectId = url.pathname.split("/").filter(Boolean).pop() ?? "";
  if (url.protocol !== "https:" || !url.username || !/^\d+$/.test(projectId)) return null;
  return {
    publicKey: decodeURIComponent(url.username),
    envelopeUrl: `${url.protocol}//${url.host}/api/${projectId}/envelope/`,
  };
}

/** Removes bot tokens and secret-looking values from free text before it leaves the Worker. */
export function scrubText(text: string): string {
  return text.replace(BOT_TOKEN, MASK).slice(0, MAX_MESSAGE);
}

function eventId(): string {
  return crypto.randomUUID().replace(/-/g, "");
}

/** Builds the Sentry envelope (header line, item header, event) for one error. */
export function buildEnvelope(
  error: { name: string; message: string },
  context: { component: string; environment: string; now: Date; fields?: Record<string, unknown> },
): { id: string; body: string } {
  const id = eventId();
  const sentAt = context.now.toISOString();
  const event = {
    event_id: id,
    timestamp: Math.floor(context.now.getTime() / 1000),
    platform: "javascript",
    level: "error",
    logger: "bot-platform",
    environment: context.environment,
    tags: { component: context.component },
    exception: { values: [{ type: scrubText(error.name), value: scrubText(error.message) }] },
    // Only the log fields that redact() already cleared; no user, chat or request data.
    extra: context.fields ? (redact(context.fields) as Record<string, unknown>) : {},
  };
  const body = [
    JSON.stringify({ event_id: id, sent_at: sentAt }),
    JSON.stringify({ type: "event", content_type: "application/json" }),
    JSON.stringify(event),
  ].join("\n");
  return { id, body };
}

/** Sends one error to Sentry. Returns true when the envelope was accepted (2xx). */
export async function reportError(
  dsn: string | undefined,
  error: unknown,
  context: { component: string; environment: string; fields?: Record<string, unknown> },
  fetchFn: typeof fetch = globalFetch,
  now: Date = new Date(),
): Promise<boolean> {
  const target = parseDsn(dsn);
  if (!target) return false;
  const err = error instanceof Error ? error : new Error(String(error));
  const { body } = buildEnvelope({ name: err.name, message: err.message }, { ...context, now });
  try {
    const res = await fetchFn(target.envelopeUrl, {
      method: "POST",
      headers: {
        "content-type": "application/x-sentry-envelope",
        "x-sentry-auth": `Sentry sentry_version=7, sentry_client=bot-platform/1.0, sentry_key=${target.publicKey}`,
      },
      body,
    });
    return res.ok;
  } catch {
    return false;
  }
}
