import { createServerClient } from "@supabase/ssr";
import type { SupabaseClient, User } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import type { Database } from "./database.types";

/** Cliente Supabase para Server Components, Route Handlers e Server Actions. */
export async function createServerSupabase(): Promise<
  SupabaseClient<Database>
> {
  const cookieStore = await cookies();
  return createServerClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => cookieStore.getAll(),
        setAll(cookiesToSet) {
          try {
            for (const { name, value, options } of cookiesToSet) {
              cookieStore.set(name, value, options);
            }
          } catch {
            // Chamado de um Server Component (cookies somente leitura): o proxy
            // já renova a sessão, então dá para ignorar.
          }
        },
      },
    },
  );
}

/** Resposta 401 padrão das rotas de API sem sessão. */
export function unauthorizedResponse(): Response {
  return Response.json({ error: "Não autenticado" }, { status: 401 });
}

/**
 * Garante um usuário autenticado (validado no servidor do Supabase).
 * Sem sessão, lança uma `Response` 401 JSON: em Route Handlers, capture com
 * `if (e instanceof Response) return e;`. As páginas já são protegidas pelo proxy.
 */
export async function requireUser(): Promise<{
  supabase: SupabaseClient<Database>;
  user: User;
}> {
  const supabase = await createServerSupabase();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) throw unauthorizedResponse();
  return { supabase, user: data.user };
}
