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
