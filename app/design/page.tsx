import type { Metadata } from "next";
import type * as React from "react";
import { Chip } from "@/components/m3/chip";
import { CircularProgress } from "@/components/m3/circular-progress";
import { Fab } from "@/components/m3/fab";
import { LinearProgress } from "@/components/m3/linear-progress";
import { NavigationBar } from "@/components/m3/navigation-bar";
import type { NavItem } from "@/components/m3/navigation-items";
import { NavigationRail } from "@/components/m3/navigation-rail";
import { WeightBadge } from "@/components/m3/weight-badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Icon } from "@/components/ui/icon";
import { ICON_NAMES } from "@/lib/design/icons";
import { InteractiveDemos } from "./interactive-demos";

export const metadata: Metadata = {
  title: "Design System · Gestão App",
  description: "Tokens e componentes Material 3 do Gestão App.",
};

type Swatch = { name: string; bg: string; fg?: string };

const pair = (role: string): Swatch[] => [
  { name: role, bg: `--md-sys-color-${role}`, fg: `--md-sys-color-on-${role}` },
  {
    name: `on-${role}`,
    bg: `--md-sys-color-on-${role}`,
    fg: `--md-sys-color-${role}`,
  },
  {
    name: `${role}-container`,
    bg: `--md-sys-color-${role}-container`,
    fg: `--md-sys-color-on-${role}-container`,
  },
  {
    name: `on-${role}-container`,
    bg: `--md-sys-color-on-${role}-container`,
    fg: `--md-sys-color-${role}-container`,
  },
];

const weight = (name: string): Swatch[] => [
  {
    name,
    bg: `--md-extended-color-${name}-color`,
    fg: `--md-extended-color-${name}-on-color`,
  },
  {
    name: `on-${name}`,
    bg: `--md-extended-color-${name}-on-color`,
    fg: `--md-extended-color-${name}-color`,
  },
  {
    name: `${name}-container`,
    bg: `--md-extended-color-${name}-color-container`,
    fg: `--md-extended-color-${name}-on-color-container`,
  },
  {
    name: `on-${name}-container`,
    bg: `--md-extended-color-${name}-on-color-container`,
    fg: `--md-extended-color-${name}-color-container`,
  },
];

const surface = (role: string, fg = "--md-sys-color-on-surface"): Swatch => ({
  name: role,
  bg: `--md-sys-color-${role}`,
  fg,
});

const COLOR_GROUPS: { title: string; swatches: Swatch[] }[] = [
  { title: "Primária", swatches: pair("primary") },
  { title: "Secundária", swatches: pair("secondary") },
  { title: "Terciária", swatches: pair("tertiary") },
  { title: "Erro", swatches: pair("error") },
  {
    title: "Superfícies",
    swatches: [
      surface("surface"),
      surface("on-surface", "--md-sys-color-surface"),
      surface("surface-variant", "--md-sys-color-on-surface-variant"),
      surface("on-surface-variant", "--md-sys-color-surface-variant"),
      surface("surface-container-lowest"),
      surface("surface-container-low"),
      surface("surface-container"),
      surface("surface-container-high"),
      surface("surface-container-highest"),
    ],
  },
  {
    title: "Contorno e inversas",
    swatches: [
      { name: "outline", bg: "--md-sys-color-outline" },
      { name: "outline-variant", bg: "--md-sys-color-outline-variant" },
      surface("inverse-surface", "--md-sys-color-inverse-on-surface"),
      surface("inverse-on-surface", "--md-sys-color-inverse-surface"),
      surface("inverse-primary", "--md-sys-color-inverse-surface"),
    ],
  },
  { title: "Peso leve", swatches: weight("leve") },
  { title: "Peso média", swatches: weight("media") },
  { title: "Peso pesada", swatches: weight("pesada") },
];

const TYPESCALE = [
  { className: "text-display-l", name: "Display L", spec: "57/64 · 400" },
  { className: "text-display-m", name: "Display M", spec: "45/52 · 400" },
  { className: "text-display-s", name: "Display S", spec: "36/44 · 400" },
  { className: "text-headline-l", name: "Headline L", spec: "32/40 · 400" },
  { className: "text-headline-m", name: "Headline M", spec: "28/36 · 400" },
  { className: "text-headline-s", name: "Headline S", spec: "24/32 · 400" },
  { className: "text-title-l", name: "Title L", spec: "22/28 · 400" },
  { className: "text-title-m", name: "Title M", spec: "16/24 · 500" },
  { className: "text-title-s", name: "Title S", spec: "14/20 · 500" },
  { className: "text-body-l", name: "Body L", spec: "16/24 · 400" },
  { className: "text-body-m", name: "Body M", spec: "14/20 · 400" },
  { className: "text-body-s", name: "Body S", spec: "12/16 · 400" },
  { className: "text-label-l", name: "Label L", spec: "14/20 · 500" },
  { className: "text-label-m", name: "Label M", spec: "12/16 · 500" },
  { className: "text-label-s", name: "Label S", spec: "11/16 · 500" },
];

const SHAPES = [
  { className: "rounded-m3-none", name: "m3-none", value: "0" },
  { className: "rounded-m3-xs", name: "m3-xs", value: "4px" },
  { className: "rounded-m3-sm", name: "m3-sm", value: "8px" },
  { className: "rounded-m3-md", name: "m3-md", value: "12px" },
  { className: "rounded-m3-lg", name: "m3-lg", value: "16px" },
  { className: "rounded-m3-xl", name: "m3-xl", value: "28px" },
  { className: "rounded-m3-full", name: "m3-full", value: "total" },
];

const ELEVATIONS = [
  { className: "shadow-elevation-0", name: "Nível 0" },
  { className: "shadow-elevation-1", name: "Nível 1" },
  { className: "shadow-elevation-2", name: "Nível 2" },
  { className: "shadow-elevation-3", name: "Nível 3" },
  { className: "shadow-elevation-4", name: "Nível 4" },
  { className: "shadow-elevation-5", name: "Nível 5" },
];

const STATES = [
  { label: "Normal" },
  { label: "Hover", preview: "hover" },
  { label: "Foco", preview: "focus" },
  { label: "Pressionado", preview: "pressed" },
  { label: "Desativado", disabled: true },
] as const;

const BUTTON_VARIANTS = [
  { variant: "filled", name: "Filled" },
  { variant: "tonal", name: "Tonal" },
  { variant: "outlined", name: "Outlined" },
  { variant: "text", name: "Text" },
  { variant: "elevated", name: "Elevated" },
] as const;

const NAV_ITEMS: NavItem[] = [
  { href: "/hoje", icon: "today", label: "Hoje" },
  { href: "/caixa", icon: "inbox", label: "Caixa" },
  { href: "/projetos", icon: "folder", label: "Projetos" },
  { href: "/kanban", icon: "view_kanban", label: "Kanban" },
  { href: "/configuracoes", icon: "settings", label: "Ajustes" },
];

function Section({
  id,
  title,
  children,
}: {
  id: string;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section aria-labelledby={id} className="flex flex-col gap-4">
      <h2 id={id} className="text-headline-s">
        {title}
      </h2>
      {children}
    </section>
  );
}

function Demo({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3">
      <h3 className="text-title-m text-on-surface-variant">{title}</h3>
      {children}
    </div>
  );
}

function StateCaption({ children }: { children: React.ReactNode }) {
  return (
    <span className="text-label-s text-on-surface-variant">{children}</span>
  );
}

export default function DesignPage() {
  return (
    <main className="mx-auto flex w-full max-w-5xl flex-col gap-12 px-4 py-8 sm:px-6">
      <header className="flex flex-col gap-2">
        <h1 className="text-headline-l sm:text-display-s">Design System</h1>
        <p className="max-w-2xl text-body-l text-on-surface-variant">
          Material Design 3 do Gestão App: cores geradas da semente, tipografia,
          formas, elevação, ícones e componentes. Claro e escuro seguem o
          sistema.
        </p>
      </header>

      <Section id="cores" title="Cores">
        {COLOR_GROUPS.map((group) => (
          <Demo key={group.title} title={group.title}>
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-5">
              {group.swatches.map((swatch) => (
                <li key={swatch.name} className="flex min-w-0 flex-col gap-1">
                  <div
                    className="flex h-16 items-end rounded-m3-sm border border-outline-variant p-2 text-title-m"
                    style={{
                      backgroundColor: `var(${swatch.bg})`,
                      color: swatch.fg ? `var(${swatch.fg})` : undefined,
                    }}
                  >
                    {swatch.fg ? "Aa" : null}
                  </div>
                  <span className="truncate text-body-s text-on-surface-variant">
                    {swatch.name}
                  </span>
                </li>
              ))}
            </ul>
          </Demo>
        ))}
      </Section>

      <Section id="tipografia" title="Tipografia (Roboto)">
        <ul className="flex flex-col gap-4">
          {TYPESCALE.map((type) => (
            <li
              key={type.name}
              className="flex flex-col gap-1 border-b border-outline-variant pb-3"
            >
              <span className="text-label-m text-on-surface-variant">
                {type.name} · {type.spec}
              </span>
              <span className={`${type.className} break-words`}>
                Gestão de projetos
              </span>
            </li>
          ))}
        </ul>
      </Section>

      <Section id="formas" title="Formas">
        <ul className="flex flex-wrap gap-4">
          {SHAPES.map((shape) => (
            <li key={shape.name} className="flex flex-col items-center gap-2">
              <div
                className={`size-20 bg-primary-container ${shape.className}`}
              />
              <span className="text-body-s text-on-surface-variant">
                {shape.name} · {shape.value}
              </span>
            </li>
          ))}
        </ul>
      </Section>

      <Section id="elevacao" title="Elevação">
        <p className="text-body-m text-on-surface-variant">
          Superfícies em camadas de tom; a sombra aparece só em FAB, menus e
          diálogos.
        </p>
        <ul className="flex flex-wrap gap-6">
          {ELEVATIONS.map((level) => (
            <li
              key={level.name}
              className={`flex size-24 items-center justify-center rounded-m3-md bg-surface-container-low text-label-l ${level.className}`}
            >
              {level.name}
            </li>
          ))}
        </ul>
      </Section>

      <Section id="icones" title="Ícones (Material Symbols Outlined)">
        <div className="flex flex-wrap items-center gap-6 text-body-m">
          <span className="flex items-center gap-2">
            <Icon name="today" /> Contorno
          </span>
          <span className="flex items-center gap-2">
            <Icon name="today" filled /> Preenchido (só item ativo da navegação)
          </span>
          <span className="flex items-center gap-2">
            <Icon name="palette" size={20} />
            <Icon name="palette" size={24} />
            <Icon name="palette" size={40} /> 20 · 24 · 40
          </span>
        </div>
        <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-6">
          {ICON_NAMES.map((name) => (
            <li
              key={name}
              className="flex min-w-0 items-center gap-2 rounded-m3-sm bg-surface-container-low p-2"
            >
              <Icon name={name} />
              <span className="truncate text-body-s text-on-surface-variant">
                {name}
              </span>
            </li>
          ))}
        </ul>
      </Section>

      <Section id="componentes" title="Componentes">
        <Demo title="Botões">
          <div className="flex flex-col gap-4">
            {BUTTON_VARIANTS.map(({ variant, name }) => (
              <div key={variant} className="flex flex-wrap items-end gap-3">
                {STATES.map((state) => (
                  <div
                    key={state.label}
                    className="flex flex-col items-start gap-1"
                  >
                    <StateCaption>{state.label}</StateCaption>
                    <Button
                      variant={variant}
                      data-preview={
                        "preview" in state ? state.preview : undefined
                      }
                      disabled={"disabled" in state}
                      tabIndex={"preview" in state ? -1 : undefined}
                    >
                      {name}
                    </Button>
                  </div>
                ))}
                <div className="flex flex-col items-start gap-1">
                  <StateCaption>Com ícone</StateCaption>
                  <Button variant={variant}>
                    <Icon name="add" size={20} />
                    Nova tarefa
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </Demo>

        <Demo title="Cards">
          <div className="grid gap-4 sm:grid-cols-3">
            {(["elevated", "filled", "outlined"] as const).map((variant) => (
              <Card key={variant} variant={variant}>
                <CardHeader>
                  <CardTitle>Card {variant}</CardTitle>
                  <CardDescription>
                    App de projetos · Construção do MVP
                  </CardDescription>
                </CardHeader>
                <CardContent className="flex items-center gap-3">
                  <WeightBadge weight={2} />
                  <span className="text-body-m text-on-surface-variant">
                    Vence amanhã
                  </span>
                </CardContent>
                <CardFooter>
                  <Button variant="text">Abrir</Button>
                </CardFooter>
              </Card>
            ))}
          </div>
        </Demo>

        <Demo title="Chips">
          <div className="flex flex-wrap items-end gap-3">
            <div className="flex flex-col items-start gap-1">
              <StateCaption>Assist</StateCaption>
              <Chip variant="assist" icon="link">
                Abrir no Figma
              </Chip>
            </div>
            <div className="flex flex-col items-start gap-1">
              <StateCaption>Filter</StateCaption>
              <Chip variant="filter">Esta semana</Chip>
            </div>
            <div className="flex flex-col items-start gap-1">
              <StateCaption>Filter selecionado</StateCaption>
              <Chip variant="filter" selected>
                Esta semana
              </Chip>
            </div>
            <div className="flex flex-col items-start gap-1">
              <StateCaption>Hover</StateCaption>
              <Chip variant="filter" data-preview="hover" tabIndex={-1}>
                Esta semana
              </Chip>
            </div>
            <div className="flex flex-col items-start gap-1">
              <StateCaption>Foco</StateCaption>
              <Chip variant="filter" data-preview="focus" tabIndex={-1}>
                Esta semana
              </Chip>
            </div>
            <div className="flex flex-col items-start gap-1">
              <StateCaption>Desativado</StateCaption>
              <Chip variant="assist" icon="link" disabled>
                Abrir no Figma
              </Chip>
            </div>
            <div className="flex flex-col items-start gap-1">
              <StateCaption>Input</StateCaption>
              <Chip variant="input" icon="label">
                design
              </Chip>
            </div>
          </div>
        </Demo>

        <Demo title="Progresso">
          <div className="flex flex-col gap-4">
            {[0, 68, 100].map((value) => (
              <div key={value} className="flex items-center gap-4">
                <LinearProgress
                  value={value}
                  label={`Progresso do projeto: ${value}%`}
                  className="max-w-md"
                />
                <span className="w-10 shrink-0 text-label-l text-on-surface-variant">
                  {value}%
                </span>
              </div>
            ))}
            <div className="flex items-center gap-6">
              {[0, 25, 68, 100].map((value) => (
                <CircularProgress
                  key={value}
                  value={value}
                  label={`Progresso da etapa: ${value}%`}
                />
              ))}
            </div>
          </div>
        </Demo>

        <Demo title="Pesos">
          <div className="flex flex-wrap gap-3">
            <WeightBadge weight={1} />
            <WeightBadge weight={2} />
            <WeightBadge weight={3} />
          </div>
        </Demo>

        <Demo title="FAB">
          <div className="flex flex-wrap items-end gap-6">
            <div className="flex flex-col items-start gap-2">
              <StateCaption>Normal</StateCaption>
              <Fab icon="add" label="Capturar" />
            </div>
            <div className="flex flex-col items-start gap-2">
              <StateCaption>Hover</StateCaption>
              <Fab
                icon="add"
                label="Capturar (hover)"
                data-preview="hover"
                tabIndex={-1}
              />
            </div>
            <div className="flex flex-col items-start gap-2">
              <StateCaption>Foco</StateCaption>
              <Fab
                icon="add"
                label="Capturar (foco)"
                data-preview="focus"
                tabIndex={-1}
              />
            </div>
            <div className="flex flex-col items-start gap-2">
              <StateCaption>Desativado</StateCaption>
              <Fab icon="add" label="Capturar (desativado)" disabled />
            </div>
            <div className="flex flex-col items-start gap-2">
              <StateCaption>Extended</StateCaption>
              <Fab icon="add" label="Capturar" extended />
            </div>
          </div>
        </Demo>

        <Demo title="Navegação (item ativo: Hoje)">
          <div className="flex flex-col gap-6 sm:flex-row sm:items-start">
            <div className="w-fit rounded-m3-md border border-outline-variant">
              <NavigationRail
                items={NAV_ITEMS}
                activeHref="/hoje"
                aria-label="Exemplo de navigation rail"
              />
            </div>
            <div className="w-full max-w-md overflow-hidden rounded-m3-md border border-outline-variant">
              <NavigationBar
                items={NAV_ITEMS}
                activeHref="/hoje"
                aria-label="Exemplo de navigation bar"
              />
            </div>
          </div>
        </Demo>

        <InteractiveDemos />
      </Section>
    </main>
  );
}
