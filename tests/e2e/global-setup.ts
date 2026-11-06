import { randomBytes, randomUUID } from "node:crypto";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import type { FullConfig } from "@playwright/test";
import {
  AUTH_STATE_FILE,
  E2E_USER_EMAIL,
  E2E_USER_ID,
  E2E_USER_PASSWORD,
  testSupabaseEnv,
} from "./support/test-user";

type CookieToSet = {
  name: string;
  value: string;
  options: { path?: string; maxAge?: number; sameSite?: unknown };
};

/**
 * Cria um usuário descartável no projeto de TESTE, entra com ele e grava os
 * cookies de sessão no formato que o @supabase/ssr lê (gerados pelo próprio
 * createServerClient, sem codificação feita à mão).
 */
export default async function globalSetup(config: FullConfig) {
  rmSync(AUTH_STATE_FILE, { force: true });
  const env = testSupabaseEnv();
  if (!env) {
    console.warn(
      "[e2e] Sem SUPABASE_TEST_* (projeto de teste): specs autenticadas serão puladas.",
    );
    return;
  }

  const admin = createClient(env.url, env.secretKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const email = `e2e+${randomUUID()}@example.com`;
  const password = randomBytes(24).toString("base64url");
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });
  if (error || !data.user) throw error ?? new Error("createUser sem usuário");
  const userId = data.user.id;

  try {
    await writeSessionState(env, email, password, config);
  } catch (setupError) {
    // O teardown não roda se o setup falhar: apaga o usuário aqui para não vazar.
    const { error: deleteError } = await admin.auth.admin.deleteUser(userId);
    if (deleteError)
      console.error(
        `[e2e] Usuário de teste ${userId} não foi apagado.`,
        deleteError,
      );
    throw setupError;
  }
  process.env[E2E_USER_ID] = userId;
  process.env[E2E_USER_EMAIL] = email;
  process.env[E2E_USER_PASSWORD] = password;
}

/** Entra como o usuário e grava os cookies de sessão em AUTH_STATE_FILE. */
async function writeSessionState(
  env: NonNullable<ReturnType<typeof testSupabaseEnv>>,
  email: string,
  password: string,
  config: FullConfig,
) {
  // Pote de cookies em memória: o createServerClient escreve aqui ao entrar.
  const jar = new Map<string, CookieToSet>();
  const supabase = createServerClient(env.url, env.anonKey, {
    cookies: {
      getAll: () =>
        [...jar.values()].map(({ name, value }) => ({ name, value })),
      setAll(cookies: CookieToSet[]) {
        for (const cookie of cookies) {
          if (cookie.value) jar.set(cookie.name, cookie);
          else jar.delete(cookie.name);
        }
      },
    },
  });
  const { error: signInError } = await supabase.auth.signInWithPassword({
    email,
    password,
  });
  if (signInError) throw signInError;
  if (jar.size === 0) throw new Error("O login não gerou cookies de sessão");

  const { hostname } = new URL(
    config.projects[0].use.baseURL ?? "http://localhost",
  );
  const now = Math.floor(Date.now() / 1000);
  const storageState = {
    cookies: [...jar.values()].map(({ name, value, options }) => ({
      name,
      value,
      domain: hostname,
      path: options.path ?? "/",
      expires: options.maxAge ? now + options.maxAge : -1,
      httpOnly: false,
      secure: false,
      sameSite: "Lax" as const,
    })),
    origins: [],
  };
  mkdirSync(path.dirname(AUTH_STATE_FILE), { recursive: true });
  writeFileSync(AUTH_STATE_FILE, JSON.stringify(storageState));
}
