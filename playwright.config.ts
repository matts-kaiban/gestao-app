import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { parseEnv } from "node:util";
import { defineConfig, devices } from "@playwright/test";

// Os testes E2E rodam SEMPRE contra o projeto Supabase de TESTE, nunca o real.
// Carrega só SUPABASE_TEST_* do .env.local (sem imprimir); o ambiente (CI) tem prioridade.
const envFile = path.resolve(import.meta.dirname, ".env.local");
if (existsSync(envFile)) {
  for (const [key, value] of Object.entries(
    parseEnv(readFileSync(envFile, "utf8")),
  )) {
    if (key.startsWith("SUPABASE_TEST_") && value && !process.env[key]) {
      process.env[key] = value;
    }
  }
}

const PORT = 3100;
const baseURL = `http://localhost:${PORT}`;

const testUrl = process.env.SUPABASE_TEST_URL;
const testAnonKey = process.env.SUPABASE_TEST_ANON_KEY;
const testSecretKey = process.env.SUPABASE_TEST_SERVICE_ROLE_KEY;

// O processo tem prioridade sobre o .env.local no Next: estas variáveis
// substituem as do projeto real. Sem projeto de teste, usa um endereço inválido
// (as specs sem login não falam com o Supabase; as com login são puladas).
const supabaseEnv = {
  NEXT_PUBLIC_SUPABASE_URL: testUrl ?? "http://127.0.0.1:9",
  NEXT_PUBLIC_SUPABASE_ANON_KEY: testAnonKey ?? "e2e-sem-projeto-de-teste",
  SUPABASE_SERVICE_ROLE_KEY: testSecretKey ?? "e2e-sem-projeto-de-teste",
};

export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  reporter: "list",
  // A 1ª visita a cada rota compila no `next dev`; com o cache de .next-e2e
  // ainda frio, páginas pesadas (ex.: /design + axe) passam dos 30 s padrão.
  timeout: 60_000,
  // Cria um usuário descartável no projeto de teste e grava a sessão (cookies).
  globalSetup: "./tests/e2e/global-setup.ts",
  globalTeardown: "./tests/e2e/global-teardown.ts",
  use: {
    baseURL,
    trace: "on-first-retry",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: `pnpm dev --port ${PORT}`,
    url: baseURL,
    // Pasta de build própria: não trava nem é travada por `pnpm build`/`pnpm dev`.
    // Login só por e-mail (v1), mesmo que o .env.local ligue o Google.
    env: {
      ...supabaseEnv,
      NEXT_DIST_DIR: ".next-e2e",
      NEXT_PUBLIC_AUTH_GOOGLE: "false",
      // IA pelas fixtures de tests/fixtures/ai (o `next dev` não é produção,
      // então o AI_MOCK vale; em produção ele é ignorado).
      AI_MOCK: "1",
    },
    // Nunca reaproveita um servidor já aberto: ele poderia estar no projeto real.
    reuseExistingServer: false,
    timeout: 180_000,
  },
});
