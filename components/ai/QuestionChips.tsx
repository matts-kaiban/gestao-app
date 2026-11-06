"use client";

import { useState } from "react";
import { Chip } from "@/components/m3/chip";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { MAX_ANSWER_LENGTH } from "@/lib/ai/prompts/breakdown";
import type { ClassifyResult } from "@/lib/ai/schemas";

export type Question = ClassifyResult["questions"][number];

type QuestionChipsProps = {
  questions: Question[];
  pending?: boolean;
  /** Pergunta (texto) → resposta; só as respondidas. */
  onSubmit: (answers: Record<string, string>) => void;
  onSkip: () => void;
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
          <p className="text-body-m">{q.text}</p>
          <div className="flex flex-wrap gap-2">
            {q.options.map((option) => {
              const selected = !typed[q.id]?.trim() && chosen[q.id] === option;
              return (
                <Chip
                  key={option}
                  variant="filter"
                  selected={selected}
                  disabled={pending}
                  onClick={() => {
                    setChosen((c) => ({
                      ...c,
                      [q.id]: selected ? "" : option,
                    }));
                    setTyped((t) => ({ ...t, [q.id]: "" }));
                  }}
                >
                  {option}
                </Chip>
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
            className="h-10 max-w-sm px-3 text-body-m"
          />
        </div>
      ))}
      <div className="flex flex-wrap gap-2">
        <Button disabled={pending} onClick={() => onSubmit(answers())}>
          <Icon name="auto_awesome" size={20} />
          Gerar etapas
        </Button>
        <Button variant="text" disabled={pending} onClick={onSkip}>
          Pular
        </Button>
      </div>
    </div>
  );
}
