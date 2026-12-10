// Landing page texts. The texts are Fluent sources in src/locales/<lang>/texts.ftl, compiled to texts.generated.mjs by
// worker/scripts/fluent.ts. uz-cyrl is generated from uz at build time. `{stars}` is replaced with the Pro price.
// Brand names stay Latin everywhere: TezCalc, Telegram, Stars, Pro, Mini App.

export { TEXTS } from "./texts.generated.mjs";

export const PRO_STARS = 150;
export const BOT_URL = "https://t.me/tezcalc_bot";
export const CONTACT = "@menarzullayev";
export const CONTACT_URL = "https://t.me/menarzullayev";

export const FEATURE_ORDER = ["exact", "langs", "guest", "app", "calc", "pct", "inline", "fx", "units", "loan", "styles"];
