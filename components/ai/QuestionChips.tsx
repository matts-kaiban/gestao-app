"use client";

import { useState, type ReactNode } from "react";
import { Icon } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { MAX_ANSWER_LENGTH } from "@/lib/ai/prompts/breakdown";
import type { ClassifyResult } from "@/lib/ai/schemas";
import { cn } from "@/lib/utils";

export type Question = ClassifyResult["questions"][number];

type QuestionChipsProps = {
  questions: Question[];
  pending?: boolean;
  /** Pergunta (texto) → resposta; só as respondidas. */
  onSubmit: (answers: Record<string, string>) => void;
  onSkip: () => void;
  extraAction?: ReactNode;
};

/**
 * Perguntas de um clique (IA3): um grupo de filter chips por pergunta, com
 * escolha única, e um campo para responder com outras palavras. Dá para pular.
 */
export function QuestionChips({
  questions,
  pending = false,
  onSubmit,
  onSkip,
  extraAction,
}: QuestionChipsProps) {
  const [chosen, setChosen] = useState<Record<string, string>>({});
  const [typed, setTyped] = useState<Record<string, string>>({});

  const answers = () => {
    const result: Record<string, string> = {};
    for (const q of questions) {
      const answer = (typed[q.id]?.trim() || chosen[q.id] || "").slice(
        0,
        MAX_ANSWER_LENGTH,
      );
      if (answer) result[q.text.slice(0, MAX_ANSWER_LENGTH)] = answer;
    }
    return result;
  };

  return (
    <div className="flex flex-col gap-4">
      {questions.map((q) => (
        <div
          key={q.id}
          role="group"
          aria-label={`Pergunta: ${q.text}`}
          className="flex flex-col gap-2"
        >
          <p className="text-xs font-semibold text-[#191c18]">{q.text}</p>
          <div className="flex flex-wrap gap-2">
            {q.options.map((option) => {
              const selected = !typed[q.id]?.trim() && chosen[q.id] === option;
              return (
                <button
                  key={option}
                  type="button"
                  aria-pressed={selected}
                  disabled={pending}
                  onClick={() => {
                    setChosen((c) => ({
                      ...c,
                      [q.id]: selected ? "" : option,
                    }));
                    setTyped((t) => ({ ...t, [q.id]: "" }));
                  }}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors cursor-pointer",
                    selected
                      ? "bg-[#191c18] text-white shadow-2xs"
                      : "bg-white text-[#191c18] shadow-2xs hover:bg-white/80",
                  )}
                >
                  {selected && (
                    <Icon name="check" size={20} className="text-white" />
                  )}
                  <span>{option}</span>
                </button>
              );
            })}
          </div>
          <Input
            aria-label={`Outra resposta: ${q.text}`}
            placeholder="Ou responda com suas palavras"
            maxLength={MAX_ANSWER_LENGTH}
            disabled={pending}
            value={typed[q.id] ?? ""}
            onChange={(e) =>
              setTyped((t) => ({ ...t, [q.id]: e.target.value }))
            }
            className="h-10 max-w-md rounded-[12px] border-black/5 bg-white px-3.5 text-xs text-[#191c18] placeholder:text-[#777b74]"
          />
        </div>
      ))}
      <div className="flex flex-wrap items-center gap-3 pt-1">
        <button
          type="button"
          disabled={pending}
          onClick={() => onSubmit(answers())}
          className="inline-flex items-center gap-1.5 rounded-full bg-[#191c18] px-4.5 py-2.5 text-xs font-medium text-white shadow-xs hover:bg-black transition-colors cursor-pointer disabled:opacity-50"
        >
          <Icon name="auto_awesome" size={20} className="text-white" />
          <span>Gerar etapas</span>
        </button>
        <button
          type="button"
          disabled={pending}
          onClick={onSkip}
          className="rounded-full px-3 py-2 text-xs font-medium text-[#191c18] hover:bg-black/5 transition-colors cursor-pointer disabled:opacity-50"
        >
          Pular
        </button>
        {extraAction}
      </div>
    </div>
  );
}
