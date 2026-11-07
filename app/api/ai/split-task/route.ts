import { z } from "zod";
import { assertProjectAiAllowed } from "@/lib/ai/guard";
import {
  buildSplitTaskPrompt,
  sanitizeTaskListResult,
} from "@/lib/ai/prompts/split-task";
import {
  AI_UNAVAILABLE_RETRY_MESSAGE,
  AiUnavailableError,
  generateStructured,
} from "@/lib/ai/provider";
import { taskListSchema } from "@/lib/ai/schemas";
import { recordSuggestion } from "@/lib/data/ai-suggestions";
import { must } from "@/lib/data/mappers";
import { requireUser } from "@/lib/supabase/server";

// Sem `runtime`/`dynamic`: com Cache Components (next.config.ts) essas opções não
// são aceitas. O runtime padrão já é Node.js e um POST nunca é cacheado.
// `maxDuration` é aceito: a IA tem no máximo AI_TOTAL_BUDGET_MS (50 s) somando
// Gemini e Groq; 60 s deixam folga para o Supabase. Precisa ser número literal.
export const maxDuration = 60;

const bodySchema = z.object({ taskId: z.uuid() });

/** Outras tarefas da etapa mostradas à IA (para não repetir). */
const MAX_SIBLINGS = 30;

function jsonError(error: string, status: number): Response {
  return Response.json({ error }, { status });
}

/**
 * POST /api/ai/split-task — `{taskId}` → `{suggestionId, result}` (IA9). Só
 * sugere (IA10): a troca da tarefa pelas partes só acontece quando a pessoa
 * confirma a revisão (`splitTask`). Projeto "Não enviar para a IA" → 403.
 */
export async function POST(request: Request): Promise<Response> {
  try {
    const { supabase } = await requireUser();

    const body: unknown = await request.json().catch(() => null);
    const parsed = bodySchema.safeParse(body);
    if (!parsed.success) return jsonError("Requisição inválida.", 400);

    const { data: task, error } = await supabase
      .from("tasks")
      .select(
        "id, title, weight, project_id, stage_id, recurrence, description_text",
      )
      .eq("id", parsed.data.taskId)
      .maybeSingle();
    if (error) throw error;
    if (!task) return jsonError("Tarefa não encontrada.", 404);
    if (!task.project_id)
      return jsonError("Só dá para dividir tarefas de um projeto.", 400);
    if (task.recurrence !== null)
      return jsonError("Tarefas que se repetem não podem ser divididas.", 400);

    await assertProjectAiAllowed(supabase, task.project_id);

    const [project, stage, siblings] = await Promise.all([
      supabase
        .from("projects")
        .select("name")
        .eq("id", task.project_id)
        .single()
        .then(must),
      task.stage_id
        ? supabase
            .from("stages")
            .select("name")
            .eq("id", task.stage_id)
            .single()
            .then(must)
        : null,
      task.stage_id
        ? supabase
            .from("tasks")
            .select("title")
            .eq("stage_id", task.stage_id)
            .neq("id", task.id)
            .is("recurrence", null)
            .order("position")
            .limit(MAX_SIBLINGS)
            .then(must)
        : [],
    ]);

    const built = buildSplitTaskPrompt({
      projectName: project.name,
      stageName: stage?.name ?? null,
      task: {
        title: task.title,
        weight: task.weight,
        description: task.description_text,
      },
      siblings: siblings.map((s) => s.title),
    });
    const generated = await generateStructured({
      route: "split-task",
      schema: taskListSchema,
      system: built.system,
      prompt: built.prompt,
    });
    const result = sanitizeTaskListResult(generated.data);

    const suggestionId = await recordSuggestion(supabase, {
      kind: "split-task",
      provider: generated.provider,
      model: generated.model,
      input: built.context,
      output: result,
      usage: generated.usage,
      projectId: task.project_id,
    });

    return Response.json({ suggestionId, result });
  } catch (e) {
    if (e instanceof Response) return e;
    if (e instanceof AiUnavailableError) {
      // Só provedor, modelo, motivo e status: nunca o texto do usuário.
      console.warn(`[ia] split-task indisponível: ${e.summary}`);
      return jsonError(AI_UNAVAILABLE_RETRY_MESSAGE, 503);
    }
    console.error("[ia] split-task falhou", e);
    return jsonError(
      "Não foi possível dividir a tarefa agora. Tente de novo.",
      500,
    );
  }
}
