import { beforeEach, describe, expect, it, vi } from "vitest";

// Sem cookies de sessão: o getUser do Supabase responde "sessão ausente" sem rede.
vi.mock("next/headers", () => ({
  cookies: async () => ({ getAll: () => [], set: () => {} }),
}));

import { isPublicPath } from "@/lib/supabase/proxy";
import { requireUser } from "@/lib/supabase/server";

describe("requireUser", () => {
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://127.0.0.1:54321");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "sb_publishable_teste");
  });

  it("sem sessão lança uma resposta 401 JSON em pt-BR", async () => {
    const thrown = await requireUser().then(
      () => null,
      (e: unknown) => e,
    );
    expect(thrown).toBeInstanceOf(Response);
    const response = thrown as Response;
    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: "Não autenticado" });
  });
});

describe("isPublicPath", () => {
  it.each(["/login", "/auth/callback", "/design", "/api/ai/classify"])(
    "%s dispensa sessão",
    (path) => expect(isPublicPath(path)).toBe(true),
  );
  it.each(["/", "/hoje", "/projetos/1", "/loginx", "/designer"])(
    "%s exige sessão",
    (path) => expect(isPublicPath(path)).toBe(false),
  );
});
