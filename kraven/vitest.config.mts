import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: {
    // Placeholder PUBLIC values only, so modules that read env can load in unit tests.
    env: {
      NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321",
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_placeholder_for_tests",
      NEXT_PUBLIC_SITE_URL: "http://localhost:3000",
    },
    projects: [
      { extends: true, test: { name: "unit", include: ["src/**/*.test.ts"], environment: "node" } },
      { extends: true, test: { name: "http", include: ["tests/http/**/*.test.ts"], environment: "node", testTimeout: 30_000 } },
    ],
  },
});
