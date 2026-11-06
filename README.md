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
2. troque cada ícone importado no componente gerado por `<Icon name="…" />` e acrescente o nome em `ICON_NAMES` (`lib/design/icons.ts`);
3. confira o import do `cn`: o shadcn 4.23 (estilo `base-nova`) gerou `import { cn } from "cn"` e instalou o pacote npm `cn`, que não tem nada a ver com o projeto. O certo é `import { cn } from "@/lib/utils"`; remova o pacote com `pnpm remove cn` (e também `next-themes`, se ele entrar junto com o `sonner`: o tema segue o sistema);
4. reestilize com os tokens M3 (`bg-surface-container`, `rounded-m3-*`, `text-label-l`…), sem cores, raios ou tamanhos de fonte soltos.

## Tema (Material 3)

`pnpm theme --seed "#7c3aed"` gera as cores (esquema Tonal Spot, claro e escuro, e as cores dos pesos) e reescreve só o bloco `@generated:colors` de `styles/m3-tokens.css`. A galeria fica em `/design`.

## Login (Supabase Auth)

Rotas públicas: `/login`, `/auth/*` e `/design`; o resto exige sessão (`proxy.ts`). As rotas `/api/*` usam `requireUser()` e respondem 401. Na v1 o login é só pelo **link mágico por e-mail**. Configure no painel do Supabase (Authentication):

1. **URL Configuration:** Site URL = endereço do app na Vercel; em Redirect URLs, inclua `http://localhost:3000/auth/callback` e `https://<seu-app>.vercel.app/auth/callback`.
2. Crie a sua conta uma vez (**Users → Add user**, ou com cadastro ligado) e depois desative novos cadastros (**Sign In / Providers → Allow new users to sign up** desligado). O link por e-mail já usa `shouldCreateUser: false`.
3. **Opcional, Google:** em **Providers → Google**, ative com o cliente OAuth do Google Cloud (pessoal, gratuito) e defina `NEXT_PUBLIC_AUTH_GOOGLE=true` no `.env.local` e na Vercel. Sem essa variável, o botão "Entrar com Google" não aparece.

Os testes E2E sobem o servidor com `NEXT_DIST_DIR=.next-e2e`, numa pasta de build separada da `.next`: rodar `pnpm build` ou `pnpm dev` antes não trava o `pnpm test:e2e`.
