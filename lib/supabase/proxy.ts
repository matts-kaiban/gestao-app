import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import type { Database } from "./database.types";

const PUBLIC_PREFIXES = ["/login", "/auth", "/design", "/workspace-preview"];
const PUBLIC_FILES = ["/manifest.webmanifest", "/manifest.json", "/sw.js"];

/** Rotas que dispensam sessão. `/api/*` não é redirecionada: usa `requireUser()`. */
export function isPublicPath(pathname: string): boolean {
  if (pathname.startsWith("/api/") || pathname === "/api") return true;
  if (PUBLIC_FILES.includes(pathname)) return true;
  return PUBLIC_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

/** Renova a sessão (cookies) e manda para /login quem não tem sessão. */
export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });

  // Public preview pages remain available before local Supabase credentials are set.
  if (
    isPublicPath(request.nextUrl.pathname) &&
    (!process.env.NEXT_PUBLIC_SUPABASE_URL ||
      !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)
  ) {
    return response;
  }

  const supabase = createServerClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll(cookiesToSet) {
          for (const { name, value } of cookiesToSet) {
            request.cookies.set(name, value);
          }
          response = NextResponse.next({ request });
          for (const { name, value, options } of cookiesToSet) {
            response.cookies.set(name, value, options);
          }
        },
      },
    },
  );

  // Não coloque lógica entre createServerClient e getClaims: é ele que renova a sessão.
  const { data } = await supabase.auth.getClaims();
  const signedIn = !!data?.claims;

  if (!signedIn && !isPublicPath(request.nextUrl.pathname)) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = "";
    const redirect = NextResponse.redirect(url);
    // Preserva cookies renovados/limpos pelo Supabase.
    for (const cookie of response.cookies.getAll()) {
      redirect.cookies.set(cookie);
    }
    return redirect;
  }

  return response;
}
