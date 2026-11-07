"use client";

import { LinearProgress } from "@/components/m3/linear-progress";
import { Button } from "@/components/ui/button";
import { useStorageUsed } from "@/lib/data/hooks";
import { STORAGE_LIMIT_BYTES } from "@/lib/data/usage";
import { formatBytes, usagePercent } from "@/lib/format";

/** Espaço usado pelos anexos, de 1 GB do plano gratuito do Supabase. */
export function StorageUsage() {
  const { data: used, isPending, isError, refetch } = useStorageUsed();

  if (isPending)
    return (
      <p role="status" className="text-body-m text-on-surface-variant">
        Calculando o armazenamento…
      </p>
    );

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

  const percent = usagePercent(used, STORAGE_LIMIT_BYTES);
  return (
    <div className="flex flex-col gap-3">
      <p className="text-body-l">
        {formatBytes(used)} de {formatBytes(STORAGE_LIMIT_BYTES)}
      </p>
      <LinearProgress value={percent} label="Armazenamento usado" />
      <p className="text-body-s text-on-surface-variant">
        Conta só os arquivos anexados às tarefas (cada um de até 10 MB). Links
        não ocupam espaço.
      </p>
    </div>
  );
}
