import type { Lang } from "../../../shared/i18n/types";
import { WIDGET_LABELS_SOURCE } from "../generated/labels";

// Short strings used INSIDE the widget (and the chat caption). Only the keys listed in
// INNER_KEYS are embedded into the widget HTML (one language per build); `caption` is for
// the sendWidget `caption` parameter. The texts are Fluent sources in locales/<lang>/labels.ftl.
export interface WidgetLabels {
  t: string; // history placeholder (shown while the history is empty)
  c: string; // copy button
  cd: string; // copied
  b: string; // send-to-bot button
  bd: string; // sent
  bf: string; // not sent (request refused or failed)
  z: string; // division by zero
  s: string; // syntax error
  m: string; // math error (domain / overflow)
  dg: string; // degrees mode label
  rd: string; // radians mode label
  a: string; // aria-labels, '|'-separated, for the keys: backspace, AC, =, +/-, x^2, sqrt
  caption: string; // message caption (outside the widget)
}

export const WIDGET_LABELS: Record<Lang, WidgetLabels> = WIDGET_LABELS_SOURCE;

/** Keys embedded into the widget HTML (everything except the caption). */
export const INNER_KEYS = ["t", "c", "cd", "b", "bd", "bf", "z", "s", "m", "dg", "rd", "a"] as const;
