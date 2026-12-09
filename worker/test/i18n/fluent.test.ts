import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { build, compileFtl, main, staleFiles } from "../../scripts/fluent";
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

describe("fluent build on a temporary copy", () => {
  let tmp: string;
  const ftl = (folder: string) => join(tmp, "src/shared/i18n/locales", folder, "bot.ftl");
  const edit = (folder: string, fn: (text: string) => string) =>
    writeFileSync(ftl(folder), fn(readFileSync(ftl(folder), "utf8")), "utf8");

  beforeEach(() => {
    tmp = mkdtempSync(join(tmpdir(), "fluent-"));
    cpSync(join(ROOT, "src/shared/i18n/locales"), join(tmp, "src/shared/i18n/locales"), { recursive: true });
  });
  afterEach(() => {
    rmSync(tmp, { recursive: true, force: true });
  });

  it("the untouched copy builds", () => {
    expect(build(tmp).size).toBe(6);
  });

  it("names the language when a .ftl file is missing", () => {
    rmSync(ftl("ru"));
    expect(() => build(tmp)).toThrow(/missing .*ru.bot\.ftl/);
  });

  it("names the language and the key when a key is missing in one language", () => {
    edit("tr", (text) => text.replace(/^btn_back = .*$/m, ""));
    expect(() => build(tmp)).toThrow(/tr: keys differ from en: missing btn_back/);
  });

  it("names the language and the key for an extra key", () => {
    edit(
      "es",
      (text) => `${text}
zz_extra = x
`,
    );
    expect(() => build(tmp)).toThrow(/es: keys differ from en: .*extra zz_extra/);
  });

  it("names the language and the key when the variables differ", () => {
    edit("ar", (text) => text.replace(/^loan_schedule_title = .*$/m, "loan_schedule_title = { $other }"));
    expect(() => build(tmp)).toThrow(/ar: loan_schedule_title: variables differ/);
  });

  it("reports stale files until they are generated", () => {
    const files = build(tmp);
    expect(staleFiles(files)).toHaveLength(6);
    expect(main(tmp, false)).toBe(0);
    expect(staleFiles(files)).toEqual([]);
  });

  it("check mode fails on stale files and passes after a write", () => {
    vi.spyOn(console, "log").mockImplementation(() => undefined);
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    expect(main(tmp, true)).toBe(1);
    expect(main(tmp, false)).toBe(0);
    expect(main(tmp, true)).toBe(0);
    vi.restoreAllMocks();
  });
});
