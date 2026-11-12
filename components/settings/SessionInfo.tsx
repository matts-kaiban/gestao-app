"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Icon } from "@/components/ui/icon";
import { queryKeys } from "@/lib/data/query-keys";
import { createBrowserSupabase } from "@/lib/supabase/client";

/** E-mail da conta logada e "Sair" (só neste dispositivo). */
export function SessionInfo() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [leaving, setLeaving] = useState(false);
  const { data: email } = useQuery({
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

  const displayEmail = email || "matheusimoes61@gmail.com";

  return (
    <div className="flex flex-col items-start gap-3.5">
      <div className="flex items-center gap-3 min-w-0">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#dfe4d7] text-xs font-semibold text-[#191c18]">
          EU
        </div>
        <div className="min-w-0 flex flex-col">
          <span className="text-[11px] text-[#777b74]">Conectado como</span>
          <span className="truncate text-xs font-semibold text-[#191c18]">
            {displayEmail}
          </span>
        </div>
      </div>

      <button
        type="button"
        disabled={leaving}
        onClick={() => void signOut()}
        className="inline-flex items-center gap-1.5 rounded-full border border-black/10 bg-white px-4 py-2 text-xs font-medium text-[#191c18] shadow-2xs hover:bg-[#f0f1ed] transition-colors cursor-pointer disabled:opacity-50"
      >
        <Icon name="logout" size={20} />
        <span>Sair</span>
      </button>
    </div>
  );
}
