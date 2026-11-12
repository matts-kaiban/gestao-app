"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useState, type KeyboardEvent } from "react";
import { toast } from "sonner";
import { useToday } from "@/components/tasks/use-today";
import { Icon } from "@/components/ui/icon";
import { useInbox, usePreferences } from "@/lib/data/hooks";
import { createInboxItem, inferSuggestedType } from "@/lib/data/inbox";
import { queryKeys } from "@/lib/data/query-keys";
import { createBrowserSupabase } from "@/lib/supabase/client";

export function InboxWidgets() {
  const today = useToday();
  const [text, setText] = useState("");
  const [focused, setFocused] = useState(false);
  const [saving, setSaving] = useState(false);
  const queryClient = useQueryClient();
  const { data: items = [] } = useInbox();
  const { data: preferences } = usePreferences();

  const saveWithEnter = preferences?.saveWithEnter ?? true;
  const staleDays = preferences?.staleInboxDays ?? 3;

  const projectCount = items.filter(
    (item) => inferSuggestedType(item) === "project",
  ).length;
  const taskCount = items.filter(
    (item) => inferSuggestedType(item) === "task",
  ).length;
  const [ty, tm, td] = today.split("-").map(Number);
  const staleThresholdMs =
    Date.UTC(ty, (tm || 1) - 1, td || 1) - staleDays * 86_400_000;
  const staleCount = items.filter(
    (item) => Date.parse(item.created_at) <= staleThresholdMs,
  ).length;

  const handleSave = async () => {
    const trimmed = text.trim();
    if (!trimmed) {
      toast("Digite algo antes de salvar.");
      return;
    }
    if (saving) return;
    setSaving(true);
    try {
      await createInboxItem(createBrowserSupabase(), trimmed);
      setText("");
      toast("Ideia salva na caixa de entrada");
      void queryClient.invalidateQueries({ queryKey: queryKeys.inbox.all });
    } catch {
      toast.error("Não foi possível salvar na caixa de entrada.");
    } finally {
      setSaving(false);
    }
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (saveWithEnter && e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void handleSave();
    }
  };

  return (
    <aside className="flex w-full flex-col gap-6 lg:w-[320px] shrink-0">
      {/* 1. Card Captura rápida */}
      <div className="flex flex-col gap-4 rounded-[30px] border border-black/5 bg-[#fafbf8] p-[26px] shadow-2xs">
        <div className="flex items-center justify-between">
          <h2 className="text-[18px] font-medium tracking-tight text-[#191c18]">
            Captura rápida
          </h2>
          <Icon name="edit_note" size={20} className="text-[#777b74]" />
        </div>

        <p className="text-xs leading-relaxed text-[#777b74]">
          Anote agora, organize depois. Tudo o que você capturar cai aqui na
          caixa.
        </p>

        {/* Área de texto com placeholder centralizado como no Figma */}
        <div className="relative flex min-h-[268px] flex-col rounded-[20px] border border-black/10 bg-white p-4 transition-colors focus-within:border-black/25">
          {!text && !focused && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-4 text-center">
              <span className="text-xs text-[#777b74]">
                O que está na sua cabeça?
              </span>
            </div>
          )}
          <textarea
            aria-label="O que está na sua cabeça?"
            value={text}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={handleKeyDown}
            className="h-full w-full flex-1 resize-none bg-transparent text-xs text-[#191c18] outline-none"
          />
        </div>

        <div className="flex items-center justify-between pt-0.5">
          <span className="text-[11px] text-[#777b74]">
            {saveWithEnter ? "Enter para salvar" : "Clique para capturar"}
          </span>
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSave()}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#191c18] px-4.5 py-2 text-xs font-medium text-white shadow-xs hover:bg-black transition-colors cursor-pointer disabled:opacity-50"
          >
            <Icon name="add" size={20} className="text-white" />
            <span>Capturar</span>
          </button>
        </div>
      </div>

      {/* 2. Card Resumo */}
      <div className="flex flex-col gap-4 rounded-[30px] border border-black/5 bg-[#fafbf8] p-[26px] shadow-2xs">
        <div className="flex items-center justify-between">
          <h2 className="text-[18px] font-medium tracking-tight text-[#191c18]">
            Resumo
          </h2>
          <Icon name="inbox" size={20} className="text-[#777b74]" />
        </div>

        <ul className="flex flex-col gap-3">
          <li className="flex items-center gap-3">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#f0f1ed] text-[#191c18]">
              <Icon name="call_split" size={20} />
            </span>
            <span className="text-sm font-semibold text-[#191c18]">
              {projectCount}
            </span>
            <span className="text-xs text-[#777b74]">
              {projectCount === 1 ? "parece um projeto" : "parecem projetos"}
            </span>
          </li>
          <li className="flex items-center gap-3">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#f0f1ed] text-[#191c18]">
              <Icon name="check_circle" size={20} />
            </span>
            <span className="text-sm font-semibold text-[#191c18]">
              {taskCount}
            </span>
            <span className="text-xs text-[#777b74]">
              {taskCount === 1 ? "parece uma tarefa" : "parecem tarefas"}
            </span>
          </li>
          <li className="flex items-center gap-3">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#f0f1ed] text-[#191c18]">
              <Icon name="schedule" size={20} />
            </span>
            <span className="text-sm font-semibold text-[#191c18]">
              {staleCount}
            </span>
            <span className="text-xs text-[#777b74]">
              {staleCount === 1
                ? `está há mais de ${staleDays} dias`
                : `estão há mais de ${staleDays} dias`}
            </span>
          </li>
        </ul>
      </div>
    </aside>
  );
}
