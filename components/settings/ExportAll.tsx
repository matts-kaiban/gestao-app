import { Button, buttonVariants } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";

/** Vira `true` quando a rota `/api/export` existir (Tarefa 17). */
const EXPORT_AVAILABLE = false;

/** "Exportar tudo" (.zip com os dados). Desativado até a exportação existir. */
export function ExportAll() {
  return (
    <div className="flex flex-col items-start gap-3">
      <p className="text-body-m text-on-surface-variant">
        Baixa um arquivo .zip com todos os seus projetos, tarefas, ideias e
        notas, para você ter uma cópia fora do app.
      </p>
      {EXPORT_AVAILABLE ? (
        <a
          href="/api/export"
          download
          className={buttonVariants({ variant: "tonal" })}
        >
          <Icon name="upload_file" size={20} />
          Exportar tudo
        </a>
      ) : (
        <div className="flex flex-wrap items-center gap-3">
          <Button variant="tonal" disabled>
            <Icon name="upload_file" size={20} />
            Exportar tudo
          </Button>
          <span className="text-body-m text-on-surface-variant">
            Disponível em breve
          </span>
        </div>
      )}
    </div>
  );
}
