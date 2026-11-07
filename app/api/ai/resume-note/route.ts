import { z } from "zod";
import { assertProjectAiAllowed } from "@/lib/ai/guard";
import {
  buildResumeNotePrompt,
  MAX_RESUME_EVENTS,
  toResumeEvents,
} from "@/lib/ai/prompts/resume-note";
import { AiUnavailableError, generateStructured } from "@/lib/ai/provider";
import { resumeNoteSchema } from "@/lib/ai/schemas";
import { recordSuggestion } from "@/lib/data/ai-suggestions";
import { must, TASK_COLUMNS, toDomainStage, toDomainTask } from "@/lib/data/mappers";
import { nextTask } from "@/lib/domain/next-task";
import { requireUser } from "@/lib/supabase/server";

// Sem `runtime`/`dynamic`: com Cache Components (next.config.ts) essas opções não
// são aceitas. O runtime padrão já é Node.js e um POST nunca é cacheado.
// `maxDuration` é aceito: a IA tem no máximo AI_TOTAL_BUDGET_MS (50 s) somando
// Gemini e Groq; 60 s deixam folga para o Supabase. Precisa ser número literal.
export const maxDuration = 60;

const bodySchema = z.object({ projectId: z.uuid() });

/** A mensagem do plano ("o item continua na caixa") vale só para as rotas da caixa. */
const RESUME_NOTE_UNAVAILABLE_MESSAGE =
  "A IA gratuita atingiu o limite agora. Você pode escrever a nota.";

function jsonError(error: string, status: number): Response {
  return Response.json({ error }, { status });
}

/**
 * POST /api/ai/resume-note — `{projectId}` → `{text}`. Só sugere (IA10): a nota
 * só é gravada quando a pessoa salva no "Encerrar sessão". Usa só dados do
 * próprio projeto: eventos desde a última nota, a próxima tarefa e a nota anterior.
 */
export async function POST(request: Request): Promise<Response> {
  try {
    const { supabase } = await requireUser();

    const body: unknown = await request.json().catch(() => null);
    const parsed = bodySchema.safeParse(body);
    if (!parsed.success) return jsonError("Requisição inválida.", 400);
    const { projectId } = parsed.data;

    await assertProjectAiAllowed(supabase, projectId);

    const [project, stages, tasks, override, notes] = await Promise.all([
      supabase.from("projects").select("name").eq("id", projectId).single(),
      supabase.from("stages").select("*").eq("project_id", projectId),
      supabase.from("tasks").select(TASK_COLUMNS).eq("project_id", projectId),
      supabase
        .from("next_task_overrides")
        .select("task_id")
        .eq("project_id", projectId)
        .maybeSingle(),
      supabase
        .from("resume_notes")
        .select("text, created_at")
        .eq("project_id", projectId)
        .order("created_at", { ascending: false })
        .limit(1),
    ]);
    if (override.error) throw override.error;
    const domainTasks = must(tasks).map(toDomainTask);
    const previous = must(notes)[0] ?? null;

    // Eventos desde a última nota (dentro ou fora de uma sessão), os mais recentes.
    let eventsQuery = supabase
      .from("task_events")
      .select("type, task_id, from_json, to_json, at")
      .eq("project_id", projectId)
      .order("at", { ascending: false })
      .limit(MAX_RESUME_EVENTS);
    if (previous) eventsQuery = eventsQuery.gt("at", previous.created_at);
    const events = must(await eventsQuery).reverse();

    const next = nextTask(
      must(stages).map(toDomainStage),
      domainTasks,
      override.data?.task_id,
    );
    const built = buildResumeNotePrompt({
      projectName: must(project).name,
      events: toResumeEvents(
        events,
        new Map(domainTasks.map((t) => [t.id, t.title])),
      ),
      nextTaskTitle: next?.title ?? null,
      previousNote: previous?.text ?? null,
    });

    const generated = await generateStructured({
      route: "resume-note",
      schema: resumeNoteSchema,
      system: built.system,
      prompt: built.prompt,
    });

    await recordSuggestion(supabase, {
      kind: "resume-note",
      provider: generated.provider,
      model: generated.model,
      input: built.context,
      output: generated.data,
      usage: generated.usage,
      projectId,
    });

    return Response.json({ text: generated.data.text });
  } catch (e) {
    if (e instanceof Response) return e;
    if (e instanceof AiUnavailableError) {
      // Só provedor, modelo, motivo e status: nunca o texto do usuário.
      console.warn(`[ia] resume-note indisponível: ${e.summary}`);
      return jsonError(RESUME_NOTE_UNAVAILABLE_MESSAGE, 503);
    }
    console.error("[ia] resume-note falhou", e);
    return jsonError(
      "Não foi possível sugerir a nota agora. Tente de novo.",
      500,
    );
  }
}
