import path from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: { "@": path.resolve(import.meta.dirname) },
  },
  test: {
    include: ["tests/unit/**/*.test.ts", "tests/integration/**/*.test.ts"],
    // O pacote publica ESM com imports sem extensão; o Vite resolve, o Node puro não.
    server: { deps: { inline: ["@material/material-color-utilities"] } },
  },
});
