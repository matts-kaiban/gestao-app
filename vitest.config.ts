import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { parseEnv } from "node:util";
import { defineConfig } from "vitest/config";

// Carrega só as variáveis SUPABASE_TEST_* do .env.local (se existir) para os
// testes de integração. Variáveis já definidas no ambiente (CI) têm prioridade.
function loadTestEnv(): Record<string, string> {
  const file = path.resolve(import.meta.dirname, ".env.local");
  if (!existsSync(file)) return {};
  const parsed = parseEnv(readFileSync(file, "utf8"));
  const env: Record<string, string> = {};
  for (const [key, value] of Object.entries(parsed)) {
    if (key.startsWith("SUPABASE_TEST_") && value && !process.env[key]) {
      env[key] = value;
    }
  }
  return env;
}

export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname),
      // O Next resolve `server-only` com a condição "react-server" (módulo vazio);
      // nos testes (Node puro) usamos o mesmo módulo vazio.
      "server-only": path.resolve(
        import.meta.dirname,
        "node_modules/server-only/empty.js",
      ),
    },
  },
  test: {
    include: ["tests/unit/**/*.test.ts", "tests/integration/**/*.test.ts"],
    env: loadTestEnv(),
    // Os testes de integração falam com o Supabase pela rede.
    testTimeout: 30_000,
    hookTimeout: 60_000,
    // O pacote publica ESM com imports sem extensão; o Vite resolve, o Node puro não.
    server: { deps: { inline: ["@material/material-color-utilities"] } },
  },
});
