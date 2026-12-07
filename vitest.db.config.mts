import path from "node:path";
import { loadEnvFile } from "node:process";
import { defineConfig } from "vitest/config";

// DB tests run against the Neon Development branch (TECH-STACK §5).
loadEnvFile(path.resolve(__dirname, "apps/web/.env.local"));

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
    include: ["apps/**/*.db.test.ts"],
    testTimeout: 30_000,
    hookTimeout: 60_000,
    fileParallelism: false,
  },
});
