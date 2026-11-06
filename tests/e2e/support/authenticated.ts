import { existsSync } from "node:fs";
import { test as base, expect } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import type { Sb } from "@/lib/data/mappers";
import type { Database } from "@/lib/supabase/database.types";
import {
  AUTH_STATE_FILE,
  E2E_USER_EMAIL,
  E2E_USER_ID,
  E2E_USER_PASSWORD,
  testSupabaseEnv,
} from "./test-user";

/**
 * Specs autenticadas importam `test`/`expect` daqui em vez de "@playwright/test":
 *   import { expect, test } from "./support/authenticated";
 * - o navegador já abre logado como o usuário descartável do global setup;
 * - `seedClient` é um cliente Supabase logado como esse mesmo usuário, para
 *   preparar dados pela camada de dados (lib/data) antes de abrir a tela;
 * - sem projeto de teste (SUPABASE_TEST_*), a spec é pulada.
 * As specs que importam de "@playwright/test" continuam sem sessão.
 */
export const test = base.extend<{ requireTestUser: void; seedClient: Sb }>({
  requireTestUser: [
    async ({}, provide, testInfo) => {
      testInfo.skip(
        !process.env[E2E_USER_ID] || !existsSync(AUTH_STATE_FILE),
        "Sem projeto Supabase de teste (SUPABASE_TEST_*): spec autenticada pulada.",
      );
      await provide();
    },
    { auto: true },
  ],
  storageState: AUTH_STATE_FILE,
  // O 2º argumento é o `use` do Playwright; outro nome evita a regra de hooks do React.
  seedClient: async ({}, provide) => {
    const env = testSupabaseEnv();
    if (!env) throw new Error("SUPABASE_TEST_* ausentes");
    const client = createClient<Database>(env.url, env.anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { error } = await client.auth.signInWithPassword({
      email: process.env[E2E_USER_EMAIL]!,
      password: process.env[E2E_USER_PASSWORD]!,
    });
    if (error) throw error;
    // Sem signOut: o padrão (global) derrubaria também a sessão do navegador.
    await provide(client);
  },
});

export { expect };
