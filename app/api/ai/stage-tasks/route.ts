import { z } from "zod";
import { assertProjectAiAllowed } from "@/lib/ai/guard";
import { sanitizeTaskListResult } from "@/lib/ai/prompts/split-task";
import { buildStageTasksPrompt } from "@/lib/ai/prompts/stage-tasks";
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

const bodySchema = z.object({ projectId: z.uuid(), stageId: z.uuid() });

/** Tarefas lidas do projeto para o contexto (o prompt ainda corta por etapa). */
const MAX_TASK_ROWS = 500;

function jsonError(error: string, status: number): Response {
  return Response.json({ error }, { status });
}

/**
 * POST /api/ai/stage-tasks — `{projectId, stageId}` → `{suggestionId, result}`
 * (IA9). Só sugere (IA10): as tarefas só são criadas quando a pessoa confirma
 * a revisão (`addTasksToStage`). Projeto "Não enviar para a IA" → 403.
 */
export async function POST(request: Request): Promise<Response> {
  try {
    const { supabase } = await requireUser();

    const body: unknown = await request.json().catch(() => null);
    const parsed = bodySchema.safeParse(body);
    if (!parsed.success) return jsonError("Requisição inválida.", 400);
    const { projectId, stageId } = parsed.data;

    await assertProjectAiAllowed(supabase, projectId);

    const [project, stages, tasks] = await Promise.all([
      supabase
        .from("projects")
        .select("name")
        .eq("id", projectId)
        .single()
        .then(must),
      supabase
        .from("stages")
        .select("id, name")
        .eq("project_id", projectId)
        .order("position")
        .order("id")
        .then(must),
      supabase
        .from("tasks")
        .select("stage_id, title, status")
        .eq("project_id", projectId)
        .not("stage_id", "is", null)
        .is("recurrence", null)
        .order("position")
        .limit(MAX_TASK_ROWS)
        .then(must),
    ]);
    const targetIndex = stages.findIndex((s) => s.id === stageId);
    if (targetIndex === -1) return jsonError("Etapa não encontrada.", 404);

    const built = buildStageTasksPrompt({
      projectName: project.name,
      stages: stages.map((stage) => ({
        name: stage.name,
        tasks: tasks
          .filter((t) => t.stage_id === stage.id)
          .map((t) => ({ title: t.title, done: t.status === "done" })),
      })),
      targetIndex,
    });
    const generated = await generateStructured({
      route: "stage-tasks",
      schema: taskListSchema,
      system: built.system,
      prompt: built.prompt,
    });
    const result = sanitizeTaskListResult(generated.data);

    const suggestionId = await recordSuggestion(supabase, {
      kind: "stage-tasks",
      provider: generated.provider,
      model: generated.model,
      input: built.context,
      output: result,
      usage: generated.usage,
      projectId,
    });

    return Response.json({ suggestionId, result });
  } catch (e) {
    if (e instanceof Response) return e;
    if (e instanceof AiUnavailableError) {
      // Só provedor, modelo, motivo e status: nunca o texto do usuário.
      console.warn(`[ia] stage-tasks indisponível: ${e.summary}`);
      return jsonError(AI_UNAVAILABLE_RETRY_MESSAGE, 503);
    }
    console.error("[ia] stage-tasks falhou", e);
    return jsonError(
      "Não foi possível sugerir tarefas agora. Tente de novo.",
      500,
    );
  }
}
