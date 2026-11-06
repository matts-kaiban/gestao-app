# Gestão App

App pessoal de gestão de projetos e tarefas (PWA), feito com Next.js e Supabase. Interface em português do Brasil, com captura rápida, visão "Hoje", projetos, kanban e apoio de IA. Os documentos de produto e técnica ficam em `docs/` (PRD e TRD).

## Rodar localmente

Pré-requisitos: Node 24 e pnpm.

```bash
pnpm install
cp .env.example .env.local   # no PowerShell: Copy-Item .env.example .env.local
pnpm dev
```

Preencha o `.env.local` com as chaves do seu projeto Supabase e da IA. Abra http://localhost:3000.

## Scripts

| Comando          | O que faz                                 |
| ---------------- | ----------------------------------------- |
| `pnpm dev`       | servidor de desenvolvimento               |
| `pnpm build`     | build de produção                         |
| `pnpm lint`      | ESLint                                    |
| `pnpm typecheck` | checagem de tipos (`tsc --noEmit`)        |
| `pnpm test`      | testes unitários e de integração (Vitest) |
| `pnpm test:e2e`  | testes de ponta a ponta (Playwright)      |

Para o Playwright, instale o navegador uma vez: `pnpm exec playwright install chromium`.

## Ícones e componentes do shadcn

O app usa só **Material Symbols Outlined**, sempre pelo componente `<Icon>` (`components/ui/icon.tsx`). O `components.json` não tem um `iconLibrary` que desligue os ícones (o shadcn só aceita `lucide`, `tabler`, `hugeicons`, `phosphor` e `remixicon`, e cai em `lucide` quando o campo falta). Por isso, depois de cada `pnpm dlx shadcn add …`:

1. confira que o `package.json` continua sem `lucide-react` (ou outra biblioteca de ícones); se entrou, rode `pnpm remove lucide-react`;
2. troque cada ícone importado no componente gerado por `<Icon name="…" />` e acrescente o nome em `ICON_NAMES` (`lib/design/icons.ts`).
