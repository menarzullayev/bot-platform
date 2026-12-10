import js from "@eslint/js";
import tseslint from "typescript-eslint";
import prettier from "eslint-config-prettier";
import globals from "globals";

// PR1 (0007 tooling): strict type-checked rules over the worker. The debt below is listed per rule with a
// `shortcut:` reason and is removed in PR2 (typing), never widened. No file is ignored.
export const SRC_DEBT_OFF = {
  // shortcut: rewrites change behaviour on falsy and number values (as in tezovoztop PR1); revisit in PR2
  "@typescript-eslint/restrict-template-expressions": "off",
  "@typescript-eslint/restrict-plus-operands": "off",
  "@typescript-eslint/no-unnecessary-condition": "off",
  "@typescript-eslint/no-unnecessary-type-assertion": "off",
  "@typescript-eslint/no-unnecessary-type-conversion": "off",
  "@typescript-eslint/no-confusing-void-expression": "off",
  "@typescript-eslint/no-unnecessary-boolean-literal-compare": "off",
  "@typescript-eslint/no-meaningless-void-operator": "off",
};

const TEST_DEBT_OFF = {
  // shortcut: test fakes (happy-dom DOM, JSON fixtures, sdk mocks) are loosely typed; type them in PR2, then re-enable
  "@typescript-eslint/no-unsafe-member-access": "off",
  "@typescript-eslint/no-unsafe-call": "off",
  "@typescript-eslint/no-unsafe-assignment": "off",
  "@typescript-eslint/no-unsafe-return": "off",
  "@typescript-eslint/no-unsafe-argument": "off",
  "@typescript-eslint/no-explicit-any": "off",
  "@typescript-eslint/no-non-null-assertion": "off",
  "@typescript-eslint/restrict-template-expressions": "off",
  "@typescript-eslint/no-unnecessary-condition": "off",
  "@typescript-eslint/no-unnecessary-type-assertion": "off",
  "@typescript-eslint/no-unnecessary-type-conversion": "off",
  "@typescript-eslint/no-unnecessary-type-parameters": "off",
  "@typescript-eslint/no-confusing-void-expression": "off",
  "@typescript-eslint/no-base-to-string": "off",
  "@typescript-eslint/require-await": "off",
  "@typescript-eslint/unbound-method": "off",
  "@typescript-eslint/no-this-alias": "off",
  "@typescript-eslint/ban-ts-comment": "off",
  "@typescript-eslint/restrict-plus-operands": "off",
  // shortcut: fixture shapes and Function-constructor evaluators in widget tests; rewrite in PR2
  "@typescript-eslint/no-implied-eval": "off",
  "@typescript-eslint/no-redundant-type-constituents": "off",
  "@typescript-eslint/no-unsafe-class-instance-assignment": "off",
  "@typescript-eslint/no-unnecessary-template-expression": "off",
  "@typescript-eslint/no-misused-spread": "off",
  "@typescript-eslint/no-meaningless-void-operator": "off",
  "@typescript-eslint/prefer-promise-reject-errors": "off",
};

/** Browser globals for the Mini App and site (lint from the repo root, see eslint.config.mjs). */
export const BROWSER_GLOBALS = globals.browser;

export default tseslint.config(
  { ignores: ["node_modules/**", "dist/**", "public/**", ".wrangler/**"] },
  js.configs.recommended,
  tseslint.configs.strictTypeChecked,
  {
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
  },
  { files: ["src/**/*.ts"], rules: SRC_DEBT_OFF },
  { files: ["test/**/*.ts"], rules: TEST_DEBT_OFF },
  // Plain JS config and scripts sit outside the TypeScript project: no type-aware rules there.
  {
    files: ["**/*.{js,mjs,cjs}"],
    extends: [tseslint.configs.disableTypeChecked],
    languageOptions: { globals: globals.node },
  },
  prettier,
);
