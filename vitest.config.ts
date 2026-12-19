import path from "node:path";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react()],
  test: {
    environment: "jsdom",
    setupFiles: ["tests/setup/env.ts", "tests/setup/nextDynamic.tsx"],
    include: ["tests/**/*.test.ts", "tests/**/*.test.tsx"],
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
      // server-only throws outside a React Server Component; tests import server code directly.
      "server-only": path.resolve(__dirname, "./tests/setup/serverOnly.ts"),
    },
  },
});
