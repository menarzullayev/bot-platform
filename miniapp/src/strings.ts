// Mini App specific UI strings in the 7 bot languages. Shared texts (errors, Pro copy, loan labels) come from the
// bot's i18n catalog instead (see i18n.ts). Column order of every row: uz-latn, ru, en, tr, ar, es.
// uz-cyrl is not written by hand: it is derived from uz-latn with the platform's deterministic transliteration.

import { latinToCyrillic } from "../../worker/src/shared/i18n/translit";
import type { Lang } from "../../worker/src/shared/i18n/types";
import { ROWS } from "./generated/strings";

type Row = readonly [uz: string, ru: string, en: string, tr: string, ar: string, es: string];


export type MsKey = keyof typeof ROWS;
export const MS_KEYS = Object.keys(ROWS) as MsKey[];

/** Placeholders a key's text uses; every language must use the same set (checked by tests). */
export function placeholdersOf(text: string): string[] {
  return [...new Set([...text.matchAll(/\{([A-Za-z_]+)\}/g)].map((m) => m[1]))].sort();
}

const COLS: Record<Exclude<Lang, "uz-cyrl">, number> = { "uz-latn": 0, ru: 1, en: 2, tr: 3, ar: 4, es: 5 };

function build(): Record<Lang, Record<MsKey, string>> {
  const out = {} as Record<Lang, Record<MsKey, string>>;
  for (const lang of Object.keys(COLS) as Array<keyof typeof COLS>) {
    out[lang] = {} as Record<MsKey, string>;
    for (const k of MS_KEYS) out[lang][k] = (ROWS[k] as Row)[COLS[lang]];
  }
  out["uz-cyrl"] = {} as Record<MsKey, string>;
  // "QQS" (VAT) is protected from transliteration as a three-letter code; write it in Cyrillic explicitly
  for (const k of MS_KEYS) out["uz-cyrl"][k] = latinToCyrillic(out["uz-latn"][k]).replace(/QQS/g, "ҚҚС");
  return out;
}

export const MS: Record<Lang, Record<MsKey, string>> = build();

/** Text of a Mini App string with `{name}` placeholders replaced. Falls back to English. */
export function ms(lang: Lang, key: MsKey, params?: Record<string, string | number>): string {
  const raw = MS[lang]?.[key] ?? MS.en[key] ?? key;
  if (!params) return raw;
  return raw.replace(/\{([A-Za-z_]+)\}/g, (w, n: string) => (Object.hasOwn(params, n) ? String(params[n]) : w));
}
