import { z } from "zod";
import {
  buildBreakdownPrompt,
  structureLines,
  type BreakdownContext,
  type BreakdownPromptInput,
} from "./breakdown";

// Limites da versão anterior aceita pela rota (vem do navegador, editada).
const MAX_NAME = 200;
const MAX_STAGES = 15;
const MAX_TASKS_PER_STAGE = 30;

/**
 * Versão anterior mandada no "Pedir outra versão": a estrutura como está na
 * tela (já editada). É uma `BreakdownResult` mais tolerante: etapas novas não
 * têm semanas e uma etapa pode estar vazia. Só vai para o prompt, nunca é gravada
 * como projeto.
 */
export const previousBreakdownSchema = z.object({
  name: z.string().trim().max(MAX_NAME),
  categoryId: z.string().nullish(),
  deadline: z.string().max(10).nullish(),
  stages: z
    .array(
      z.object({
        name: z.string().trim().max(MAX_NAME),
        estWeeks: z.number().positive().max(520).nullish(),
        tasks: z
          .array(
            z.object({
              title: z.string().trim().max(300),
              weight: z.literal([1, 2, 3]),
            }),
          )
          .max(MAX_TASKS_PER_STAGE),
      }),
    )
    .max(MAX_STAGES),
});

export type PreviousBreakdown = z.infer<typeof previousBreakdownSchema>;

export type RegenerateContext = BreakdownContext & {
  previous: PreviousBreakdown;
};

/**
 * Prompt do "Pedir outra versão" (`regenerate`): o mesmo da `breakdown` mais a
 * versão anterior (texto que a pessoa pode ter editado, por isso delimitado) e
 * o pedido de uma estrutura realmente diferente. Função pura.
 */
export function buildRegeneratePrompt(
  input: BreakdownPromptInput & { previous: PreviousBreakdown },
): { system: string; prompt: string; context: RegenerateContext } {
  const previous = input.previous;
  const section = `Versão anterior (já mostrada à pessoa, entre as marcas). Ela pediu outra versão:
<<<
Projeto: ${previous.name || "(sem nome)"}
${previous.stages.length ? structureLines(previous.stages) : "  (sem etapas)"}
>>>
Faça uma versão realmente diferente: outra forma de dividir o trabalho em etapas (outra ordem, outro agrupamento ou outro método), não só trocar palavras. Mantenha o que for indispensável para a ideia, mas não repita a mesma estrutura.`;

  const built = buildBreakdownPrompt(input, [section]);
  return {
    system: built.system,
    prompt: built.prompt,
    context: { ...built.context, previous },
  };
}
