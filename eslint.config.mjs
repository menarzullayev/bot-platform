// Lint scope for the Mini App and the site (0007 gap 7). The worker's ESLint config is the single source of the rules;
// this file only adds the two folders outside worker/. Run from the repo root by `lint` in worker/package.json.
import base, { BROWSER_GLOBALS, SRC_DEBT_OFF } from "./worker/eslint.config.js";

const APP_TS = ["miniapp/src/**/*.ts", "site/src/**/*.ts"];

export default [
  ...base,
  // The same documented exceptions as worker/src/ (SRC_DEBT_OFF, each with a shortcut: reason there).
  { files: APP_TS, rules: SRC_DEBT_OFF },
  // Both folders run in a browser.
  {
    files: [...APP_TS, "site/src/**/*.{js,mjs}"],
    languageOptions: { globals: BROWSER_GLOBALS },
  },
];
