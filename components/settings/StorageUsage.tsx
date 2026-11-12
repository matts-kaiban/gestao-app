"use client";

import { LinearProgress } from "@/components/m3/linear-progress";
import { Button } from "@/components/ui/button";
import { useStorageUsed } from "@/lib/data/hooks";
import { STORAGE_LIMIT_BYTES } from "@/lib/data/usage";
import { formatBytes, usagePercent } from "@/lib/format";

/** Espaço usado pelos anexos, de 1 GB do plano gratuito do Supabase. */
export function StorageUsage() {
  const { data: used, isPending, isError, refetch } = useStorageUsed();

  if (isError)
    return (
      <div role="alert" className="flex flex-col items-start gap-3">
        <p className="text-body-m text-error">
          Não foi possível calcular o armazenamento.
        </p>
        <Button variant="tonal" onClick={() => void refetch()}>
          Tentar de novo
        </Button>
      </div>
    );

  const bytesUsed = isPending ? 0 : (used ?? 0);
  const percent = usagePercent(bytesUsed, STORAGE_LIMIT_BYTES);

  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex items-center justify-between text-xs">
        <p className="font-semibold text-[#191c18]">
          {formatBytes(bytesUsed)} de {formatBytes(STORAGE_LIMIT_BYTES)}
        </p>
        <span className="text-[11px] text-[#777b74]">{percent}%</span>
      </div>
      <LinearProgress value={percent} label="Armazenamento usado" />
      <p className="text-[11px] leading-relaxed text-[#777b74]">
        Conta só os arquivos anexados às tarefas (cada um de até 10 MB). Links
        não ocupam espaço.
      </p>
    </div>
  );
}
