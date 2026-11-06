"use client";

import type * as React from "react";
import { Suspense } from "react";
import { DayPicker } from "react-day-picker";
import { ptBR } from "react-day-picker/locale";
import { buttonVariants } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { cn } from "@/lib/utils";

// M3 date picker (docked): dias de 40px em círculo, selecionado em primary,
// hoje com contorno primary, mês em title-small e setas como icon buttons.
// Padrões do app: pt-BR e semana de segunda a domingo.

const navButton = cn(
  buttonVariants({ variant: "text", size: "icon" }),
  "text-on-surface-variant aria-disabled:pointer-events-none aria-disabled:text-on-surface/38",
);

// O DayPicker lê a data atual ao renderizar. Com cacheComponents, isso não pode
// acontecer no prerender: o Suspense deixa o Next adiar o calendário para a requisição.
function Calendar(props: React.ComponentProps<typeof DayPicker>) {
  return (
    <Suspense fallback={<div aria-hidden="true" className="h-80 w-76" />}>
      <CalendarInner {...props} />
    </Suspense>
  );
}

function CalendarInner({
  className,
  classNames,
  showOutsideDays = false,
  locale = ptBR,
  weekStartsOn = 1,
  components,
  ...props
}: React.ComponentProps<typeof DayPicker>) {
  return (
    <DayPicker
      showOutsideDays={showOutsideDays}
      locale={locale}
      weekStartsOn={weekStartsOn}
      className={cn("w-fit p-3 text-on-surface", className)}
      classNames={{
        months: "relative flex flex-col gap-4 md:flex-row",
        month: "flex flex-col gap-2",
        nav: "absolute top-0 right-0 flex items-center gap-1",
        button_previous: navButton,
        button_next: navButton,
        month_caption: "flex h-10 items-center px-3 pr-24",
        caption_label:
          "text-title-s text-on-surface-variant first-letter:uppercase",
        month_grid: "border-collapse",
        weekday: "size-10 p-0 text-body-l text-on-surface",
        week: "",
        day: "p-0 text-center",
        day_button:
          "state-layer inline-flex size-10 cursor-pointer items-center justify-center rounded-m3-full text-body-l text-on-surface",
        selected: "[&>button]:bg-primary [&>button]:text-on-primary",
        today:
          "[&:not([data-selected=true])>button]:border [&:not([data-selected=true])>button]:border-primary [&:not([data-selected=true])>button]:text-primary",
        outside: "[&>button]:text-on-surface-variant",
        disabled:
          "[&>button]:pointer-events-none [&>button]:text-on-surface/38",
        hidden: "invisible",
        ...classNames,
      }}
      components={{
        Chevron: ({ orientation }) => (
          <Icon
            name={
              orientation === "left"
                ? "chevron_left"
                : orientation === "right"
                  ? "chevron_right"
                  : "expand_more"
            }
          />
        ),
        ...components,
      }}
      {...props}
    />
  );
}

export { Calendar };
