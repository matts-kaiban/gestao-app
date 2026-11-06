import { describe, expect, it } from "vitest";
import {
  buildResumeNotePrompt,
  MAX_RESUME_EVENTS,
  toResumeEvents,
} from "@/lib/ai/prompts/resume-note";

const base = {
  projectName: "Site da Alfamarine",
  nextTaskTitle: "Versão mobile",
  previousNote: "Parei no wireframe",
};

describe("toResumeEvents", () => {
  it("resume os eventos de tarefa em frases e ignora reordenações", () => {
    const events = toResumeEvents(
      [
        { type: "created", task_id: "a", from_json: null, to_json: { title: "Nova" }, at: "2026-11-06T10:00:00Z" },
        { type: "status_changed", task_id: "b", from_json: { status: "doing" }, to_json: { status: "done" }, at: "2026-11-06T11:00:00Z" },
        { type: "moved", task_id: "b", from_json: { position: 1 }, to_json: { position: 0 }, at: "2026-11-06T11:01:00Z" },
        { type: "deleted", task_id: "c", from_json: { title: "Velha" }, to_json: null, at: "2026-11-06T12:00:00Z" },
        { type: "renamed", task_id: "b", from_json: { title: "Antes" }, to_json: { title: "Depois" }, at: "2026-11-06T12:30:00Z" },
      ],
      new Map([["b", "Wireframe"]]),
    );
    expect(events).toEqual([
      "Criou a tarefa “Nova”",
      "Concluiu a tarefa “Wireframe”",
      "Apagou a tarefa “Velha”",
      "Renomeou a tarefa “Antes” para “Depois”",
    ]);
  });
});

describe("buildResumeNotePrompt", () => {
  it("delimita o texto do usuário e inclui eventos, próxima tarefa e nota anterior", () => {
    const { prompt, context } = buildResumeNotePrompt({
      ...base,
      events: ["Concluiu a tarefa “Wireframe”"],
    });
    expect(prompt).toContain("<<<\nParei no wireframe\n>>>");
    expect(prompt).toContain("Concluiu a tarefa “Wireframe”");
    expect(prompt).toContain("Versão mobile");
    expect(prompt).toContain("Site da Alfamarine");
    expect(context.events).toHaveLength(1);
  });

  it("limita os eventos aos mais recentes", () => {
    const events = Array.from({ length: MAX_RESUME_EVENTS + 20 }, (_, i) => `Evento ${i}`);
    const { context, prompt } = buildResumeNotePrompt({ ...base, events });
    expect(context.events).toHaveLength(MAX_RESUME_EVENTS);
    expect(context.events.at(-1)).toBe(`Evento ${MAX_RESUME_EVENTS + 19}`);
    expect(prompt).not.toContain("Evento 0\n");
  });

  it("sem eventos, sem próxima tarefa e sem nota anterior, o prompt diz isso", () => {
    const { prompt } = buildResumeNotePrompt({
      projectName: "X",
      events: [],
      nextTaskTitle: null,
      previousNote: null,
    });
    expect(prompt).toContain("(nenhuma mudança registrada)");
    expect(prompt).toContain("(nenhuma tarefa aberta)");
    expect(prompt).toContain("(nenhuma nota anterior)");
  });
});
