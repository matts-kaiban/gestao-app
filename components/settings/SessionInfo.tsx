"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { queryKeys } from "@/lib/data/query-keys";
import { createBrowserSupabase } from "@/lib/supabase/client";

/** E-mail da conta logada e "Sair" (só neste dispositivo). */
export function SessionInfo() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [leaving, setLeaving] = useState(false);
  const { data: email, isPending } = useQuery({
    queryKey: queryKeys.auth.user,
    queryFn: async () => {
      const { data, error } = await createBrowserSupabase().auth.getUser();
      if (error) throw error;
      return data.user.email ?? "";
    },
  });

  const signOut = async () => {
    setLeaving(true);
    const { error } = await createBrowserSupabase().auth.signOut({
      scope: "local",
    });
    if (error) {
      setLeaving(false);
      toast.error("Não foi possível sair.");
      return;
    }
    // Nenhum dado da conta fica no cache do app depois de sair.
    queryClient.clear();
    router.replace("/login");
  };

  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <p className="min-w-0 text-body-l break-all">
        {isPending ? (
          <span className="text-on-surface-variant">Carregando…</span>
        ) : (
          <>
            <span className="text-on-surface-variant">Conectado como </span>
            {email}
          </>
        )}
      </p>
      <Button variant="outlined" disabled={leaving} onClick={() => void signOut()}>
        <Icon name="logout" size={20} />
        Sair
      </Button>
    </div>
  );
}
