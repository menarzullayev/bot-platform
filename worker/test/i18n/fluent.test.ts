import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { build, compileFtl } from "../../scripts/fluent";
import { MESSAGE_KEYS } from "../../src/shared/i18n/types";

const ROOT = join(__dirname, "../..");

describe("fluent sources", () => {
  it("generated modules are exactly what the sources produce (no hand edits)", () => {
    for (const [path, content] of build(ROOT)) {
      expect(readFileSync(path, "utf8"), path).toBe(content);
    }
  });

  it("the source keys are the message key list", () => {
    const en = compileFtl(readFileSync(join(ROOT, "src/shared/i18n/locales/en/bot.ftl"), "utf8"), "en");
    expect([...en.keys()].sort()).toEqual([...MESSAGE_KEYS].sort());
  });

  it("compiles placeholders and string placeables to plain text", () => {
    const m = compileFtl('a = Hi { $name }{" "}{"{"}x{"}"}\n', "t").get("a");
    expect(m).toEqual({ text: "Hi {name} {x}", variables: ["name"] });
  });

  it("rejects syntax errors", () => {
    expect(() => compileFtl("a = { $x \n", "t")).toThrow(/syntax error/);
  });

  it("rejects duplicate keys", () => {
    expect(() => compileFtl("a = 1\na = 2\n", "t")).toThrow(/duplicate key a/);
  });

  it("rejects selectors", () => {
    expect(() => compileFtl("a = { $n ->\n    [one] x\n   *[other] y\n}\n", "t")).toThrow(/only text/);
  });

  it("rejects terms", () => {
    expect(() => compileFtl("-t = x\n", "t")).toThrow(/terms/);
  });

  it("rejects attributes", () => {
    expect(() => compileFtl("a = x\n    .title = y\n", "t")).toThrow(/attributes/);
  });

  it("rejects functions and message references", () => {
    expect(() => compileFtl("a = { NUMBER($n) }\n", "t")).toThrow(/only text/);
    expect(() => compileFtl("a = { b }\nb = x\n", "t")).toThrow(/only text/);
  });

  it("rejects escape sequences in string literals", () => {
    expect(() => compileFtl('a = {"\\\\"}\n', "t")).toThrow(/escape/);
  });
});
