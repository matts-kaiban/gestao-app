import { rmSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import {
  AUTH_STATE_FILE,
  E2E_USER_ID,
  testSupabaseEnv,
} from "./support/test-user";

/** Apaga o usuário descartável (os dados dele caem em cascata) e a sessão gravada. */
export default async function globalTeardown() {
  rmSync(AUTH_STATE_FILE, { force: true });
  const env = testSupabaseEnv();
  const userId = process.env[E2E_USER_ID];
  if (!env || !userId) return;

  const admin = createClient(env.url, env.secretKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { error } = await admin.auth.admin.deleteUser(userId);
  if (error) throw error;
}
