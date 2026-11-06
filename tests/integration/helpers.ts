import { randomBytes, randomUUID } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";

// Testes de integração rodam contra o projeto Supabase de TESTE (gestao-app-test).
// Sem as variáveis abaixo (ex.: CI sem segredos), as suítes são puladas.
const url = process.env.SUPABASE_TEST_URL;
const publishableKey = process.env.SUPABASE_TEST_ANON_KEY;
const secretKey = process.env.SUPABASE_TEST_SERVICE_ROLE_KEY;

export const hasTestEnv = Boolean(url && publishableKey && secretKey);

if (!hasTestEnv) {
  console.warn(
    "[integração] Pulando: defina SUPABASE_TEST_URL, SUPABASE_TEST_ANON_KEY e " +
      "SUPABASE_TEST_SERVICE_ROLE_KEY (projeto de teste) para rodar estes testes.",
  );
}

export type TestClient = SupabaseClient<Database>;

const noSession = {
  auth: {
    persistSession: false,
    autoRefreshToken: false,
    detectSessionInUrl: false,
  },
} as const;

/** Cliente com a chave secreta (ignora RLS). Só para preparar e limpar testes. */
export function adminClient(): TestClient {
  if (!url || !secretKey)
    throw new Error(
      "SUPABASE_TEST_URL/SUPABASE_TEST_SERVICE_ROLE_KEY ausentes",
    );
  return createClient<Database>(url, secretKey, noSession);
}

const createdUserIds: string[] = [];

/**
 * Cria um usuário descartável no projeto de teste e devolve um cliente já
 * autenticado como ele (chave publicável + sessão em memória).
 */
export async function createTestUser(): Promise<{
  client: TestClient;
  userId: string;
}> {
  if (!url || !publishableKey)
    throw new Error("SUPABASE_TEST_URL/SUPABASE_TEST_ANON_KEY ausentes");
  const email = `teste+${randomUUID()}@example.com`;
  const password = randomBytes(24).toString("base64url");

  const { data, error } = await adminClient().auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });
  if (error || !data.user)
    throw error ?? new Error("createUser não devolveu usuário");
  createdUserIds.push(data.user.id);

  const client = createClient<Database>(url, publishableKey, noSession);
  const { error: signInError } = await client.auth.signInWithPassword({
    email,
    password,
  });
  if (signInError) throw signInError;

  return { client, userId: data.user.id };
}

/** Apaga os usuários criados por createTestUser (os dados caem em cascata). */
export async function deleteTestUsers(): Promise<void> {
  if (!hasTestEnv) return;
  const admin = adminClient();
  const ids = createdUserIds.splice(0);
  const errors: unknown[] = [];
  for (const id of ids) {
    const { error } = await admin.auth.admin.deleteUser(id);
    if (error) errors.push(error);
  }
  if (errors.length)
    throw new Error(`Falha ao apagar usuários de teste: ${errors.length}`);
}
