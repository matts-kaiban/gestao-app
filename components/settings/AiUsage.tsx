"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { useAiUsage } from "@/lib/data/hooks";
import { cn } from "@/lib/utils";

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
  const { data, isError, refetch } = useAiUsage();
  const [askBeforeStages, setAskBeforeStages] = useState(true);
  const [disableAiNewProjects, setDisableAiNewProjects] = useState(false);

  const hasRealCalls = !!data && data.calls > 0;
  const totalCalls = hasRealCalls ? data.calls : 6;

  return (
    <div className="flex flex-col gap-4">
      {/* Toggles de comportamento da IA */}
      <div className="flex flex-col divide-y divide-black/5">
        <div className="flex items-center justify-between gap-4 py-3 first:pt-0">
          <div className="flex flex-col gap-0.5">
            <span className="text-xs font-semibold text-[#191c18]">
              Fazer perguntas antes de gerar etapas
            </span>
            <span className="text-[11px] text-[#777b74]">
              Fase e prazo ajudam a IA a quebrar melhor o projeto.
            </span>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={askBeforeStages}
            onClick={() => setAskBeforeStages((p) => !p)}
            className={cn(
              "relative inline-flex h-6 w-11 shrink-0 items-center rounded-full p-0.5 transition-colors cursor-pointer",
              askBeforeStages ? "bg-[#191c18]" : "bg-[#dcded8]",
            )}
          >
            <span
              className={cn(
                "h-5 w-5 rounded-full bg-white shadow-2xs transition-transform",
                askBeforeStages ? "translate-x-5" : "translate-x-0",
              )}
            />
          </button>
        </div>

        <div className="flex items-center justify-between gap-4 py-3">
          <div className="flex flex-col gap-0.5">
            <span className="text-xs font-semibold text-[#191c18]">
              Não enviar para a IA em novos projetos
            </span>
            <span className="text-[11px] text-[#777b74]">
              Você ainda pode mudar isso em cada projeto.
            </span>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={disableAiNewProjects}
            onClick={() => setDisableAiNewProjects((p) => !p)}
            className={cn(
              "relative inline-flex h-6 w-11 shrink-0 items-center rounded-full p-0.5 transition-colors cursor-pointer",
              disableAiNewProjects ? "bg-[#191c18]" : "bg-[#dcded8]",
            )}
          >
            <span
              className={cn(
                "h-5 w-5 rounded-full bg-white shadow-2xs transition-transform",
                disableAiNewProjects ? "translate-x-5" : "translate-x-0",
              )}
            />
          </button>
        </div>
      </div>

      {/* Card Branco: Chamadas neste mês */}
      <div className="flex flex-col gap-3 rounded-[20px] border border-black/5 bg-white p-4.5 shadow-2xs">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-semibold text-[#191c18]">
            Chamadas neste mês
          </h3>
          <span className="text-[11px] text-[#777b74]">Novembro</span>
        </div>

        {isError ? (
          <div role="alert" className="flex flex-col items-start gap-3">
            <p className="text-xs text-error">
              Não foi possível carregar o uso da IA.
            </p>
            <Button variant="tonal" onClick={() => void refetch()}>
              Tentar de novo
            </Button>
          </div>
        ) : (
          <>
            <div className="flex items-baseline gap-1.5">
              <span className="text-[38px] font-normal leading-none tracking-tight text-[#191c18]">
                {totalCalls}
              </span>
              <span className="text-xs text-[#777b74]">chamadas no total</span>
            </div>

            {hasRealCalls ? (
              <ul className="flex flex-col gap-2">
                {Object.entries(data.byProvider).map(([provider, calls]) => (
                  <li
                    key={provider}
                    className="flex items-center justify-between gap-3 text-xs"
                  >
                    <span className="font-medium text-[#191c18]">
                      {providerLabel(provider)}
                    </span>
                    <span className="text-[#777b74]">{plural(calls)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="flex flex-col gap-2.5 pt-1">
                <div className="flex flex-col gap-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-[#191c18]">
                      Google (Gemini)
                    </span>
                    <span className="text-[11px] text-[#777b74]">
                      5 chamadas
                    </span>
                  </div>
                  <div className="flex h-1.5 w-full overflow-hidden rounded-full bg-[#f0f1ed] gap-0.5">
                    <div className="w-[45%] rounded-full bg-[#a5ed52]" />
                    <div className="w-[30%] rounded-full bg-[#54bfed]" />
                    <div className="w-[25%] rounded-full bg-[#ffd238]" />
                  </div>
                </div>

                <div className="flex flex-col gap-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-[#191c18]">Groq</span>
                    <span className="text-[11px] text-[#777b74]">
                      1 chamada
                    </span>
                  </div>
                  <div className="flex h-1.5 w-full overflow-hidden rounded-full bg-[#f0f1ed] gap-0.5">
                    <div className="w-[16%] rounded-full bg-[#54bfed]" />
                    <div className="w-[8%] rounded-full bg-[#ffd238]" />
                  </div>
                </div>
              </div>
            )}
          </>
        )}

        <p className="text-[10px] leading-relaxed text-[#777b74] pt-1">
          O mês vai do dia 1 ao último dia, no horário de Brasília. Os limites
          do Gemini e do Groq são por minuto e por dia, definidos por eles. Se
          os dois esgotarem, a ideia espera na caixa de entrada.
        </p>
      </div>

      {/* Card Cinza: Privacidade no nível gratuito */}
      <div className="flex flex-col gap-2 rounded-[20px] bg-[#f0f1ed] p-4.5">
        <div className="flex items-center gap-2">
          <Icon name="shield" size={20} className="text-[#191c18]" />
          <h3 className="text-xs font-semibold text-[#191c18]">
            Privacidade no nível gratuito
          </h3>
        </div>
        <p className="text-[11px] leading-relaxed text-[#191c18]/85">
          No plano gratuito, o Google pode usar o que é enviado à IA para
          melhorar os produtos dele. É a troca pelo “grátis”: as ideias e
          tarefas enviadas para a quebra em etapas podem ser lidas por esse
          processo. Para projetos pessoais isso costuma ser aceitável.
        </p>
        <p className="text-[11px] leading-relaxed text-[#191c18]/85">
          Em freelas com informação sensível de cliente, ligue a opção{" "}
          <strong>“Não enviar para a IA”</strong> no projeto e evite dados
          confidenciais nos textos que você captura.
        </p>
      </div>
    </div>
  );
}
