import { afterEach, describe, expect, it } from "vitest";
import { log, setLogSink } from "../src/infrastructure/log";
import { handlerOf, setUpdateContext, withLogContext, withoutLogContext } from "../src/infrastructure/log-context";
import { handleWebhook } from "../src/presentation/http/webhook";
import { FakeDb, chkUpdate, makeEnv, post, recorder, seedBot, startUpdate } from "./helpers";

type Line = Record<string, unknown>;
let lines: Line[] = [];
const capture = () => {
  lines = [];
  setLogSink((_level, line) => {
    lines.push(JSON.parse(line) as Line);
  });
};
const tick = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

afterEach(() => setLogSink(null));

describe("log context: runs do not mix", () => {
  it("two interleaved updates keep their own ids, also in work that outlives the handler (waitUntil)", async () => {
    capture();
    const handle = (id: number, delay: number) =>
      withLogContext(async (store) => {
        store.update_id = id;
        store.handler = "text";
        const later = tick(delay).then(() => log("info", "later", {})); // work handed to ctx.waitUntil
        await tick(delay / 2);
        log("info", "middle", {});
        await later;
      });
    await Promise.all([handle(1, 12), handle(2, 4)]);
    const later = lines.filter((l) => l.msg === "later").map((l) => l.update_id);
    const middle = lines.filter((l) => l.msg === "middle").map((l) => l.update_id);
    expect(later.sort()).toEqual([1, 2]);
    expect(middle.sort()).toEqual([1, 2]);
    for (const l of lines) expect(l.handler).toBe("text");
  });

  it("work outside any run (the shared metrics flush) carries no ids", () => {
    capture();
    withoutLogContext(() => log("info", "shared flush", {}));
    log("info", "plain", {});
    expect(lines.map((l) => ({ msg: l.msg, hasIds: "update_id" in l || "handler" in l }))).toEqual([
      { msg: "shared flush", hasIds: false },
      { msg: "plain", hasIds: false },
    ]);
  });

  it("an id that the update does not have stays absent, never null", () => {
    withLogContext((store) => {
      setUpdateContext(store, { update_id: 7, inline_query: { id: "q", from: { id: 5 }, query: "2+2" } }, 5);
      expect(store).toEqual({ update_id: 7, user_id: 5, handler: "inline" });
      expect(Object.values(store).includes(null)).toBe(false);
    });
  });
});

describe("handler names come from code, never from user text", () => {
  const msg = (text: string, entities?: unknown) => ({ message: { chat: { id: 1 }, from: { id: 1 }, text, entities } });
  const cmd = (text: string) => msg(text, [{ type: "bot_command", offset: 0, length: text.split(" ")[0].length }]);

  it.each([
    ["known command", cmd("/start"), "cmd:start"],
    ["command with bot name", cmd("/help@tezcalc_bot"), "cmd:help"],
    ["unknown command with user text", cmd("/evil_secret_12345 abc"), "cmd:other"],
    ["plain text with a token shape", msg("12345:AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA"), "text"],
    ["known callback prefix", { callback_query: { data: "st:s:bold", from: { id: 1 } } }, "cb:st"],
    ["callback with a bare prefix", { callback_query: { data: "chk", from: { id: 1 } } }, "cb:chk"],
    ["unknown callback prefix", { callback_query: { data: "hack:DELETE_ALL", from: { id: 1 } } }, "cb:other"],
    ["inline query", { inline_query: { id: "q", from: { id: 1 }, query: "secret" } }, "inline"],
    ["guest message", { guest_message: { chat: { id: 1 }, from: { id: 1 } } }, "guest"],
    ["pre checkout", { pre_checkout_query: { id: "p", from: { id: 1 } } }, "payment"],
    ["successful payment", { message: { chat: { id: 1 }, from: { id: 1 }, successful_payment: {} } }, "payment"],
    ["something else", { my_chat_member: { chat: { id: 1 }, from: { id: 1 } } }, "update"],
  ])("%s -> %s", (_name, update, expected) => {
    expect(handlerOf(update as Record<string, unknown>)).toBe(expected);
  });
});

describe("webhook entry: a failing handler logs all four fields", () => {
  const URL = "https://w.test/wh/b1";
  const H = { "x-telegram-bot-api-secret-token": "s3cret" };

  it("two concurrent updates, each error line carries its own update_id, user_id, chat_id and handler", async () => {
    capture();
    const db = new FakeDb();
    await seedBot(db);
    const rec = recorder("left");
    const deps = {
      db,
      configureBot: (bot: import("grammy").Bot) => {
        rec.configureBot(bot);
        bot.use(async () => {
          await tick(3); // interleave the two updates
          throw new Error("handler exploded");
        });
      },
    };
    await Promise.all([
      handleWebhook(post(URL, startUpdate, H), makeEnv(), "b1", deps),
      handleWebhook(post(URL, chkUpdate, H), makeEnv(), "b1", deps),
    ]);
    const failed = lines.filter((l) => l.msg === "webhook failed");
    expect(failed).toHaveLength(2);
    const byUpdate = Object.fromEntries(failed.map((l) => [l.update_id as number, l]));
    expect(byUpdate[1]).toMatchObject({ update_id: 1, user_id: 5, chat_id: 5, handler: "cmd:start" });
    expect(byUpdate[2]).toMatchObject({ update_id: 2, user_id: 5, chat_id: 5, handler: "cb:chk" });
    for (const l of failed)
      expect(
        Object.keys(l).filter(
          (k) =>
            !k.startsWith("update_") &&
            !k.endsWith("_id") &&
            k !== "handler" &&
            k !== "level" &&
            k !== "msg" &&
            k !== "botId" &&
            k !== "template" &&
            k !== "error",
        ),
      ).toEqual([]);
  });
});
