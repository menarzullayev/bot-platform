/**
 * Build-time compiler for the bot texts: locales/<lang>/bot.ftl -> src/shared/i18n/generated/<name>.ts.
 * The output is data only: each message is a string with `{name}` placeholders, as the dictionaries were
 * before the move. Supported: text, `{ $variable }`, and literal braces/spaces as string placeables.
 * Anything else (selectors, terms, attributes, functions, message references) fails the build.
 *
 * Usage (from worker/): node --experimental-strip-types scripts/fluent.ts [--check]
 *   without --check: writes the generated files; with --check: fails if they differ from the sources.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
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

export interface CompiledMessage {
  text: string;
  variables: string[];
}

export function compileFtl(source: string, file: string): Map<string, CompiledMessage> {
  const table = new Map<string, CompiledMessage>();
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

/** Compile all locales; every key must exist in every locale with the same variables. */
export function build(root: string): Map<string, string> {
  const tables = new Map<string, Map<string, CompiledMessage>>();
  for (const locale of LOCALES) {
    const file = join(root, "src/shared/i18n/locales", locale.folder, "bot.ftl");
    if (!existsSync(file)) throw new Error(`missing ${file}`);
    tables.set(locale.folder, compileFtl(readFileSync(file, "utf8"), file));
  }
  const reference = tables.get("en") as Map<string, CompiledMessage>;
  for (const locale of LOCALES) {
    const table = tables.get(locale.folder) as Map<string, CompiledMessage>;
    const missing = [...reference.keys()].filter((k) => !table.has(k));
    const extra = [...table.keys()].filter((k) => !reference.has(k));
    if (missing.length || extra.length) {
      throw new Error(`${locale.folder}: keys differ from en: missing ${missing.join(",")} extra ${extra.join(",")}`);
    }
    for (const [key, message] of table) {
      const expected = (reference.get(key)?.variables ?? []).join(",");
      const actual = message.variables.join(",");
      if (actual !== expected) {
        throw new Error(`${locale.folder}: ${key}: variables differ from en (${actual} vs ${expected})`);
      }
    }
  }
  const out = new Map<string, string>();
  for (const locale of LOCALES) {
    const table = tables.get(locale.folder) as Map<string, CompiledMessage>;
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

/** The generated files whose content on disk is not what the sources produce. */
export function staleFiles(files: Map<string, string>): string[] {
  return [...files]
    .filter(([path, content]) => !existsSync(path) || readFileSync(path, "utf8") !== content)
    .map(([path]) => path);
}

/** Writes the generated files, or with `check` verifies them. Returns the exit code. */
export function main(root: string, check: boolean): number {
  const files = build(root);
  if (!check) {
    mkdirSync(join(root, "src/shared/i18n/generated"), { recursive: true });
    for (const [path, content] of files) writeFileSync(path, content, "utf8");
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
