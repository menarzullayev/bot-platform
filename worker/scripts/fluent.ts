/**
 * Build-time compiler for the user-facing texts. Fluent sources -> generated data modules (data only, no logic):
 *   worker bot texts    worker/src/shared/i18n/locales/<lang>/bot.ftl        -> worker/src/shared/i18n/generated/<name>.ts
 *   widget labels       worker/src/modules/widget/locales/<lang>/labels.ftl  -> worker/src/modules/widget/generated/labels.ts
 *   Mini App strings    miniapp/src/locales/<lang>/strings.ftl              -> miniapp/src/generated/strings.ts
 *   site texts          site/src/locales/<lang>/texts.ftl                    -> site/src/texts.generated.mjs
 * Each message is a string with `{name}` placeholders. Supported: text, `{ $variable }`, and literal braces/spaces as
 * string placeables. Anything else (selectors, terms, attributes, functions, message references) fails the build.
 *
 * Usage (from worker/): node --experimental-strip-types scripts/fluent.ts [--check]
 *   without --check: writes the generated files; with --check: fails if they differ from the sources.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { Junk, Message, Placeable, StringLiteral, Term, TextElement, VariableReference, parse } from "@fluent/syntax";

/** Folder name under locales/ -> generated module name and export. Order is the output order. */
export const LOCALES = [
  { folder: "uz", name: "uz-latn", exportName: "uzLatn" },
  { folder: "ru", name: "ru", exportName: "ru" },
  { folder: "en", name: "en", exportName: "en" },
  { folder: "tr", name: "tr", exportName: "tr" },
  { folder: "es", name: "es", exportName: "es" },
  { folder: "ar", name: "ar", exportName: "ar" },
] as const;

/** Mini App and site: same six languages; the uz folder is uz-latn (uz-cyrl is derived, not written). */
const SIX_FOLDERS = ["uz", "ru", "en", "tr", "ar", "es"] as const;

/** Widget labels: seven languages, uz-cyrl is hand-written. */
const WIDGET_LOCALES = [
  { folder: "uz", lang: "uz-latn" },
  { folder: "uz-cyrl", lang: "uz-cyrl" },
  { folder: "ru", lang: "ru" },
  { folder: "en", lang: "en" },
  { folder: "tr", lang: "tr" },
  { folder: "ar", lang: "ar" },
  { folder: "es", lang: "es" },
] as const;
const WIDGET_KEYS_FILE = "labels.ftl";

export interface CompiledMessage {
  text: string;
  variables: string[];
}
type Table = Map<string, CompiledMessage>;

export function compileFtl(source: string, file: string): Table {
  const table: Table = new Map();
  for (const entry of parse(source, {}).body) {
    if (entry instanceof Junk) throw new Error(`${file}: syntax error: ${entry.content.slice(0, 80)}`);
    if (entry instanceof Term) throw new Error(`${file}: terms are not supported`);
    if (!(entry instanceof Message)) continue;
    const key = entry.id.name;
    if (!entry.value) throw new Error(`${file}: ${key}: message without a value`);
    if (entry.attributes.length > 0) throw new Error(`${file}: ${key}: attributes are not supported`);
    if (table.has(key)) throw new Error(`${file}: duplicate key ${key}`);
    let text = "";
    const variables = new Set<string>();
    for (const element of entry.value.elements) {
      if (element instanceof TextElement) {
        text += element.value;
      } else if (element instanceof Placeable && element.expression instanceof StringLiteral) {
        if (element.expression.value.includes("\\")) {
          throw new Error(`${file}: ${key}: escape sequences in string literals are not supported`);
        }
        text += element.expression.value;
      } else if (element instanceof Placeable && element.expression instanceof VariableReference) {
        const name = element.expression.id.name;
        variables.add(name);
        text += `{${name}}`;
      } else {
        throw new Error(`${file}: ${key}: only text, { $variable } and string literals are supported`);
      }
    }
    table.set(key, { text, variables: [...variables].sort() });
  }
  return table;
}

/**
 * Compiles <dir>/<folder>/<file> for every folder. Every folder must have the reference's keys, with the same
 * placeholders for each key.
 */
export function compileSet(
  dir: string,
  folders: readonly string[],
  file: string,
  reference = "en",
): Map<string, Table> {
  const tables = new Map<string, Table>();
  for (const folder of folders) {
    const path = join(dir, folder, file);
    if (!existsSync(path)) throw new Error(`missing ${path}`);
    tables.set(folder, compileFtl(readFileSync(path, "utf8"), path));
  }
  const ref = tables.get(reference) as Table;
  for (const folder of folders) {
    const table = tables.get(folder) as Table;
    const missing = [...ref.keys()].filter((k) => !table.has(k));
    const extra = [...table.keys()].filter((k) => !ref.has(k));
    if (missing.length || extra.length) {
      throw new Error(
        `${folder}: keys differ from ${reference}: missing ${missing.join(",")} extra ${extra.join(",")}`,
      );
    }
    for (const [key, message] of table) {
      const expected = (ref.get(key)?.variables ?? []).join(",");
      const actual = message.variables.join(",");
      if (actual !== expected) {
        throw new Error(`${folder}: ${key}: variables differ from ${reference} (${actual} vs ${expected})`);
      }
    }
  }
  return tables;
}

/** Worker bot texts: one generated module per language. */
export function build(root: string): Map<string, string> {
  const tables = compileSet(
    join(root, "src/shared/i18n/locales"),
    LOCALES.map((l) => l.folder),
    "bot.ftl",
  );
  const out = new Map<string, string>();
  for (const locale of LOCALES) {
    const table = tables.get(locale.folder) as Table;
    const lines = [...table].map(([key, m]) => `  ${JSON.stringify(key)}: ${JSON.stringify(m.text)},`);
    out.set(
      join(root, "src/shared/i18n/generated", `${locale.name}.ts`),
      [
        `// GENERATED from src/shared/i18n/locales/${locale.folder}/bot.ftl by scripts/fluent.ts. Do not edit.`,
        'import type { Messages } from "../types";',
        "",
        `export const ${locale.exportName}: Messages = {`,
        ...lines,
        "};",
        "",
      ].join("\n"),
    );
  }
  return out;
}

/** Widget labels (worker/src/modules/widget): one object with every language. */
export function buildWidget(root: string): Map<string, string> {
  const tables = compileSet(
    join(root, "src/modules/widget/locales"),
    WIDGET_LOCALES.map((l) => l.folder),
    WIDGET_KEYS_FILE,
  );
  const lines: string[] = [];
  for (const locale of WIDGET_LOCALES) {
    lines.push(`  ${JSON.stringify(locale.lang)}: {`);
    for (const [key, m] of tables.get(locale.folder) as Table)
      lines.push(`    ${JSON.stringify(key)}: ${JSON.stringify(m.text)},`);
    lines.push("  },");
  }
  const path = join(root, "src/modules/widget/generated/labels.ts");
  return new Map([
    [
      path,
      [
        "// GENERATED from src/modules/widget/locales/<lang>/labels.ftl by scripts/fluent.ts. Do not edit.",
        "export const WIDGET_LABELS_SOURCE = {",
        ...lines,
        "};",
        "",
      ].join("\n"),
    ],
  ]);
}

/** Mini App strings: one row per key, columns uz-latn, ru, en, tr, ar, es (the column order strings.ts reads). */
export function buildMiniapp(root: string): Map<string, string> {
  const tables = compileSet(join(root, "../miniapp/src/locales"), SIX_FOLDERS, "strings.ftl");
  const parts = [
    "// GENERATED from miniapp/src/locales/<lang>/strings.ftl by worker/scripts/fluent.ts. Do not edit.",
    "",
    "export const ROWS = {",
  ];
  for (const key of (tables.get("en") as Table).keys()) {
    const cells = SIX_FOLDERS.map((folder) => JSON.stringify((tables.get(folder) as Table).get(key)?.text));
    parts.push(`  ${JSON.stringify(key)}: [${cells.join(", ")}],`);
  }
  parts.push("} as const;", "");
  return new Map([[join(root, "../miniapp/src/generated/strings.ts"), parts.join("\n")]]);
}

/** Landing page texts: TEXTS[key] = { uz, ru, en, tr, ar, es } as the site build reads them. */
export function buildSite(root: string): Map<string, string> {
  const tables = compileSet(join(root, "../site/src/locales"), SIX_FOLDERS, "texts.ftl");
  const parts = [
    "// GENERATED from site/src/locales/<lang>/texts.ftl by worker/scripts/fluent.ts. Do not edit.",
    "",
    "export const TEXTS = {",
  ];
  for (const key of (tables.get("en") as Table).keys()) {
    parts.push(`  ${JSON.stringify(key)}: {`);
    for (const folder of SIX_FOLDERS)
      parts.push(`    ${folder}: ${JSON.stringify((tables.get(folder) as Table).get(key)?.text)},`);
    parts.push("  },");
  }
  parts.push("};", "");
  return new Map([[join(root, "../site/src/texts.generated.mjs"), parts.join("\n")]]);
}

/** Every generated file of the repository. `root` is worker/. */
export function buildAll(root: string): Map<string, string> {
  return new Map([...build(root), ...buildWidget(root), ...buildMiniapp(root), ...buildSite(root)]);
}

/** The generated files whose content on disk is not what the sources produce. */
export function staleFiles(files: Map<string, string>): string[] {
  return [...files]
    .filter(([path, content]) => !existsSync(path) || readFileSync(path, "utf8") !== content)
    .map(([path]) => path);
}

/** Writes the generated files, or with `check` verifies them. Returns the exit code. */
export function main(root: string, check: boolean): number {
  const files = buildAll(root);
  if (!check) {
    for (const [path, content] of files) {
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(path, content, "utf8");
    }
    console.log(`wrote ${String(files.size)} generated files`);
    return 0;
  }
  const stale = staleFiles(files);
  for (const path of stale) console.error(`stale: ${path}`);
  if (stale.length > 0) {
    console.error("run: node --experimental-strip-types scripts/fluent.ts");
    return 1;
  }
  console.log("generated files are up to date");
  return 0;
}

if (process.argv[1]?.endsWith("fluent.ts") ?? false) {
  process.exitCode = main(process.cwd(), process.argv.includes("--check"));
}
