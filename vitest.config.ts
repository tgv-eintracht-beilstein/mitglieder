import { defineConfig } from "vitest/config";
import path from "node:path";

// Frontend-Tests (src/). Die Backend-Tests laufen weiter in backend/ (bun run --cwd backend test).
export default defineConfig({
  resolve: { alias: { "@": path.resolve(__dirname, "src") } },
  test: {
    include: ["src/**/*.test.ts", "src/**/*.test.tsx"],
    environment: "node",
  },
});
