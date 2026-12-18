import js from "@eslint/js";
import globals from "globals";

export default [
  js.configs.recommended,
  {
    files: [
      "src/**/*.js",
      "tests/**/*.js",
      "scripts/preview.js",
      "scripts/ai-smoke.js",
      "scripts/ai-probe.js",
      "scripts/sync-env.js",
    ],
    languageOptions: { globals: globals.node },
    rules: { "no-unused-vars": ["error", { ignoreRestSiblings: true }] },
  },
  {
    files: [
      "ui/**/*.js",
      "ui/**/*.jsx",
      "scripts/preview-bridge.js",
      "scripts/preview-entry.jsx",
    ],
    languageOptions: {
      globals: globals.browser,
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
    rules: {
      "no-unused-vars": [
        "error",
        { ignoreRestSiblings: true, varsIgnorePattern: "^[A-Z]|^React$" },
      ],
    },
  },
];
