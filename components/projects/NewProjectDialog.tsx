"use client";

import { useRouter } from "next/navigation";
import { useId, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Icon } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import {
  useApplyTemplate,
  useCategories,
  useCreateProject,
  useTemplates,
} from "@/lib/data/hooks";
import type { TemplateSummary } from "@/lib/data/templates";
import type { IconName } from "@/lib/design/icons";
import { cn } from "@/lib/utils";

const NO_CATEGORY = "";
const NO_TEMPLATE = "";
const PROJECT_ICONS: IconName[] = [
  "work",
  "language",
  "dashboard",
  "widgets",
  "school",
  "folder",
  "checklist",
  "edit_note",
];

const plural = (n: number, one: string, many: string) =>
  `${n} ${n === 1 ? one : many}`;

function templateLabel(t: TemplateSummary): string {
  return `${t.name} · ${plural(t.stages, "etapa", "etapas")}, ${plural(t.tasks, "tarefa", "tarefas")}`;
}

/**
 * Botão "Novo projeto" + diálogo de criação manual (nome, categoria e prazo).
 * "Usar modelo" (IA8) cria o projeto já com as etapas e tarefas de um modelo,
 * sem IA.
 */
export function NewProjectDialog({
  trigger,
}: {
  trigger?: React.ReactNode;
} = {}) {
  const router = useRouter();
  const create = useCreateProject();
  const apply = useApplyTemplate();
  const { data: categories = [] } = useCategories();
  const { data: templates = [] } = useTemplates();
  const nameId = useId();
  const deadlineId = useId();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [categoryId, setCategoryId] = useState(NO_CATEGORY);
  const [templateId, setTemplateId] = useState(NO_TEMPLATE);
  const [deadline, setDeadline] = useState("");
  const [icon, setIcon] = useState<IconName>("work");
  const [invalid, setInvalid] = useState(false);
  const template = templates.find((t) => t.id === templateId);
  const pending = create.isPending || apply.isPending;

  const reset = () => {
    setName("");
    setCategoryId(NO_CATEGORY);
    setTemplateId(NO_TEMPLATE);
    setDeadline("");
    setIcon("work");
    setInvalid(false);
  };

  const chooseTemplate = (id: string) => {
    setTemplateId(id);
    const chosen = templates.find((t) => t.id === id);
    // A categoria do modelo vem junto (dá para trocar depois de escolher).
    if (chosen?.categoryId) setCategoryId(chosen.categoryId);
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setInvalid(true);
      return;
    }
    const callbacks = {
      onSuccess: (id: string) => {
        setOpen(false);
        reset();
        router.push(`/projetos/${id}`);
      },
      onError: () => toast.error("Não foi possível criar o projeto."),
    };
    const input = {
      name: trimmed,
      categoryId: categoryId || null,
      deadline: deadline || null,
      icon,
    };
    if (template)
      apply.mutate({ templateId: template.id, overrides: input }, callbacks);
    else create.mutate(input, callbacks);
  };

  const categoryName =
    categories.find((c) => c.id === categoryId)?.name ?? "Sem categoria";

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) reset();
      }}
    >
      <DialogTrigger
        render={
          trigger ? (
            <button
              type="button"
              className="inline-flex cursor-pointer text-left focus-visible:outline-none"
            >
              {trigger}
            </button>
          ) : (
            <Button variant="tonal">
              <Icon name="add" size={20} />
              Novo projeto
            </Button>
          )
        }
      />
      <DialogContent>
        <form onSubmit={submit} className="flex flex-col gap-4">
          <DialogHeader>
            <DialogTitle>Novo projeto</DialogTitle>
            <DialogDescription>
              {template
                ? "As etapas e tarefas vêm do modelo, todas em A fazer. Depois é só ajustar na central do projeto."
                : "Dê um nome agora. Etapas, tarefas e links você adiciona na central do projeto."}
            </DialogDescription>
          </DialogHeader>

          {templates.length > 0 && (
            <div className="flex flex-col gap-1">
              <span className="text-label-l">Usar modelo</span>
              <DropdownMenu>
                <DropdownMenuTrigger
                  render={
                    <Button
                      variant="outlined"
                      className="max-w-full self-start"
                    />
                  }
                  aria-label={`Modelo: ${template?.name ?? "Sem modelo"}`}
                >
                  <Icon name="bookmark" size={20} />
                  <span className="truncate">
                    {template?.name ?? "Sem modelo"}
                  </span>
                  <Icon name="expand_more" size={20} />
                </DropdownMenuTrigger>
                <DropdownMenuContent>
                  <DropdownMenuRadioGroup
                    value={templateId}
                    onValueChange={(value) => chooseTemplate(String(value))}
                  >
                    <DropdownMenuRadioItem value={NO_TEMPLATE} closeOnClick>
                      Sem modelo
                    </DropdownMenuRadioItem>
                    {templates.map((t) => (
                      <DropdownMenuRadioItem
                        key={t.id}
                        value={t.id}
                        closeOnClick
                      >
                        {templateLabel(t)}
                      </DropdownMenuRadioItem>
                    ))}
                  </DropdownMenuRadioGroup>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          )}

          <div className="flex flex-col gap-1">
            <label htmlFor={nameId} className="text-label-l">
              Nome do projeto
            </label>
            <Input
              id={nameId}
              autoFocus
              value={name}
              aria-invalid={invalid || undefined}
              onChange={(e) => {
                setName(e.target.value);
                setInvalid(false);
              }}
            />
            {invalid && (
              <p className="text-body-s text-error">Digite um nome.</p>
            )}
          </div>

          {categories.length > 0 && (
            <div className="flex flex-col gap-1">
              <span className="text-label-l">Categoria</span>
              <DropdownMenu>
                <DropdownMenuTrigger
                  render={<Button variant="outlined" className="self-start" />}
                  aria-label={`Categoria: ${categoryName}`}
                >
                  <Icon name="label" size={20} />
                  {categoryName}
                  <Icon name="expand_more" size={20} />
                </DropdownMenuTrigger>
                <DropdownMenuContent>
                  <DropdownMenuRadioGroup
                    value={categoryId}
                    onValueChange={(value) => setCategoryId(String(value))}
                  >
                    <DropdownMenuRadioItem value={NO_CATEGORY} closeOnClick>
                      Sem categoria
                    </DropdownMenuRadioItem>
                    {categories.map((c) => (
                      <DropdownMenuRadioItem
                        key={c.id}
                        value={c.id}
                        closeOnClick
                      >
                        {c.name}
                      </DropdownMenuRadioItem>
                    ))}
                  </DropdownMenuRadioGroup>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          )}

          <div className="flex flex-col gap-1">
            <span className="text-label-l">Ícone</span>
            <div className="flex flex-wrap gap-1.5">
              {PROJECT_ICONS.map((ic) => (
                <button
                  key={ic}
                  type="button"
                  onClick={() => setIcon(ic)}
                  aria-label={`Ícone ${ic}`}
                  aria-pressed={icon === ic}
                  className={cn(
                    "flex h-9 w-9 items-center justify-center rounded-full border transition-colors cursor-pointer",
                    icon === ic
                      ? "border-[#191c18] bg-[#191c18] text-white"
                      : "border-black/10 bg-[#f0f1ed] text-[#191c18] hover:bg-[#e4e6e0]",
                  )}
                >
                  <Icon name={ic} size={20} />
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor={deadlineId} className="text-label-l">
              Prazo (opcional)
            </label>
            <Input
              id={deadlineId}
              type="date"
              value={deadline}
              onChange={(e) => setDeadline(e.target.value)}
            />
          </div>

          <DialogFooter>
            <DialogClose render={<Button type="button" variant="text" />}>
              Cancelar
            </DialogClose>
            <Button type="submit" disabled={pending}>
              Criar
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
