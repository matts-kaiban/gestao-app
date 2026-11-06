"use client";

import { useState, type ReactNode } from "react";
import { toast } from "sonner";
import { Chip } from "@/components/m3/chip";
import { SegmentedButton } from "@/components/m3/segmented-button";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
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
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Icon } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { Toaster } from "@/components/ui/sonner";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";

type View = "lista" | "kanban" | "roadmap";

const FILTERS = ["Hoje", "Esta semana", "Leves", "Sem data"];

function Demo({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-3">
      <h3 className="text-title-m text-on-surface-variant">{title}</h3>
      {children}
    </div>
  );
}

function Field({
  id,
  label,
  support,
  children,
}: {
  id: string;
  label: string;
  support?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="flex w-full max-w-xs flex-col gap-1">
      <label htmlFor={id} className="text-body-s text-on-surface-variant">
        {label}
      </label>
      {children}
      {support}
    </div>
  );
}

/** Demonstrações com estado (seleção, menus, diálogos, snackbar) da galeria /design. */
export function InteractiveDemos() {
  const [view, setView] = useState<View>("lista");
  const [filters, setFilters] = useState<string[]>(["Esta semana"]);
  const [tags, setTags] = useState(["design", "mvp", "pwa"]);
  const [date, setDate] = useState<Date | undefined>();

  const toggleFilter = (filter: string) =>
    setFilters((current) =>
      current.includes(filter)
        ? current.filter((f) => f !== filter)
        : [...current, filter],
    );

  return (
    <>
      <Demo title="Segmented button">
        <SegmentedButton<View>
          aria-label="Modo de visualização"
          value={view}
          onChange={setView}
          options={[
            { value: "lista", label: "Lista", icon: "list" },
            { value: "kanban", label: "Kanban", icon: "view_kanban" },
            { value: "roadmap", label: "Roadmap", icon: "timeline" },
          ]}
        />
        <SegmentedButton<View>
          aria-label="Modo de visualização (desativado)"
          value="lista"
          onChange={() => {}}
          disabled
          options={[
            { value: "lista", label: "Lista" },
            { value: "kanban", label: "Kanban" },
          ]}
        />
      </Demo>

      <Demo title="Filter chips e input chips">
        <div className="flex flex-wrap gap-2">
          {FILTERS.map((filter) => (
            <Chip
              key={filter}
              variant="filter"
              selected={filters.includes(filter)}
              onClick={() => toggleFilter(filter)}
            >
              {filter}
            </Chip>
          ))}
        </div>
        <div className="flex flex-wrap gap-2">
          {tags.map((tag) => (
            <Chip
              key={tag}
              variant="input"
              icon="label"
              onRemove={() =>
                setTags((current) => current.filter((t) => t !== tag))
              }
              removeLabel={`Remover etiqueta ${tag}`}
            >
              {tag}
            </Chip>
          ))}
          {tags.length === 0 && (
            <Button
              variant="text"
              onClick={() => setTags(["design", "mvp", "pwa"])}
            >
              Restaurar etiquetas
            </Button>
          )}
        </div>
      </Demo>

      <Demo title="Campos de texto (outlined)">
        <div className="flex flex-wrap gap-4">
          <Field id="campo-normal" label="Título da tarefa">
            <Input id="campo-normal" placeholder="Ex.: Revisar wireframe" />
          </Field>
          <Field
            id="campo-erro"
            label="Prazo"
            support={
              <span id="campo-erro-ajuda" className="text-body-s text-error">
                Use o formato DD/MM/AAAA.
              </span>
            }
          >
            <Input
              id="campo-erro"
              defaultValue="31/02"
              aria-invalid
              aria-describedby="campo-erro-ajuda"
            />
          </Field>
          <Field id="campo-desativado" label="Projeto (desativado)">
            <Input
              id="campo-desativado"
              defaultValue="App de projetos"
              disabled
            />
          </Field>
        </div>
      </Demo>

      <Demo title="Menu, tooltip, diálogo e bottom sheet">
        <div className="flex flex-wrap items-center gap-3">
          <DropdownMenu>
            <DropdownMenuTrigger render={<Button variant="outlined" />}>
              <Icon name="more_vert" size={20} />
              Ações
            </DropdownMenuTrigger>
            <DropdownMenuContent>
              <DropdownMenuItem>
                <Icon name="edit" />
                Editar
              </DropdownMenuItem>
              <DropdownMenuItem>
                <Icon name="calendar_month" />
                Mudar prazo
              </DropdownMenuItem>
              <DropdownMenuItem disabled>
                <Icon name="folder" />
                Mover (desativado)
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem variant="destructive">
                <Icon name="delete" />
                Excluir
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>

          <Tooltip>
            <TooltipTrigger
              render={
                <Button
                  variant="text"
                  size="icon"
                  className="text-on-surface-variant"
                />
              }
            >
              <Icon name="info" label="Sobre os pesos" />
            </TooltipTrigger>
            <TooltipContent>Leve = 1, média = 2, pesada = 3</TooltipContent>
          </Tooltip>

          <Dialog>
            <DialogTrigger render={<Button variant="tonal" />}>
              Abrir diálogo
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Descartar rascunho?</DialogTitle>
                <DialogDescription>
                  O texto capturado ainda não foi salvo e será perdido.
                </DialogDescription>
              </DialogHeader>
              <DialogFooter>
                <DialogClose render={<Button variant="text" />}>
                  Cancelar
                </DialogClose>
                <DialogClose render={<Button variant="text" />}>
                  Descartar
                </DialogClose>
              </DialogFooter>
            </DialogContent>
          </Dialog>

          <Drawer>
            <DrawerTrigger render={<Button variant="tonal" />}>
              Abrir bottom sheet
            </DrawerTrigger>
            <DrawerContent>
              <DrawerHeader>
                <DrawerTitle>Revisar wireframe</DrawerTitle>
                <DrawerDescription>
                  App de projetos · Construção do MVP
                </DrawerDescription>
              </DrawerHeader>
              <p className="text-body-m">
                No celular, o detalhe da tarefa abre nesta folha. Arraste para
                baixo para fechar.
              </p>
              <DrawerFooter>
                <DrawerClose render={<Button variant="text" />}>
                  Fechar
                </DrawerClose>
                <DrawerClose render={<Button />}>Concluir</DrawerClose>
              </DrawerFooter>
            </DrawerContent>
          </Drawer>
        </div>
      </Demo>

      <Demo title="Snackbar">
        <div>
          <Button
            variant="outlined"
            onClick={() =>
              toast("Tarefa concluída", {
                action: {
                  label: "Desfazer",
                  onClick: () => toast("Conclusão desfeita"),
                },
              })
            }
          >
            Mostrar snackbar
          </Button>
        </div>
        <Toaster />
      </Demo>

      <Demo title="Seletor de data">
        <div className="w-fit rounded-m3-lg bg-surface-container-high">
          <Calendar mode="single" selected={date} onSelect={setDate} />
        </div>
        <p className="text-body-m text-on-surface-variant" aria-live="polite">
          {date
            ? `Selecionado: ${date.toLocaleDateString("pt-BR")}`
            : "Nenhuma data selecionada."}
        </p>
      </Demo>
    </>
  );
}
