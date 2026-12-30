import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTypescript from "eslint-config-next/typescript";

export default defineConfig([
  ...nextVitals,
  ...nextTypescript,
  {
    // Next.js 16's React Hooks plugin enables compiler-oriented rules that
    // require a broad UI state/refactor. Keep the pre-upgrade lint contract for
    // this security patch and address these rules in the architecture phase.
    rules: {
      "react-hooks/immutability": "off",
      "react-hooks/purity": "off",
      "react-hooks/refs": "off",
      "react-hooks/set-state-in-effect": "off",
    },
  },
  {
    files: ["scripts/journey/**/*.cjs"],
    // Local browser checks run directly in Node as CommonJS.
    rules: { "@typescript-eslint/no-require-imports": "off" },
  },
  globalIgnores([
    ".next/**",
    "node_modules/**",
    "dist/**",
    "out/**",
    "coverage/**",
    "playwright-report/**",
    "test-results/**",
    "public/fairy-stockfish/**",
    "public/maia2/ort/**",
    "public/stockfish/**",
    "tmp_*.js",
    "next-env.d.ts",
  ]),
]);
