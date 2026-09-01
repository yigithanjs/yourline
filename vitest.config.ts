import path from "path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "jsdom",
    setupFiles: ["./tests/setup.ts"],
    include: ["tests/**/*.test.ts", "tests/**/*.test.tsx"],
    coverage: {
      provider: "v8",
      reporter: ["text", "html"],
      thresholds: {
        statements: 59,
        branches: 50,
        functions: 70,
        lines: 64,
      },
    },
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "."),
      "client-only": path.resolve(__dirname, "tests/server-only.ts"),
      "server-only": path.resolve(__dirname, "tests/server-only.ts"),
    },
  },
});
