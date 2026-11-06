"use client";

import {
  EditorContent,
  useEditor,
  useEditorState,
  type Editor,
  type JSONContent,
} from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/ui/icon";
import type { IconName } from "@/lib/design/icons";
import type { Json } from "@/lib/supabase/database.types";
import { cn } from "@/lib/utils";

/** Espera depois da última tecla antes de salvar (sair do campo salva na hora). */
const SAVE_DELAY_MS = 800;

export type DescriptionValue = {
  /** Documento do TipTap; null quando a descrição está vazia. */
  json: Json | null;
  /** Texto puro, para a busca; null quando vazio. */
  text: string | null;
};

type DescriptionEditorProps = {
  /** Conteúdo inicial (só lido na montagem: o editor é a fonte enquanto aberto). */
  initialContent: Json | null;
  /** Grava a descrição; a promessa diz se deu certo (para o aviso "salva"). */
  onSave: (value: DescriptionValue) => Promise<unknown>;
  labelId?: string;
};

function valueOf(editor: Editor): DescriptionValue {
  if (editor.isEmpty) return { json: null, text: null };
  const text = editor.getText({ blockSeparator: "\n" }).trim();
  return { json: editor.getJSON() as Json, text: text || null };
}

/**
 * Descrição da tarefa em texto formatado (TipTap): negrito, itálico e listas.
 * Salva sozinha (com espera após digitar, ao sair do campo e ao fechar).
 */
export function DescriptionEditor({
  initialContent,
  onSave,
  labelId,
}: DescriptionEditorProps) {
  const onSaveRef = useRef(onSave);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Último conteúdo, capturado a cada mudança: o salvamento ao desmontar não
  // depende do editor, que o próprio useEditor pode destruir antes.
  const latest = useRef<DescriptionValue | null>(null);
  const [status, setStatus] = useState<
    "idle" | "pending" | "saved" | "error"
  >("idle");

  useEffect(() => {
    onSaveRef.current = onSave;
  }, [onSave]);

  const flush = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    const value = latest.current;
    if (!value) return;
    latest.current = null;
    onSaveRef.current(value).then(
      // Uma edição mais nova ainda pendente continua como "Salvando…".
      () => !latest.current && setStatus("saved"),
      () => setStatus("error"),
    );
  };

  const editor = useEditor({
    // Next 16 renderiza no servidor: o editor só nasce no navegador.
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({
        heading: false,
        codeBlock: false,
        horizontalRule: false,
        link: {
          openOnClick: false,
          autolink: true,
          defaultProtocol: "https",
          protocols: ["http", "https"],
          HTMLAttributes: { rel: "noopener noreferrer", target: "_blank" },
        },
      }),
    ],
    content: (initialContent as JSONContent | null) ?? "",
    editorProps: {
      attributes: {
        role: "textbox",
        "aria-multiline": "true",
        ...(labelId
          ? { "aria-labelledby": labelId }
          : { "aria-label": "Descrição" }),
        class: cn(
          "min-h-28 px-4 py-3 text-body-l text-on-surface outline-none",
          "[&_p]:my-1 [&_ul]:my-1 [&_ul]:list-disc [&_ul]:pl-6 [&_ol]:my-1 [&_ol]:list-decimal [&_ol]:pl-6",
          "[&_a]:text-primary [&_a]:underline [&_strong]:font-bold [&_em]:italic",
        ),
      },
    },
    onUpdate: ({ editor }) => {
      latest.current = valueOf(editor);
      setStatus("pending");
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(flush, SAVE_DELAY_MS);
    },
    onBlur: flush,
  });

  // Fechar o painel com texto ainda não salvo: salva o conteúdo capturado.
  // flush só usa refs, então a versão da 1ª renderização serve.
  useEffect(() => flush, []);

  const active = useEditorState({
    editor,
    selector: ({ editor }) => ({
      bold: editor?.isActive("bold") ?? false,
      italic: editor?.isActive("italic") ?? false,
      bulletList: editor?.isActive("bulletList") ?? false,
      orderedList: editor?.isActive("orderedList") ?? false,
    }),
  });

  const tools: {
    key: keyof NonNullable<typeof active>;
    label: string;
    icon: IconName;
    run: (e: Editor) => void;
  }[] = [
    {
      key: "bold",
      label: "Negrito",
      icon: "format_bold",
      run: (e) => e.chain().focus().toggleBold().run(),
    },
    {
      key: "italic",
      label: "Itálico",
      icon: "format_italic",
      run: (e) => e.chain().focus().toggleItalic().run(),
    },
    {
      key: "bulletList",
      label: "Lista com marcadores",
      icon: "format_list_bulleted",
      run: (e) => e.chain().focus().toggleBulletList().run(),
    },
    {
      key: "orderedList",
      label: "Lista numerada",
      icon: "format_list_numbered",
      run: (e) => e.chain().focus().toggleOrderedList().run(),
    },
  ];

  return (
    <div className="flex flex-col gap-1">
      <div
        className={cn(
          "rounded-m3-xs border border-outline transition-[border-color,box-shadow] duration-(--md-sys-motion-duration-short2) ease-standard",
          "hover:border-on-surface focus-within:border-primary focus-within:ring-1 focus-within:ring-primary focus-within:ring-inset focus-within:hover:border-primary",
        )}
      >
        <div
          role="toolbar"
          aria-label="Formatação da descrição"
          className="flex gap-1 border-b border-outline-variant px-2 py-1"
        >
          {tools.map((tool) => (
            <button
              key={tool.key}
              type="button"
              aria-label={tool.label}
              aria-pressed={active?.[tool.key] ?? false}
              disabled={!editor}
              // Não tira o foco do texto ao clicar no botão.
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => editor && tool.run(editor)}
              className={cn(
                "state-layer flex size-10 cursor-pointer items-center justify-center rounded-m3-full text-on-surface-variant",
                "aria-pressed:bg-secondary-container aria-pressed:text-on-secondary-container",
                "disabled:pointer-events-none disabled:text-on-surface/38",
              )}
            >
              <Icon name={tool.icon} size={20} />
            </button>
          ))}
        </div>
        {editor ? (
          <EditorContent editor={editor} />
        ) : (
          <div aria-hidden="true" className="min-h-28" />
        )}
      </div>
      <p
        role="status"
        className={cn(
          "min-h-4 px-4 text-body-s",
          status === "error" ? "text-error" : "text-on-surface-variant",
        )}
      >
        {status === "pending"
          ? "Salvando…"
          : status === "saved"
            ? "Descrição salva"
            : status === "error"
              ? "Não foi possível salvar a descrição."
              : ""}
      </p>
    </div>
  );
}
