import path from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "apps/web/src"),
      "@db": path.resolve(__dirname, "db"),
      // `server-only` throws outside the React Server bundle; tests run in Node.
      "server-only": path.resolve(
        __dirname,
        "apps/web/test/server-only-stub.ts",
      ),
    },
  },
  test: {
    include: [
      "apps/**/*.test.{ts,tsx}",
      "packages/**/*.test.{ts,tsx}",
      "functions/**/*.test.{ts,tsx}",
    ],
    exclude: ["**/node_modules/**", "**/*.db.test.ts"],
  },
});
