"use client";

import { useRouter } from "next/navigation";
import { useId, useState, type FormEvent, type ReactNode } from "react";
import { toast } from "sonner";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Icon } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { aiErrorMessage, type BreakdownResponse } from "@/lib/ai/client";
import type { ClassifyResult } from "@/lib/ai/schemas";
import {
  useBreakdown,
  useClassify,
  useProcessInbox,
  useProjects,
} from "@/lib/data/hooks";
import type { InboxRow } from "@/lib/data/inbox";
import type { StructureInput } from "@/lib/data/projects";
import type { Weight } from "@/lib/domain/types";
import { cn } from "@/lib/utils";
import { BreakdownReview } from "./BreakdownReview";
import { QuestionChips } from "./QuestionChips";

type ProcessInboxItemProps = {
  item: InboxRow;
  /** Sai do processamento (volta para a caixa sem `?processar`). */
  onClose: () => void;
};

/**
 * Processamento de um item da caixa com a IA gratuita (IA1–IA10):
 * classify → tarefa (formulário) ou projeto (perguntas → breakdown → revisão).
 * Nada é criado sem confirmação; se a IA falhar, o item fica na caixa.
 */
export function ProcessInboxItem({ item, onClose }: ProcessInboxItemProps) {
  const router = useRouter();
  const classify = useClassify(item.id);
  const breakdown = useBreakdown();
  const regenerate = useBreakdown();
  const processInbox = useProcessInbox();
  /** Escolha da pessoa por cima da IA ("Na verdade é…"). */
  const [kind, setKind] = useState<ClassifyResult["kind"] | null>(null);
  /** Última "outra versão" aceita da IA; vale por cima da 1ª quebra. */
  const [regenerated, setRegenerated] = useState<BreakdownResponse | null>(
    null,
  );

  const classified = classify.data?.result;
  const currentKind = kind ?? classified?.kind;
  const suggestion = regenerated ?? breakdown.data;

  const runBreakdown = (answers: Record<string, string>) => {
    setRegenerated(null);
    breakdown.mutate({
      inboxItemId: item.id,
      answers,
      ...(classified?.categoryId ? { categoryId: classified.categoryId } : {}),
    });
  };

  // A revisão atual fica na tela enquanto a outra versão é gerada; se falhar,
  // só aparece o aviso e nada se perde.
  const requestAnotherVersion = (previous: StructureInput) => {
    if (!breakdown.variables) return;
    regenerate.mutate(
      { ...breakdown.variables, previous },
      {
        onSuccess: setRegenerated,
        onError: (error) => toast.error(aiErrorMessage(error)),
      },
    );
  };

  // mutateAsync: o item sai da caixa (refetch) e este painel desmonta antes do
  // fim; os callbacks do `mutate` não rodariam mais, a Promise roda.
  const createProject = (structure: StructureInput, suggestionId: string) =>
    processInbox
      .mutateAsync({
        type: "project",
        itemId: item.id,
        suggestionId,
        structure,
      })
      .then(
        (result) => {
          if (result.stillInInbox)
            toast.warning(
              "Projeto criado, mas o item continua na caixa. Descarte-o por lá.",
            );
          router.push(`/projetos/${result.id}`);
        },
        () => toast.error("Não foi possível criar o projeto. Nada foi salvo."),
      );

  const createTask = (draft: TaskDraft) =>
    processInbox
      .mutateAsync({
        type: "task",
        itemId: item.id,
        suggestionId: classify.data?.suggestionId,
        input: {
          title: draft.title,
          weight: draft.weight,
          projectId: draft.projectId,
        },
      })
      .then(
        (result) => {
          toast(
            result.stillInInbox
              ? "Tarefa criada, mas o item continua na caixa."
              : "Tarefa criada",
          );
          onClose();
        },
        () => toast.error("Não foi possível criar a tarefa."),
      );

  let body: ReactNode;
  if (classify.isPending) {
    body = <Loading>A IA está lendo a ideia…</Loading>;
  } else if (classify.isError) {
    body = (
      <AiError
        message={aiErrorMessage(classify.error)}
        onRetry={() => void classify.refetch()}
        retrying={classify.isFetching}
      />
    );
  } else if (currentKind === "task") {
    body = (
      <TaskForm
        initial={{
          title: suggestion?.result.name ?? classified?.title ?? item.text,
          weight: classified?.weight ?? 1,
          projectId: classified?.projectId ?? null,
        }}
        pending={processInbox.isPending}
        onCreate={createTask}
        onProject={() => {
          setKind("project");
          if (!suggestion && !classified?.questions.length) runBreakdown({});
        }}
      />
    );
  } else if (breakdown.isPending) {
    body = <Loading>Montando etapas e tarefas…</Loading>;
  } else if (breakdown.isError) {
    body = (
      <AiError
        message={aiErrorMessage(breakdown.error)}
        onRetry={() =>
          breakdown.variables && breakdown.mutate(breakdown.variables)
        }
      />
    );
  } else if (suggestion) {
    const { suggestionId, result } = suggestion;
    body = (
      <BreakdownReview
        key={suggestionId}
        result={result}
        pending={processInbox.isPending}
        regenerating={regenerate.isPending}
        onCreate={(structure) => createProject(structure, suggestionId)}
        onConvertToTask={() => setKind("task")}
        onRegenerate={requestAnotherVersion}
      />
    );
  } else {
    const questions = classified?.questions ?? [];
    body = (
      <div className="flex flex-col gap-4">
        <p className="text-xs sm:text-[13px] text-[#191c18]">
          Isso parece um <strong>projeto complexo</strong>: várias etapas que
          dependem umas das outras.{" "}
          {questions.length > 0
            ? "Antes de quebrar em tarefas, me conta:"
            : "Posso sugerir as etapas e tarefas."}
        </p>
        <QuestionChips
          questions={questions}
          onSubmit={runBreakdown}
          onSkip={() => runBreakdown({})}
          extraAction={
            <button
              type="button"
              onClick={() => setKind("task")}
              className="ml-auto inline-flex items-center gap-1.5 text-xs font-medium text-[#191c18] hover:underline cursor-pointer"
            >
              <Icon name="task_alt" size={20} className="text-[18px]!" />
              <span>Na verdade é só uma tarefa</span>
            </button>
          }
        />
      </div>
    );
  }

  return (
    <section
      aria-label="Processar com IA"
      className="flex flex-col gap-4 rounded-[20px] bg-[#f0f1ed] p-4 font-sans text-[#171916] sm:p-5.5"
    >
      <div className="flex items-center gap-2.5">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-[linear-gradient(135deg,#75c4e6_16.667%,#ffdc64_83.333%)] text-[#171916]">
          <Icon name="auto_awesome" size={20} className="text-[18px]!" />
        </span>
        <h2 className="flex-1 text-[16px] font-medium text-[#171916]">
          Processar com IA
        </h2>
        <button
          type="button"
          onClick={onClose}
          className="flex size-9 cursor-pointer items-center justify-center rounded-full bg-white text-[#171916] transition-colors hover:bg-[#fafbf8]"
        >
          <Icon name="close" size={20} label="Fechar processamento" />
        </button>
      </div>
      {body}
    </section>
  );
}

function Loading({ children }: { children: ReactNode }) {
  return (
    <p
      role="status"
      className="flex items-center gap-2 text-[14px] text-[#777b74]"
    >
      <Icon name="progress_activity" size={20} className="animate-spin" />
      {children}
    </p>
  );
}

function AiError({
  message,
  onRetry,
  retrying = false,
}: {
  message: string;
  onRetry: () => void;
  retrying?: boolean;
}) {
  return (
    <div role="alert" className="flex flex-col items-start gap-3">
      <p className="flex gap-2 text-[14px] text-[#b42318]">
        <Icon name="error" size={20} />
        {message}
      </p>
      <button
        type="button"
        disabled={retrying}
        onClick={onRetry}
        className={secondaryButtonClass}
      >
        Tentar de novo
      </button>
    </div>
  );
}

// Visual do Figma "Gestão App"; cores fixas para não escurecer no modo escuro.
const labelClass = "text-[14px] font-medium text-[#777b74]";
const pillButtonClass =
  "inline-flex h-11 cursor-pointer items-center gap-2 rounded-full pr-4.5 pl-4 text-[14px] font-medium transition-colors disabled:cursor-default disabled:opacity-50";
const primaryButtonClass = cn(
  pillButtonClass,
  "bg-[#171916] text-white hover:bg-black",
);
const secondaryButtonClass = cn(
  pillButtonClass,
  "border border-[#e2e5de] bg-white text-[#171916] hover:bg-[#fafbf8]",
);

type TaskDraft = { title: string; weight: Weight; projectId: string | null };

const WEIGHT_OPTIONS = [
  { value: "1", label: "Leve" },
  { value: "2", label: "Média" },
  { value: "3", label: "Pesada" },
] as const;

const NO_PROJECT = "";

/** Tarefa simples (IA2): título, peso e projeto, editáveis antes de criar. */
function TaskForm({
  initial,
  pending,
  onCreate,
  onProject,
}: {
  initial: TaskDraft;
  pending: boolean;
  onCreate: (draft: TaskDraft) => void;
  onProject: () => void;
}) {
  const titleId = useId();
  const [title, setTitle] = useState(initial.title);
  const [weight, setWeight] = useState<Weight>(initial.weight);
  const [projectId, setProjectId] = useState(initial.projectId ?? NO_PROJECT);
  const { data: projects = [] } = useProjects({ status: ["active"] });
  const projectName =
    projects.find((p) => p.id === projectId)?.name ?? "Sem projeto";

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = title.trim();
    if (!trimmed) return;
    onCreate({ title: trimmed, weight, projectId: projectId || null });
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <p className="text-[14px] text-[#171916]">
        Isso parece uma <strong>tarefa simples</strong>. Confira antes de criar:
      </p>
      <div className="flex flex-col gap-1.5">
        <label htmlFor={titleId} className={labelClass}>
          Título da tarefa
        </label>
        <Input
          id={titleId}
          value={title}
          aria-invalid={title.trim() === "" || undefined}
          onChange={(e) => setTitle(e.target.value)}
          className="h-11 rounded-[14px] border-[#e2e5de] bg-white px-4 text-[14px] text-[#171916] caret-[#171916] hover:border-[#c9cec3] focus-visible:border-[#171916] focus-visible:ring-0 aria-invalid:border-[#b42318]"
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <span className={labelClass}>Peso</span>
        <div role="group" aria-label="Peso da tarefa" className="flex gap-2">
          {WEIGHT_OPTIONS.map((option) => {
            const selected = String(weight) === option.value;
            return (
              <button
                key={option.value}
                type="button"
                aria-pressed={selected}
                onClick={() => setWeight(Number(option.value) as Weight)}
                className={cn(
                  "inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full px-3.5 text-[14px] font-medium transition-colors",
                  selected
                    ? "bg-[#171916] text-white"
                    : "border border-[#e2e5de] bg-white text-[#171916] hover:bg-[#fafbf8]",
                )}
              >
                {selected && (
                  <Icon name="check" size={20} className="text-[16px]!" />
                )}
                {option.label}
              </button>
            );
          })}
        </div>
      </div>
      <div className="flex flex-col gap-1.5">
        <span className={labelClass}>Projeto</span>
        <DropdownMenu>
          <DropdownMenuTrigger
            aria-label={`Projeto: ${projectName}`}
            className={cn(secondaryButtonClass, "self-start")}
          >
            <Icon name="folder" size={20} className="text-[18px]!" />
            {projectName}
            <Icon
              name="expand_more"
              size={20}
              className="text-[18px]! text-[#777b74]"
            />
          </DropdownMenuTrigger>
          <DropdownMenuContent>
            <DropdownMenuRadioGroup
              value={projectId}
              onValueChange={(value) => setProjectId(String(value))}
            >
              <DropdownMenuRadioItem value={NO_PROJECT} closeOnClick>
                Sem projeto
              </DropdownMenuRadioItem>
              {projects.map((p) => (
                <DropdownMenuRadioItem key={p.id} value={p.id} closeOnClick>
                  {p.name}
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="submit"
          disabled={pending || title.trim() === ""}
          className={primaryButtonClass}
        >
          <Icon name="check" size={20} className="text-[18px]!" />
          Criar tarefa
        </button>
        <button
          type="button"
          disabled={pending}
          onClick={onProject}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-full px-2 py-2 text-[14px] font-medium text-[#171916] hover:underline disabled:opacity-50"
        >
          <Icon name="account_tree" size={20} className="text-[18px]!" />
          Na verdade é um projeto
        </button>
      </div>
    </form>
  );
}
