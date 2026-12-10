import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { build, buildAll, compileFtl, main, staleFiles } from "../../scripts/fluent";
import { MESSAGE_KEYS } from "../../src/shared/i18n/types";

const ROOT = join(__dirname, "../..");

describe("fluent sources", () => {
  it("generated modules are exactly what the sources produce (no hand edits)", () => {
    for (const [path, content] of buildAll(ROOT)) {
      expect(readFileSync(path, "utf8"), path).toBe(content);
    }
  });

  it("the source keys are the message key list", () => {
    const en = compileFtl(readFileSync(join(ROOT, "src/shared/i18n/locales/en/bot.ftl"), "utf8"), "en");
    expect([...en.keys()].sort()).toEqual([...MESSAGE_KEYS].sort());
  });

  // Gap 2 (Wave C): CI's fluent step scans worker/ only; this test covers all four source trees and fails when one is empty.
  it.each([
    ["worker bot texts", join(ROOT, "src/shared/i18n/locales/en/bot.ftl")],
    ["widget labels", join(ROOT, "src/modules/widget/locales/en/labels.ftl")],
    ["Mini App strings", join(ROOT, "../miniapp/src/locales/en/strings.ftl")],
    ["site texts", join(ROOT, "../site/src/locales/en/texts.ftl")],
  ])("%s has keys (more than 0)", (_label, file) => {
    expect(compileFtl(readFileSync(file, "utf8"), file).size).toBeGreaterThan(0);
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

// The sources live in four trees: worker bot texts, widget labels (both under worker/), and the Mini App and site
// (siblings of worker/). The copy keeps the same layout, so buildAll() resolves the sibling folders inside the copy.
describe("fluent build on a temporary copy", () => {
  let tmp: string;
  let root: string;
  const source = {
    bot: (folder: string) => join(root, "src/shared/i18n/locales", folder, "bot.ftl"),
    widget: (folder: string) => join(root, "src/modules/widget/locales", folder, "labels.ftl"),
    miniapp: (folder: string) => join(tmp, "miniapp/src/locales", folder, "strings.ftl"),
    site: (folder: string) => join(tmp, "site/src/locales", folder, "texts.ftl"),
  };
  const edit = (path: string, fn: (text: string) => string) =>
    writeFileSync(path, fn(readFileSync(path, "utf8")), "utf8");

  beforeEach(() => {
    tmp = mkdtempSync(join(tmpdir(), "fluent-"));
    root = join(tmp, "worker");
    cpSync(join(ROOT, "src/shared/i18n/locales"), join(root, "src/shared/i18n/locales"), { recursive: true });
    cpSync(join(ROOT, "src/modules/widget/locales"), join(root, "src/modules/widget/locales"), { recursive: true });
    cpSync(join(ROOT, "../miniapp/src/locales"), join(tmp, "miniapp/src/locales"), { recursive: true });
    cpSync(join(ROOT, "../site/src/locales"), join(tmp, "site/src/locales"), { recursive: true });
  });
  afterEach(() => {
    rmSync(tmp, { recursive: true, force: true });
  });

  it("the untouched copy builds every target", () => {
    expect(build(root).size).toBe(6);
    expect(buildAll(root).size).toBe(9);
  });

  it("names the language when a .ftl file is missing", () => {
    rmSync(source.bot("ru"));
    expect(() => build(root)).toThrow(/missing .*ru.bot\.ftl/);
  });

  it("names the language and the key when a key is missing in one language", () => {
    edit(source.bot("tr"), (text) => text.replace(/^btn_back = .*$/m, ""));
    expect(() => build(root)).toThrow(/tr: keys differ from en: missing btn_back/);
  });

  it("names the language and the key for an extra key", () => {
    edit(
      source.bot("es"),
      (text) => `${text}
zz_extra = x
`,
    );
    expect(() => build(root)).toThrow(/es: keys differ from en: .*extra zz_extra/);
  });

  it("names the language and the key when the variables differ", () => {
    edit(source.bot("ar"), (text) => text.replace(/^loan_schedule_title = .*$/m, "loan_schedule_title = { $other }"));
    expect(() => build(root)).toThrow(/ar: loan_schedule_title: variables differ/);
  });

  it("names the widget language when a label is missing", () => {
    edit(source.widget("uz-cyrl"), (text) => text.replace(/^caption = .*$/m, ""));
    expect(() => buildAll(root)).toThrow(/uz-cyrl: keys differ from en: missing caption/);
  });

  it("names the Mini App language and the key when a placeholder differs", () => {
    edit(source.miniapp("es"), (text) =>
      text.replace(/^calc_history_count = .*$/m, "calc_history_count = { $x } de { $max }"),
    );
    expect(() => buildAll(root)).toThrow(/es: calc_history_count: variables differ/);
  });

  it("names the site language when a text is missing", () => {
    edit(source.site("ru"), (text) => text.replace(/^skip = .*$/m, ""));
    expect(() => buildAll(root)).toThrow(/ru: keys differ from en: missing skip/);
  });

  it("reports stale files until they are generated", () => {
    const files = buildAll(root);
    expect(staleFiles(files)).toHaveLength(9);
    expect(main(root, false)).toBe(0);
    expect(staleFiles(files)).toEqual([]);
  });

  it("check mode fails on stale files and passes after a write", () => {
    vi.spyOn(console, "log").mockImplementation(() => undefined);
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    expect(main(root, true)).toBe(1);
    expect(main(root, false)).toBe(0);
    expect(main(root, true)).toBe(0);
    vi.restoreAllMocks();
  });
});
