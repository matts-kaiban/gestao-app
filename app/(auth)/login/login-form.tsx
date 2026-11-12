"use client";

import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { createBrowserSupabase } from "@/lib/supabase/client";

type Status =
  | { kind: "idle" }
  | { kind: "loading" }
  | { kind: "sent"; email: string }
  | { kind: "error"; message: string };

// A v1 entra só pelo link mágico por e-mail (decisão do Matheus). O Google volta
// com NEXT_PUBLIC_AUTH_GOOGLE=true, depois de configurar o provedor no Supabase.
const GOOGLE_ENABLED = process.env.NEXT_PUBLIC_AUTH_GOOGLE === "true";

function callbackUrl() {
  return `${window.location.origin}/auth/callback`;
}

export function LoginForm() {
  const searchParams = useSearchParams();
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<Status>(
    searchParams.get("erro")
      ? {
          kind: "error",
          message: "Não foi possível concluir o login. Tente novamente.",
        }
      : { kind: "idle" },
  );
  const loading = status.kind === "loading";

  async function signInWithGoogle() {
    setStatus({ kind: "loading" });
    const { error } = await createBrowserSupabase().auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: callbackUrl() },
    });
    if (error) {
      setStatus({
        kind: "error",
        message: "Não foi possível entrar com o Google. Tente novamente.",
      });
    }
  }

  async function sendMagicLink(event: React.SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    const address = email.trim();
    if (!address) {
      setStatus({ kind: "error", message: "Informe o seu e-mail." });
      return;
    }
    setStatus({ kind: "loading" });
    const { error } = await createBrowserSupabase().auth.signInWithOtp({
      email: address,
      options: { emailRedirectTo: callbackUrl(), shouldCreateUser: false },
    });
    if (error) {
      setStatus({
        kind: "error",
        message:
          error.status === 429
            ? "Muitas tentativas. Aguarde um pouco e tente de novo."
            : "Não foi possível enviar o link. Confira o e-mail e tente novamente.",
      });
      return;
    }
    setStatus({ kind: "sent", email: address });
  }

  return (
    <div className="flex flex-col gap-6">
      {GOOGLE_ENABLED && (
        <>
          <Button type="button" onClick={signInWithGoogle} disabled={loading}>
            <Icon name="login" size={20} />
            Entrar com Google
          </Button>

          <div
            className="flex items-center gap-3 text-body-s text-on-surface-variant"
            aria-hidden="true"
          >
            <span className="h-px flex-1 bg-outline-variant" />
            ou
            <span className="h-px flex-1 bg-outline-variant" />
          </div>
        </>
      )}

      <form onSubmit={sendMagicLink} className="flex flex-col gap-4" noValidate>
        <label className="flex flex-col gap-2 text-body-m text-on-surface">
          E-mail
          <Input
            type="email"
            name="email"
            autoComplete="email"
            inputMode="email"
            placeholder="voce@exemplo.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            aria-invalid={status.kind === "error" ? true : undefined}
            aria-describedby="login-status"
          />
        </label>
        <Button
          type="submit"
          variant={GOOGLE_ENABLED ? "tonal" : "filled"}
          disabled={loading}
          className="rounded-full bg-[#191c18] text-white hover:bg-black"
        >
          <Icon name="mail" size={20} />
          Receber link por e-mail
        </Button>
      </form>

      <p
        id="login-status"
        role={status.kind === "error" ? "alert" : "status"}
        className={
          status.kind === "error"
            ? "text-body-m text-error"
            : "text-body-m text-on-surface-variant"
        }
      >
        {status.kind === "sent"
          ? `Enviamos um link de acesso para ${status.email}. Abra o e-mail neste mesmo aparelho para entrar.`
          : status.kind === "error"
            ? status.message
            : ""}
      </p>
    </div>
  );
}
