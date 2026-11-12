"use client";

import { useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import {
  buildExport,
  buildExportZip,
  exportFileName,
} from "@/lib/data/export";
import { createBrowserSupabase } from "@/lib/supabase/client";

type Progress = { done: number; total: number } | null;

/** Dispara o download de um blob com o nome dado. */
function download(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/**
 * "Exportar tudo": monta o .zip (dados.json + anexos) no próprio navegador e
 * baixa. Mostra o andamento dos arquivos e dá para cancelar.
 */
export function ExportAll() {
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState<Progress>(null);
  const controller = useRef<AbortController | null>(null);

  async function run() {
    const abort = new AbortController();
    controller.current = abort;
    setRunning(true);
    setProgress(null);
    try {
      const sb = createBrowserSupabase();
      const result = await buildExport(sb, {
        signal: abort.signal,
        onProgress: (done, total) => setProgress({ done, total }),
      });
      const zip = await buildExportZip(result);
      download(zip, exportFileName(new Date()));
      const failed = result.json.exportErrors.length;
      if (failed > 0)
        toast.warning(
          `Exportação pronta, mas ${failed} anexo(s) não puderam ser baixados. Veja "exportErrors" no dados.json.`,
        );
      else toast.success("Exportação pronta.");
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError")
        toast.message("Exportação cancelada.");
      else
        toast.error(
          `Não foi possível exportar: ${error instanceof Error ? error.message : "erro desconhecido"}`,
        );
    } finally {
      controller.current = null;
      setRunning(false);
      setProgress(null);
    }
  }

  return (
    <div className="flex flex-col items-start gap-3.5">
      <p className="text-xs leading-relaxed text-[#777b74]">
        Baixa um arquivo .zip com todos os seus projetos, tarefas, ideias e
        notas, para você ter uma cópia fora do app.
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() => void run()}
          disabled={running}
          className="inline-flex items-center gap-2 rounded-full bg-[#191c18] px-4.5 py-2.5 text-xs font-medium text-white shadow-xs hover:bg-black transition-colors cursor-pointer disabled:opacity-50"
        >
          <Icon name="download" size={20} className="text-white" />
          <span>Exportar tudo</span>
        </button>
        {running ? (
          <Button variant="outlined" onClick={() => controller.current?.abort()}>
            Cancelar
          </Button>
        ) : null}
      </div>
      {running ? (
        <p role="status" className="text-xs text-[#777b74]">
          {progress && progress.total > 0
            ? `Exportando… ${progress.done} de ${progress.total} arquivos`
            : "Exportando…"}
        </p>
      ) : null}
    </div>
  );
}
