import { AsyncLocalStorage } from "node:async_hooks";
import { COMMAND_NAMES, type CommandName } from "../shared/i18n/types";

/** Callback data prefixes of the bot (the part before the first ":"). Any other prefix is logged as "other". */
export const CALLBACK_PREFIXES = ["chk", "dm", "lg", "ls", "pro", "st"] as const;
type CallbackPrefix = (typeof CALLBACK_PREFIXES)[number];

/**
 * The fixed set of handler names. Every value is built from code constants: a command outside COMMAND_NAMES and a
 * callback prefix outside CALLBACK_PREFIXES become "cmd:other" / "cb:other", so user text never reaches a log line.
 */
export type Handler =
  | `cmd:${CommandName}`
  | "cmd:other"
  | `cb:${CallbackPrefix}`
  | "cb:other"
  | "inline"
  | "guest"
  | "payment"
  | "text"
  | "update"
  | "scheduled"
  | "app_api";

/** Ids of the update being handled. A field is absent (not null) when the update has no such id. */
export interface LogContext {
  update_id?: number;
  user_id?: number;
  chat_id?: number;
  handler?: Handler;
}

const als = new AsyncLocalStorage<LogContext>();

/**
 * Runs fn with its own context object (one per update or job). The object is mutable: fn sets the ids and the
 * handler once they are known. Two runs never see each other's object, also when they interleave.
 */
export function withLogContext<T>(fn: (store: LogContext) => T, initial: LogContext = {}): T {
  const store: LogContext = { ...initial };
  return als.run(store, () => fn(store));
}

/** Context fields of the current run; an empty object outside any run. */
export function currentLogContext(): LogContext {
  return als.getStore() ?? {};
}

/** Runs fn with no context: shared work (the metrics flush) belongs to no single update, so its logs carry none. */
export function withoutLogContext<T>(fn: () => T): T {
  return als.exit(fn);
}

function chatIdOf(u: Record<string, unknown>): number | undefined {
  const direct = [
    "message",
    "edited_message",
    "channel_post",
    "edited_channel_post",
    "my_chat_member",
    "chat_member",
    "chat_join_request",
  ];
  for (const k of direct) {
    const id = (u[k] as { chat?: { id?: unknown } } | undefined)?.chat?.id;
    if (typeof id === "number") return id;
  }
  const fromButton = (u.callback_query as { message?: { chat?: { id?: unknown } } } | undefined)?.message?.chat?.id;
  return typeof fromButton === "number" ? fromButton : undefined;
}

/** Name of the bot command at the start of the text ("/start@bot" -> "start"), or undefined. */
function commandOf(text: string, entities: unknown): string | undefined {
  if (!Array.isArray(entities)) return undefined;
  const first = entities.find(
    (e): e is { type: unknown; offset: unknown; length: number } =>
      typeof e === "object" &&
      e !== null &&
      (e as { type?: unknown }).type === "bot_command" &&
      (e as { offset?: unknown }).offset === 0,
  );
  return first ? text.slice(1, first.length).split("@")[0] : undefined;
}

/** The route of an update, from its shape and the fixed name lists. */
export function handlerOf(u: Record<string, unknown>): Handler {
  if (u.inline_query !== undefined) return "inline";
  if (u.guest_message !== undefined) return "guest";
  if (u.pre_checkout_query !== undefined) return "payment";
  const cb = u.callback_query as { data?: unknown } | undefined;
  if (cb) {
    const prefix = typeof cb.data === "string" ? cb.data.split(":")[0] : "";
    return (CALLBACK_PREFIXES as readonly string[]).includes(prefix) ? `cb:${prefix as CallbackPrefix}` : "cb:other";
  }
  const msg = (u.message ?? u.edited_message) as
    { text?: unknown; entities?: unknown; successful_payment?: unknown } | undefined;
  if (msg?.successful_payment !== undefined) return "payment";
  if (typeof msg?.text === "string") {
    const cmd = commandOf(msg.text, msg.entities);
    if (cmd === undefined) return "text";
    return (COMMAND_NAMES as readonly string[]).includes(cmd) ? `cmd:${cmd as CommandName}` : "cmd:other";
  }
  return "update";
}

/** Sets the ids and the handler of an update on the run's context. Only ids that exist are set. */
export function setUpdateContext(store: LogContext, u: Record<string, unknown>, userId?: number): void {
  if (typeof u.update_id === "number") store.update_id = u.update_id;
  if (userId !== undefined) store.user_id = userId;
  const chat = chatIdOf(u);
  if (chat !== undefined) store.chat_id = chat;
  store.handler = handlerOf(u);
}
