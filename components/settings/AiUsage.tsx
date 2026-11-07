"use client";

import { Button } from "@/components/ui/button";
import { useAiUsage } from "@/lib/data/hooks";

const PROVIDER_LABELS: Record<string, string> = {
  google: "Google (Gemini)",
  groq: "Groq",
  mock: "Simulação (testes)",
};

const providerLabel = (provider: string) =>
  PROVIDER_LABELS[provider] ?? provider;

const plural = (n: number) => `${n} ${n === 1 ? "chamada" : "chamadas"}`;

/** Chamadas de IA do mês por provedor e o aviso de privacidade do nível gratuito (TRD 5.4). */
export function AiUsage() {
  const { data, isPending, isError, refetch } = useAiUsage();

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <h3 className="text-title-m">Chamadas neste mês</h3>
        {isPending ? (
          <p role="status" className="text-body-m text-on-surface-variant">
            Carregando o uso da IA…
          </p>
        ) : isError ? (
          <div role="alert" className="flex flex-col items-start gap-3">
            <p className="text-body-m text-error">
              Não foi possível carregar o uso da IA.
            </p>
            <Button variant="tonal" onClick={() => void refetch()}>
              Tentar de novo
            </Button>
          </div>
        ) : data.calls === 0 ? (
          <p className="text-body-m text-on-surface-variant">
            Nenhuma chamada de IA neste mês.
          </p>
        ) : (
          <>
            <p className="text-body-l">
              {plural(data.calls)} no total
            </p>
            <ul className="flex flex-col gap-1">
              {Object.entries(data.byProvider).map(([provider, calls]) => (
                <li
                  key={provider}
                  className="flex items-center justify-between gap-3 text-body-m"
                >
                  <span>{providerLabel(provider)}</span>
                  <span className="text-on-surface-variant">{plural(calls)}</span>
                </li>
              ))}
            </ul>
          </>
        )}
        <p className="text-body-s text-on-surface-variant">
          O mês vai do dia 1 ao último dia, no horário de Brasília. Os limites
          do Gemini e do Groq são por minuto e por dia, definidos por eles. Se
          os dois esgotarem, a ideia espera na caixa de entrada.
        </p>
      </div>

      <div className="flex flex-col gap-2 rounded-m3-md bg-surface-container-low p-4">
        <h3 className="text-title-m">Privacidade no nível gratuito</h3>
        <p className="text-body-m text-on-surface-variant">
          No plano gratuito, o Google pode usar o que é enviado à IA para
          melhorar os produtos dele. É a troca pelo “grátis”: as ideias e
          tarefas enviadas para a quebra em etapas podem ser lidas por esse
          processo. Para projetos pessoais isso costuma ser aceitável.
        </p>
        <p className="text-body-m text-on-surface-variant">
          Em freelas com informação sensível de cliente, ligue a opção “Não
          enviar para a IA” no projeto e evite dados confidenciais nos textos
          que você captura.
        </p>
      </div>
    </div>
  );
}
