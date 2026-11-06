import path from "node:path";

/** Sessão do usuário de teste no formato `storageState` do Playwright (fora do git). */
export const AUTH_STATE_FILE = path.resolve(
  import.meta.dirname,
  "../../../playwright/.auth/user.json",
);

// O global setup preenche estas variáveis no processo principal; os workers as herdam.
export const E2E_USER_ID = "E2E_USER_ID";
export const E2E_USER_EMAIL = "E2E_USER_EMAIL";
export const E2E_USER_PASSWORD = "E2E_USER_PASSWORD";

export function testSupabaseEnv() {
  const url = process.env.SUPABASE_TEST_URL;
  const anonKey = process.env.SUPABASE_TEST_ANON_KEY;
  const secretKey = process.env.SUPABASE_TEST_SERVICE_ROLE_KEY;
  return url && anonKey && secretKey ? { url, anonKey, secretKey } : null;
}
