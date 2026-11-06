# Gestão App v1: plano de construção

> **Para agentes:** SUB-SKILL OBRIGATÓRIA: use superpowers:subagent-driven-development (recomendado) ou superpowers:executing-plans para executar este plano tarefa por tarefa. Os passos usam checkbox (`- [ ]`) para acompanhamento.

**Objetivo:** entregar a v1 do Gestão App, uma aplicação web/PWA pessoal que troca o Trello. Ela tem captura rápida de ideias, quebra de projetos em etapas e tarefas por IA gratuita, central do projeto com progresso e ponto de retomada, lista Hoje e kanban, tudo sincronizado entre computadores e celular.

**Arquitetura:** Next.js (App Router) hospedado na Vercel Hobby. O navegador lê e escreve direto no Supabase (Postgres + Auth + Storage, plano Free), protegido por RLS. As chamadas de IA passam por route handlers no servidor, usando o AI SDK com o Gemini (grátis) e o Groq como reserva. As regras de negócio são funções puras em `lib/domain`, testadas isoladamente.

**Stack:** Next.js + React + TypeScript estrito, Tailwind + shadcn/ui vestidos com **Material Design 3** (`@material/material-color-utilities`, Roboto, Material Symbols), `@supabase/supabase-js` + `@supabase/ssr`, TanStack Query, Zustand, `@dnd-kit`, TipTap, `date-fns` + `date-fns-tz`, `zod`, AI SDK (`ai`, `@ai-sdk/google`, `@ai-sdk/groq`), Vitest, Playwright, pnpm.

**Spec:** `docs/PRD.md` e `docs/TRD.md` (aprovados em 06/11/2026). Quem executar este plano deve ler os dois.

## Restrições globais

Todos os requisitos de cada tarefa incluem, implicitamente, esta seção.

- **Custo zero:** nenhuma conta com cartão de crédito. Nenhuma dependência paga. Nada de API da OpenAI nem da Anthropic.
- **Repositório:** o código fica em `C:\dev\gestao-app`, **fora do OneDrive**, num repositório **privado no GitHub pessoal** do Matheus. Os documentos vão para `docs/` do repositório na Tarefa 1.
- **Interface:** toda em **português do Brasil**, com tema claro e escuro seguindo o sistema.
- **Design System:** **Material Design 3** (TRD §2.3). Cores, tipo, cantos, estados e movimento vêm só dos tokens `--md-sys-*` e das classes Tailwind ligadas a eles. Não use valores hexadecimais, raios ou tamanhos de fonte soltos nos componentes. Componentes novos seguem a spec do componente correspondente em m3.material.io.
- **Ícones:** só **Material Symbols Outlined** (peso 400), sempre pelo componente `<Icon>`. É uma **exceção, pedida pelo Matheus, à regra global** de usar RuneIcons, e vale só neste projeto. Nenhuma outra biblioteca de ícones, nem SVG desenhado à mão. Um ícone novo entra em `ICON_NAMES`.
- **Fuso e datas:** todo cálculo de "hoje" usa `America/Sao_Paulo`. Datas sem hora ficam no formato `YYYY-MM-DD`. A semana vai de **segunda a domingo**.
- **Pesos:** leve = 1, média = 2, pesada = 3. O progresso é ponderado e conta só tarefas finitas, nunca as recorrentes.
- **IA (IA10):** nunca grava nada sem confirmação do usuário. No máximo **3 perguntas** no `classify` e no máximo **3 projetos de referência** no aprendizado.
- **Privacidade (TRD 5.4):** um projeto com `ai_disabled = true` nunca é enviado para a IA, nem como referência de aprendizado.
- **Segurança:** toda tabela tem `user_id` com RLS `user_id = auth.uid()`. A chave da IA e a `service_role` do Supabase só existem no servidor e no CI, nunca no navegador.
- **Sessão de trabalho:** uma sessão aberta por usuário. Ela expira depois de **2 h** sem atividade.
- **Anexos:** no máximo **10 MB** por arquivo, num bucket privado `attachments`.
- **Kanban:** colunas fixas **A fazer / Fazendo / Feito** (`todo` / `doing` / `done`).
- **Commits:** terminam com `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Foco de revisão

Situações que a spec implica e que mais podem incomodar no uso real. Cada uma tem um teste na tarefa dona do código.

1. **Virada de dia no fuso errado:** os servidores da Vercel rodam em UTC. Uma tarefa concluída às 22h em Brasília precisa contar para o mesmo dia, e o Hoje das 23h ainda é o dia corrente. Teste na Tarefa 4 (`todayInSaoPaulo`).
2. **IA gratuita devolvendo lixo:** JSON fora do esquema, mais de 3 perguntas, etapa sem tarefas ou peso inválido. O servidor valida, tenta de novo uma vez e corta para no máximo 3 perguntas. Se falhar, mostra o erro sem perder o item. Testes na Tarefa 11.
3. **Dois dispositivos ao mesmo tempo:** abrir "Continuar" no celular com uma sessão aberta no PC encerra a sessão do PC, e nunca ficam duas abertas. A regra é garantida no banco. Testes nas Tarefas 2 e 13.
4. **Apagar etapa ou projeto com tarefas:** cascata correta, evento `deleted` gravado com cópia da tarefa, e progresso de projeto sem tarefas = 0, nunca `NaN`. Testes nas Tarefas 2 e 4.
5. **Captura que falha ou é vazia:** texto só com espaços é rejeitado. Se o salvamento falhar (rede), o texto continua no campo e num rascunho local, e não se perde. Teste na Tarefa 10.

---

## Mapa de arquivos

```
app/
  (auth)/login/page.tsx                 login (Google / link mágico)
  auth/callback/route.ts                troca de código por sessão
  (app)/layout.tsx                      shell: navegação, captura rápida, providers
  (app)/hoje/page.tsx                   Hoje (V1)
  (app)/todas/page.tsx                  Todas as tarefas (V1b)
  (app)/caixa/page.tsx                  Caixa de entrada + processamento com IA
  (app)/projetos/page.tsx               lista de projetos
  (app)/projetos/[id]/page.tsx          central do projeto (lista | kanban)
  (app)/kanban/page.tsx                 kanban geral
  (app)/configuracoes/page.tsx          categorias, IA, uso, exportação
  capturar/page.tsx                     captura mínima (atalho)
  api/ai/{classify,breakdown,split-task,stage-tasks,resume-note}/route.ts
  api/export/route.ts                   exportar tudo (.zip)
  manifest.ts                           manifesto PWA
  design/page.tsx                       galeria do Design System (tokens e componentes)
components/ui/                          shadcn reestilizado com M3 + icon.tsx
components/m3/                          componentes M3 próprios (FAB, navegação, chips, progresso…)
components/                             UI por área (projects/, tasks/, inbox/, ai/, session/)
styles/m3-tokens.css                    tokens do Material 3
lib/design/                             theme.ts (cores a partir da semente), icons.ts
scripts/generate-theme.ts               pnpm theme --seed <cor>
lib/domain/                             types, dates, progress, next-task, recurrence, today, session
lib/ai/                                 schemas, provider, prompts/, context, edits, guard
lib/data/                               repositórios supabase + hooks TanStack Query
lib/supabase/                           client.ts, server.ts, middleware.ts, database.types.ts
middleware.ts                           proteção de rotas
supabase/migrations/                    SQL versionado
.github/workflows/{ci,backup}.yml
tests/unit/ tests/integration/ tests/e2e/ tests/fixtures/ai/
```

---

### Tarefa 1: Fundação do repositório

**Arquivos:**
- Criar: projeto Next.js em `C:\dev\gestao-app`, `vitest.config.ts`, `playwright.config.ts`, `tests/unit/sanity.test.ts`, `.github/workflows/ci.yml`, `.env.example`, `README.md`
- Copiar: `docs/PRD.md`, `docs/TRD.md`, `docs/mockups/`, `docs/superpowers/plans/` da pasta do OneDrive

**Interfaces:**
- Produz: os scripts `pnpm test` (Vitest), `pnpm test:e2e` (Playwright), `pnpm lint`, `pnpm build` e `pnpm typecheck`.

- [ ] **Passo 1 (ação do Matheus):** criar contas pessoais **sem cartão** em GitHub, Supabase, Vercel, Google AI Studio e Groq. Criar o repositório privado vazio `gestao-app`.
- [ ] **Passo 2:** `pnpm create next-app@latest gestao-app --ts --tailwind --eslint --app --no-src-dir --import-alias "@/*"` em `C:\dev`. Ativar `"strict": true`. Instalar Vitest, Playwright, Prettier e shadcn/ui (`pnpm dlx shadcn@latest init`). Os ícones e o tema entram na Tarefa 1B.
- [ ] **Passo 3:** escrever `tests/unit/sanity.test.ts`, que espera `1 + 1 === 2`, e rodar `pnpm test`. Esperado: PASS.
- [ ] **Passo 4:** escrever `.env.example` com `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `GOOGLE_GENERATIVE_AI_API_KEY`, `GEMINI_MODEL`, `GROQ_API_KEY`, `GROQ_MODEL`, `AI_MOCK`, `SUPABASE_TEST_URL`, `SUPABASE_TEST_ANON_KEY` e `SUPABASE_TEST_SERVICE_ROLE_KEY`.
- [ ] **Passo 5:** escrever o `ci.yml`, que roda `pnpm lint && pnpm typecheck && pnpm test` em push e pull request.
- [ ] **Passo 6:** rodar `pnpm build`. Esperado: build sem erros.
- [ ] **Passo 7:** commit `chore: fundação do projeto` e push para o GitHub.

---

### Tarefa 1B: Design System Material 3

Tudo o que é visual nas tarefas seguintes usa o que esta tarefa produz. A referência é o TRD §2.3.

**Arquivos:**
- Criar: `scripts/generate-theme.ts`, `styles/m3-tokens.css` (cores geradas pelo script + escalas fixas de tipo, forma, estado e movimento), `lib/design/theme.ts`, `components/ui/icon.tsx`, `lib/design/icons.ts`
- Criar: `components/m3/{fab,navigation-rail,navigation-bar,segmented-button,chip,linear-progress,circular-progress,weight-badge}.tsx`
- Criar: `app/design/page.tsx` (galeria de tokens e componentes)
- Modificar: `app/globals.css` (Tailwind `@theme` e variáveis do shadcn apontando para `--md-sys-*`, utilitário `state-layer`), `app/layout.tsx` (Roboto via `next/font/google`, link dos Material Symbols), componentes shadcn em `components/ui/`
- Teste: `tests/unit/design/theme.test.ts`, `tests/unit/design/icons.test.ts`, `tests/e2e/design.spec.ts`

**Interfaces:**
- Produz:
  - `buildScheme(seed: string): { light: Record<M3ColorRole, string>; dark: Record<M3ColorRole, string> }` em `lib/design/theme.ts`, usando `@material/material-color-utilities` com o esquema **Tonal Spot**. `M3ColorRole` cobre `primary`, `on-primary`, `primary-container`, `on-primary-container`, os mesmos quatro de `secondary`, `tertiary` e `error`, mais `surface`, `on-surface`, `surface-variant`, `on-surface-variant`, `surface-container-lowest|low|(default)|high|highest`, `outline`, `outline-variant`, `inverse-surface`, `inverse-on-surface` e `inverse-primary`.
  - `buildCustomColor(seed: string, color: string): { light: {color,onColor,container,onContainer}; dark: {…} }`, harmonizado com a semente. Usado nos pesos `leve` `#16a34a`, `media` `#d97706` e `pesada` `#dc2626`.
  - `pnpm theme --seed "#7c3aed"`: reescreve o bloco de cores de `styles/m3-tokens.css`, com o claro em `:root` e o escuro em `@media (prefers-color-scheme: dark)`. A semente padrão é `#7c3aed`.
  - Classes Tailwind ligadas aos tokens, por exemplo `bg-primary`, `text-on-primary`, `bg-surface-container-high`, `rounded-m3-md` e `text-title-m`. **As tarefas seguintes usam só essas classes, sem cores hexadecimais nem raios soltos.**
  - `<Icon name: IconName; filled?: boolean; size?: 20|24|40; label?: string />`: sem `label`, o ícone fica `aria-hidden`. `IconName` é o tipo derivado da lista `ICON_NAMES` em `lib/design/icons.ts`, e `materialSymbolsHref(names)` monta a URL do Google Fonts com `icon_names`, para baixar só os ícones usados.
  - Os componentes M3: `<Fab icon label onClick/>`, `<NavigationRail items/>`, `<NavigationBar items/>` (`items: {href, icon: IconName, label}[]`, com o item ativo preenchido), `<SegmentedButton options value onChange/>`, `<Chip variant="assist"|"filter"|"input" selected?/>`, `<LinearProgress value/>`, `<CircularProgress value/>` (0–100, com `aria-valuenow`) e `<WeightBadge weight={1|2|3}/>`.
  - Os componentes shadcn reestilizados: `Button` com as variantes `filled | tonal | outlined | text | elevated`, `Card` com `elevated | filled | outlined`, `Dialog`, `Drawer` (bottom sheet), `DropdownMenu`, `Input` (outlined text field), `Tooltip`, `Calendar` e `Sonner` (snackbar).

- [ ] **Passo 1:** escrever os testes que devem falhar:
  - `theme.test.ts › gera papéis claro e escuro a partir da semente`: `buildScheme('#7c3aed')` tem todos os `M3ColorRole` nos dois modos, em hexadecimal.
  - `theme.test.ts › contraste mínimo 4.5:1`: nos dois modos, `primary`/`on-primary`, `surface`/`on-surface` e `primary-container`/`on-primary-container` têm razão de contraste ≥ 4.5.
  - `theme.test.ts › cores dos pesos harmonizadas e legíveis`: `buildCustomColor('#7c3aed', '#16a34a')` tem `container`/`onContainer` com contraste ≥ 4.5 nos dois modos.
  - `icons.test.ts › ICON_NAMES sem repetição e em ordem alfabética`, porque o Google Fonts exige `icon_names` ordenado.
  - `icons.test.ts › materialSymbolsHref inclui família Outlined, eixos e icon_names`.
- [ ] **Passo 2:** rodar `pnpm vitest run tests/unit/design`. Esperado: FAIL.
- [ ] **Passo 3:** implementar `theme.ts`, `generate-theme.ts` e `icons.ts`, e rodar `pnpm theme`. Na documentação do Google Fonts, conferir o formato atual do parâmetro `icon_names` antes de fixar a URL. Se ele não existir mais, usar o pacote `@material-symbols/svg-400` (estilo outlined) dentro do mesmo `<Icon>`, sem mudar a interface.
- [ ] **Passo 4:** rodar `pnpm vitest run tests/unit/design`. Esperado: PASS.
- [ ] **Passo 5:** ligar os tokens no `globals.css`, reestilizar os componentes shadcn seguindo as specs de m3.material.io (alturas, cantos, camadas de estado) e criar os componentes de `components/m3/`.
- [ ] **Passo 6:** montar `/design` com as amostras de cor (todos os papéis), a escala de tipo, as formas, os ícones e todos os componentes nos estados normal, hover, foco, desativado e selecionado.
- [ ] **Passo 7:** escrever `design.spec.ts › /design sem violações de acessibilidade no claro e no escuro` (`@axe-core/playwright`, rodando com `colorScheme: 'light'` e `'dark'`). Rodar. Esperado: PASS.
- [ ] **Passo 8 (ação do Matheus):** abrir `/design` no computador e no celular e aprovar ou ajustar: trocar a semente (`pnpm theme --seed …`) ou mandar as Variables do Figma (Material Theme Builder), que substituem as cores geradas mantendo os mesmos nomes de token.
- [ ] **Passo 9:** commit `feat(design): design system Material 3, tokens, ícones e galeria`.

---

### Tarefa 2: Esquema do banco, RLS, histórico e busca

**Arquivos:**
- Criar: `supabase/migrations/0001_schema.sql`, `0002_rls.sql`, `0003_task_events.sql`, `0004_search.sql`, `0005_storage.sql`
- Criar: `lib/supabase/database.types.ts` (gerado), `tests/integration/helpers.ts`, `tests/integration/rls.test.ts`, `tests/integration/schema.test.ts`

**Interfaces:**
- Produz:
  - as tabelas do TRD §3, mais `projects.ai_disabled boolean not null default false`;
  - o índice único parcial `work_sessions_one_open` em `(user_id) where ended_at is null`;
  - `search_all(q text) returns table(kind text, id uuid, title text, rank real)`;
  - `similar_projects(q text, category uuid, lim int) returns setof projects` (exclui `ai_disabled`);
  - o bucket privado `attachments` com política por `user_id` no primeiro segmento do caminho;
  - os helpers `createTestUser(): Promise<{client: SupabaseClient, userId: string}>` e `adminClient()` em `tests/integration/helpers.ts`.

**Detalhes do esquema:**
- `user_id` tem default `auth.uid()`.
- FKs de `stages`/`tasks`/`project_links` → `projects` com `on delete cascade`. `tasks.stage_id` também tem `on delete cascade`.
- `tasks.weight` tem `check (weight in (1,2,3))`.
- `tasks.status` tem `check (status in ('todo','doing','done'))`.
- A busca usa `unaccent` e a configuração `portuguese` em `tsvector` gerados, com índice GIN.

- [ ] **Passo 1 (ação do Matheus):** criar dois projetos no Supabase, `gestao-app` (produção) e `gestao-app-test` (testes de integração), e passar as chaves para o `.env.local`.
- [ ] **Passo 2:** escrever os testes que devem falhar:
  - `rls.test.ts › usuário B não lê nem altera projeto de A`: B faz `select` e recebe 0 linhas; B faz `update` e altera 0 linhas.
  - `schema.test.ts › apagar etapa apaga as tarefas dela e grava evento deleted com snapshot`: espera `task_events.type = 'deleted'` e `from_json->>'title'` igual ao título.
  - `schema.test.ts › segunda sessão aberta do mesmo usuário viola work_sessions_one_open`: espera o erro `23505`.
  - `schema.test.ts › search_all('referencia') acha tarefa "Buscar referências"`.
  - `schema.test.ts › similar_projects ignora projeto com ai_disabled`.
- [ ] **Passo 3:** rodar `pnpm vitest run tests/integration`. Esperado: FAIL (tabelas inexistentes).
- [ ] **Passo 4:** escrever as migrações. O trigger `log_task_event` (`after insert/update/delete on tasks`) grava:
  - `created` no insert;
  - `deleted` com `to_jsonb(old)` no delete;
  - no update, um evento por mudança: `renamed` (título), `moved` (etapa ou posição), `status_changed` ou `weight_changed`, com `from_json`/`to_json` contendo só os campos alterados.
- [ ] **Passo 5:** aplicar no projeto de teste (`supabase db push --db-url $SUPABASE_TEST_DB_URL`) e gerar os tipos (`supabase gen types typescript`).
- [ ] **Passo 6:** rodar `pnpm vitest run tests/integration`. Esperado: PASS.
- [ ] **Passo 7:** commit `feat(db): esquema, RLS, histórico de tarefas e busca`.

---

### Tarefa 3: Login e proteção de rotas

**Arquivos:**
- Criar: `lib/supabase/client.ts`, `lib/supabase/server.ts`, `lib/supabase/middleware.ts`, `middleware.ts`, `app/(auth)/login/page.tsx`, `app/auth/callback/route.ts`
- Teste: `tests/e2e/auth.spec.ts`

**Interfaces:**
- Produz:
  - `createBrowserSupabase(): SupabaseClient<Database>`;
  - `createServerSupabase(): Promise<SupabaseClient<Database>>`;
  - `requireUser(): Promise<{supabase, user}>`, que nas rotas `/api/*` lança uma resposta 401.

- [ ] **Passo 1:** teste e2e `rota /hoje sem sessão redireciona para /login`.
- [ ] **Passo 2:** rodar e ver falhar.
- [ ] **Passo 3:** implementar com `@supabase/ssr`. A tela de login tem os botões "Entrar com Google" e "Receber link por e-mail".
- [ ] **Passo 4 (ação do Matheus):** no Supabase, ativar o provedor Google com o cliente OAuth do Google Cloud pessoal (gratuito), entrar uma vez e então **desativar novos cadastros** (Auth → Settings).
- [ ] **Passo 5:** rodar o e2e. Esperado: PASS.
- [ ] **Passo 6:** commit `feat(auth): login e rotas protegidas`.

---

### Tarefa 4: Domínio: datas, progresso e próxima tarefa

**Arquivos:**
- Criar: `lib/domain/types.ts`, `lib/domain/dates.ts`, `lib/domain/progress.ts`, `lib/domain/next-task.ts`
- Teste: `tests/unit/domain/dates.test.ts`, `progress.test.ts`, `next-task.test.ts`

**Interfaces:**
- Produz:
  - `type Weight = 1 | 2 | 3`
  - `type TaskStatus = 'todo' | 'doing' | 'done'`
  - `type Recurrence = {type:'daily'} | {type:'weekdays'; days:number[] /*1=seg..7=dom*/} | {type:'timesPerWeek'; times:number}`
  - `interface DomainTask { id:string; projectId:string|null; stageId:string|null; title:string; weight:Weight; status:TaskStatus; position:number; dueDate:string|null; recurrence:Recurrence|null; completedAt:string|null }`
  - `interface DomainStage { id:string; projectId:string; name:string; position:number }`
  - `todayInSaoPaulo(now: Date): string` → `YYYY-MM-DD`
  - `weekRange(date: string): { start: string; end: string }` (de segunda a domingo)
  - `projectProgress(tasks: DomainTask[]): number` (inteiro de 0 a 100, arredondado)
  - `stageProgress(stageId: string, tasks: DomainTask[]): number`
  - `currentStage(stages: DomainStage[], tasks: DomainTask[]): DomainStage | null`
  - `nextTask(stages: DomainStage[], tasks: DomainTask[], overrideTaskId?: string | null): DomainTask | null`

- [ ] **Passo 1:** escrever os testes:
  - `todayInSaoPaulo(new Date('2026-11-07T01:30:00Z')) === '2026-11-06'` (22h30 em Brasília);
  - `weekRange('2026-11-08') → {start:'2026-11-02', end:'2026-11-08'}` (domingo pertence à semana iniciada na segunda);
  - progresso com tarefas [leve feita, média aberta, pesada feita] = `Math.round(4/6*100) = 67`;
  - recorrentes são ignoradas no progresso;
  - lista vazia = 0;
  - só recorrentes = 0;
  - `currentStage` pula a etapa 100% concluída;
  - `nextTask` dá preferência à tarefa `doing` dentro da etapa atual;
  - `nextTask` respeita o override aberto e ignora o override já concluído.
- [ ] **Passo 2:** rodar `pnpm vitest run tests/unit/domain`. Esperado: FAIL.
- [ ] **Passo 3:** implementar. Usar `formatInTimeZone` do `date-fns-tz` em `todayInSaoPaulo`. Tarefas finitas são as que têm `recurrence === null`.
- [ ] **Passo 4:** rodar os testes. Esperado: PASS.
- [ ] **Passo 5:** commit `feat(domain): datas, progresso e próxima tarefa`.

---

### Tarefa 5: Domínio: recorrência, Hoje e sessão

**Arquivos:**
- Criar: `lib/domain/recurrence.ts`, `lib/domain/today.ts`, `lib/domain/session.ts`
- Teste: `tests/unit/domain/recurrence.test.ts`, `today.test.ts`, `session.test.ts`

**Interfaces:**
- Consome: os tipos e `weekRange` da Tarefa 4.
- Produz:
  - `interface Completion { taskId:string; date:string }`
  - `isDueOn(task: DomainTask, date: string, completions: Completion[]): boolean`
  - `type TodayItem = {kind:'task'; task:DomainTask; overdue:boolean} | {kind:'recurring'; task:DomainTask} | {kind:'project'; projectId:string; name:string}`
  - `buildToday(input: {tasks:DomainTask[]; projects:{id:string;name:string;status:string}[]; completions:Completion[]; hiddenProjectIds:string[]; today:string}): TodayItem[]`
  - `SESSION_IDLE_MS = 7_200_000`
  - `sessionState(s: {startedAt:string; lastActivityAt:string; endedAt:string|null}, now: Date): {open:boolean; expired:boolean; endedAt:string|null}` (quando expira, `endedAt = lastActivityAt`)

- [ ] **Passo 1:** escrever os testes:
  - `daily` vence todo dia e some depois de concluída no dia;
  - `weekdays [1,3]` vence segunda e quarta, mas não terça;
  - `timesPerWeek 3` vence todo dia até haver 3 conclusões na semana e para de vencer depois disso;
  - a contagem do `timesPerWeek` reinicia na segunda;
  - o `buildToday` ordena atrasadas → de hoje → recorrentes → projetos;
  - o `buildToday` omite tarefa de projeto sem data;
  - o `buildToday` omite projeto `paused` e projeto oculto no dia;
  - uma tarefa concluída não aparece;
  - `sessionState` com última atividade há 2h01 → `expired:true`, com `endedAt` igual à última atividade;
  - `sessionState` com última atividade há 1h59 → `open:true`.
- [ ] **Passo 2:** rodar. Esperado: FAIL.
- [ ] **Passo 3:** implementar.
- [ ] **Passo 4:** rodar. Esperado: PASS.
- [ ] **Passo 5:** commit `feat(domain): recorrência, Hoje e sessão`.

---

### Tarefa 6: Camada de dados e shell do app

**Arquivos:**
- Criar: `lib/data/mappers.ts`, `lib/data/projects.ts`, `lib/data/tasks.ts`, `lib/data/stages.ts`, `lib/data/categories.ts`, `lib/data/query-keys.ts`, `components/providers.tsx`, `app/(app)/layout.tsx`, `app/(app)/projetos/page.tsx`
- Teste: `tests/integration/data.test.ts`, `tests/unit/mappers.test.ts`

**Interfaces:**
- Consome: `createBrowserSupabase` (Tarefa 3) e os tipos de domínio (Tarefa 4).
- Produz:
  - `toDomainTask(row: TaskRow): DomainTask`
  - `listProjects(sb, opts?: {status?: ProjectStatus[]}): Promise<ProjectWithProgress[]>`, onde `ProjectWithProgress = ProjectRow & { progress:number }`
  - `getProjectBundle(sb, id): Promise<{project:ProjectRow; stages:DomainStage[]; tasks:DomainTask[]; links:ProjectLinkRow[]; latestNote:ResumeNoteRow|null}>`
  - `createProject(sb, input:{name; categoryId?; deadline?; color?}): Promise<string>`
  - `createProjectFromStructure(sb, s: StructureInput, origin: 'ai'|'template'|'user', aiSuggestionId?: string): Promise<string>`, com `StructureInput = {name; categoryId?; deadline?; stages:{name; estWeeks?; tasks:{title; weight:Weight}[]}[]}`
  - `createTask`, `updateTask(sb, id, patch)`, `deleteTask`, `reorderTasks(sb, stageId, orderedIds)`
  - `createStage`, `updateStage`, `deleteStage`, `reorderStages`
  - os hooks `useProjects()`, `useProjectBundle(id)` e `useTaskMutation()`, com `refetchOnWindowFocus: true`

- [ ] **Passo 1:** escrever os testes:
  - `createProjectFromStructure cria 2 etapas e 5 tarefas na ordem, com origin='ai'`;
  - `listProjects devolve progress calculado` (usa `projectProgress`);
  - `toDomainTask converte recurrence jsonb e datas`.
- [ ] **Passo 2:** rodar. Esperado: FAIL.
- [ ] **Passo 3:** implementar. No `createProjectFromStructure`, inserir em sequência e, em caso de erro, apagar o projeto criado (a cascata limpa o resto). O shell usa `<NavigationRail>` no desktop e `<NavigationBar>` no celular (Tarefa 1B), com os itens Hoje, Caixa, Projetos, Kanban, Todas e Configurações, e o `<Fab>` "Capturar" sempre visível. A partir daqui, toda tela usa os componentes e as classes de token da Tarefa 1B: progresso com `LinearProgress`/`CircularProgress`, pesos com `WeightBadge`, troca lista/kanban com `SegmentedButton`, perguntas da IA com `Chip variant="filter"`, detalhe da tarefa em `Drawer` no celular e confirmações em snackbar com "desfazer".
- [ ] **Passo 4:** rodar. Esperado: PASS.
- [ ] **Passo 5:** commit `feat(data): repositórios, hooks e shell`.

---

### Tarefa 7: Central do projeto e lista do projeto

**Arquivos:**
- Criar: `app/(app)/projetos/[id]/page.tsx`, `components/projects/ProjectHeader.tsx`, `ResumeCard.tsx`, `StageList.tsx`, `TaskRow.tsx`, `ProjectLinks.tsx`, `NewProjectDialog.tsx`
- Teste: `tests/e2e/project.spec.ts`

**Interfaces:**
- Consome: `useProjectBundle`, `nextTask`, `currentStage`, `projectProgress` e `stageProgress`.
- Produz: o componente `<ResumeCard projectId />`, que a Tarefa 13 completa com a lógica de sessão. Aqui ele mostra só a nota e a próxima tarefa.

Layout conforme `docs/mockups/02-roadmap-e-central-do-projeto.html`:
- **Topo:** nome, categoria, prazo e a porcentagem grande.
- **Card "Onde você parou":** nota mais recente, próxima tarefa e botão Continuar (no-op até a Tarefa 13).
- **Etapas:** lista de etapas com porcentagem, e as tarefas dentro, editáveis inline. Dá para criar, renomear, apagar e reordenar com `@dnd-kit`, e mover tarefas entre etapas.
- **Links de apoio** (P1).
- **Alternância** entre Lista e Kanban.
- **Opção "Não enviar para a IA"** (`ai_disabled`).
- **Menu de status do projeto** (ativo / pausado / concluído / arquivado). Concluído e arquivado saem da lista principal e ficam num filtro "Encerrados" (G3).

- [ ] **Passo 1:** escrever o e2e `criar projeto manual, 1 etapa, 2 tarefas (leve, pesada), concluir a pesada → cabeçalho mostra 75%`.
- [ ] **Passo 2:** rodar. Esperado: FAIL.
- [ ] **Passo 3:** implementar.
- [ ] **Passo 4:** rodar. Esperado: PASS. Conferir também em viewport de celular (375×812) no mesmo spec.
- [ ] **Passo 5:** commit `feat(projects): central e lista do projeto`.

---

### Tarefa 8: Kanban do projeto e kanban geral

**Arquivos:**
- Criar: `components/tasks/Kanban.tsx`, `KanbanColumn.tsx`, `KanbanCard.tsx`, `app/(app)/kanban/page.tsx`
- Teste: `tests/e2e/kanban.spec.ts`

**Interfaces:**
- Consome: `updateTask`, `reorderTasks`, `useProjectBundle` e `listProjects`.
- Produz: `<Kanban tasks filter={{stageId?, projectId?}} />`, reutilizado na central e na página geral.

- [ ] **Passo 1:** escrever o e2e `arrastar card de A fazer para Feito marca done e atualiza progresso`, e um filtro por etapa no kanban do projeto e por projeto no geral.
- [ ] **Passo 2:** rodar. Esperado: FAIL.
- [ ] **Passo 3:** implementar. O kanban geral mostra só tarefas de projetos `active`. O card mostra título, peso, etiquetas e o selo "aguardando".
- [ ] **Passo 4:** rodar. Esperado: PASS.
- [ ] **Passo 5:** commit `feat(kanban): kanban do projeto e geral`.

---

### Tarefa 9: Detalhe da tarefa (descrição, anexos, etiquetas)

**Arquivos:**
- Criar: `components/tasks/TaskDetailSheet.tsx`, `DescriptionEditor.tsx`, `TagPicker.tsx`, `Attachments.tsx`, `lib/data/tags.ts`, `lib/data/attachments.ts`
- Teste: `tests/integration/attachments.test.ts`, `tests/e2e/task-detail.spec.ts`

**Interfaces:**
- Produz:
  - `uploadAttachment(sb, taskId, file: File): Promise<AttachmentRow>`, que lança `Error('Arquivo maior que 10 MB')` acima de `10 * 1024 * 1024` bytes;
  - `addLinkAttachment(sb, taskId, {name, url})`;
  - `getAttachmentUrl(sb, row): Promise<string>` (URL assinada, válida por 60 s);
  - `listTags`, `upsertTag`, `setTaskTags(sb, taskId, tagIds)`.

Campos do painel: título, peso, status, data, "aguardando alguém", recorrência (diária / dias da semana / X vezes por semana), descrição em TipTap (salva `description_json` e `description_text`), etiquetas com cor, anexos (upload, link e abrir).

- [ ] **Passo 1:** escrever os testes:
  - `upload de 11 MB é rejeitado antes de enviar`;
  - `upload de 1 KB grava em attachments/<user_id>/… e a URL assinada responde 200`;
  - e2e `editar descrição e etiqueta persiste após recarregar`.
- [ ] **Passo 2:** rodar. Esperado: FAIL.
- [ ] **Passo 3:** implementar.
- [ ] **Passo 4:** rodar. Esperado: PASS.
- [ ] **Passo 5:** commit `feat(tasks): detalhe com descrição, anexos e etiquetas`.

---

### Tarefa 10: Caixa de entrada, captura rápida e PWA

**Arquivos:**
- Criar: `lib/data/inbox.ts`, `components/inbox/QuickCapture.tsx`, `app/capturar/page.tsx`, `app/(app)/caixa/page.tsx`, `app/manifest.ts`, `public/sw.js`, `public/icons/*`
- Modificar: `README.md` (seção "Atalho de teclado no Windows")
- Teste: `tests/unit/capture.test.ts`, `tests/e2e/capture.spec.ts`

**Interfaces:**
- Produz:
  - `normalizeCapture(text: string): string | null` (aplica trim e devolve `null` se vazio);
  - `createInboxItem(sb, text, source: 'text'|'audio'|'whatsapp' = 'text'): Promise<InboxRow>`;
  - `listInbox(sb, status: 'new')`, `discardInboxItem`, `markProcessed(sb, id, result: {type:'task'|'project'; id})`;
  - `<QuickCapture onSaved? mode='inline'|'window' />`. No modo `window`, ele chama `window.close()` depois de salvar.

Comportamento:
- `Enter` salva.
- `Ctrl+Enter` salva e vai para `/caixa?processar=<id>`.
- Se o salvamento falhar, o texto fica no campo e em `localStorage['captura-rascunho']`, e a tela mostra "Não consegui salvar, tente de novo".
- O manifesto declara `display: 'standalone'`, `lang: 'pt-BR'` e `shortcuts: [{name:'Capturar', url:'/capturar'}]`.
- O README explica como dar uma tecla de atalho ao ícone do app instalado no Windows (Propriedades → Tecla de atalho, ex.: `Ctrl+Alt+Espaço`) e como apontar esse atalho para `/capturar`.

- [ ] **Passo 1:** escrever os testes:
  - `normalizeCapture('   ') === null`;
  - `normalizeCapture('  ideia \n') === 'ideia'`;
  - e2e `Enter salva e item aparece na caixa`;
  - e2e `com a rede bloqueada (page.route abort), o texto permanece no campo e no rascunho`.
- [ ] **Passo 2:** rodar. Esperado: FAIL.
- [ ] **Passo 3:** implementar.
- [ ] **Passo 4:** rodar. Esperado: PASS.
- [ ] **Passo 5:** commit `feat(inbox): caixa de entrada, captura e PWA`.

---

### Tarefa 11: Camada de IA e rota `classify`

**Arquivos:**
- Criar: `lib/ai/schemas.ts`, `lib/ai/provider.ts`, `lib/ai/guard.ts`, `lib/ai/prompts/system.ts`, `lib/ai/prompts/classify.ts`, `app/api/ai/classify/route.ts`, `tests/fixtures/ai/*.json`
- Teste: `tests/unit/ai/schemas.test.ts`, `tests/unit/ai/provider.test.ts`, `tests/integration/ai-classify.test.ts`

**Interfaces:**
- Produz:
  - `classifySchema` (zod): `{kind:'task'|'project'; title:string; weight:1|2|3; projectId?:string; categoryId?:string; questions:{id:string; text:string; options:string[]}[]}`;
  - `breakdownSchema`: `{name; categoryId?; deadline?: 'YYYY-MM-DD'; stages: {name; estWeeks:number; tasks:{title; weight:1|2|3}[] (mín. 1)}[] (mín. 1)}`;
  - `taskListSchema`: `{tasks:{title; weight}[]}`;
  - `resumeNoteSchema`: `{text:string}`;
  - os tipos inferidos `ClassifyResult`, `BreakdownResult`, `TaskListResult` e `ResumeNoteResult`;
  - `generateStructured<T>(args: {route: AiRoute; schema: ZodType<T>; system: string; prompt: string}): Promise<{data:T; provider:'google'|'groq'|'mock'; model:string; usage:{input:number; output:number}}>`, com `AiRoute = 'classify'|'breakdown'|'regenerate'|'split-task'|'stage-tasks'|'resume-note'`;
  - `class AiUnavailableError extends Error` (os dois provedores falharam ou atingiram o limite);
  - `assertProjectAiAllowed(sb, projectId): Promise<void>`, que lança 403 se `ai_disabled`;
  - `recordSuggestion(sb, {kind, provider, model, input, output, usage, projectId?, inboxItemId?}): Promise<string>`.

Comportamento de `generateStructured`:
1. Tenta o Google (`GEMINI_MODEL`). Se a resposta não passar no esquema, tenta mais uma vez no mesmo provedor.
2. Em 429, 5xx ou timeout, cai para o Groq (`GROQ_MODEL`).
3. Se os dois falharem, lança `AiUnavailableError`.
4. Com `AI_MOCK=1`, lê `tests/fixtures/ai/<route>.json`.

A rota `classify` faz `requireUser`, valida o corpo `{inboxItemId}`, monta o prompt com o texto, os projetos ativos (sem `ai_disabled`) e as categorias, e corta `questions` em 3. Ela devolve `{suggestionId, result}` e, com `AiUnavailableError`, responde **503** com `{error:'A IA gratuita atingiu o limite agora. O item continua na caixa de entrada.'}`.

- [ ] **Passo 1:** escrever os testes:
  - o `breakdownSchema` rejeita etapa sem tarefas e peso 4;
  - o provider, com Google mockado devolvendo um JSON inválido e depois um válido, devolve o válido com `provider:'google'`;
  - com Google 429 e Groq ok, devolve `provider:'groq'`;
  - com os dois 429, lança `AiUnavailableError`;
  - a rota, com uma fixture de 5 perguntas, devolve 3;
  - com `AiUnavailableError`, a rota responde 503 e o item continua com `status = 'new'`;
  - a rota sem sessão responde 401.
- [ ] **Passo 2:** rodar. Esperado: FAIL.
- [ ] **Passo 3:** implementar. O system prompt é em pt-BR e explica pesos, "tarefa simples × projeto complexo" e "perguntas só quando mudam a quebra".
- [ ] **Passo 4:** rodar. Esperado: PASS.
- [ ] **Passo 5:** commit `feat(ai): provedores gratuitos com reserva e rota classify`.

---

### Tarefa 12: Quebra do projeto, aprendizado e tela de revisão

**Arquivos:**
- Criar: `lib/ai/context.ts`, `lib/ai/edits.ts`, `lib/ai/prompts/breakdown.ts`, `app/api/ai/breakdown/route.ts`, `components/ai/ProcessInboxItem.tsx`, `components/ai/QuestionChips.tsx`, `components/ai/BreakdownReview.tsx`
- Teste: `tests/unit/ai/edits.test.ts`, `tests/integration/ai-context.test.ts`, `tests/e2e/breakdown.spec.ts`

**Interfaces:**
- Consome: `generateStructured`, `recordSuggestion`, `createProjectFromStructure`, `createTask`, `markProcessed` e `similar_projects`.
- Produz:
  - `type EditSummary = {removed:string[]; added:string[]; renamed:{from:string; to:string}[]}`
  - `diffStructures(output: BreakdownResult, final: StructureInput): EditSummary` (compara títulos de tarefas, sem diferenciar maiúsculas e acentos)
  - `buildLearningContext(sb, {categoryId?: string; ideaText: string; templateId?: string}): Promise<{references: {name:string; stages:{name:string; tasks:{title:string; weight:number}[]}[]}[]; habits: string[]; template?: StructureInput}>`. Usa no máximo 3 referências, primeiro da mesma categoria e depois `similar_projects`. Os `habits` saem de `EditSummary` e `task_events` em frases como "costuma remover 'X'" quando o padrão aparece em 2 ou mais projetos.
  - `finalizeSuggestion(sb, suggestionId, final: StructureInput): Promise<void>` grava `final_json`.
  - A rota `POST /api/ai/breakdown` recebe `{inboxItemId, answers: Record<string,string>, categoryId?, templateId?}` e devolve `{suggestionId, result: BreakdownResult}`.

Fluxo da tela (mockup `docs/mockups/03-captura-e-quebra-pela-ia.html`):
1. **Processar** chama `classify`.
2. Se for `task`, a tela mostra o título, o peso e o projeto sugerido, editáveis, com os botões "Criar tarefa" e "Na verdade é um projeto".
3. Se for `project`, a tela mostra as perguntas em chips (ou "Pular"), depois chama `breakdown` e abre a `BreakdownReview`.
4. A `BreakdownReview` permite desmarcar, editar texto e peso, adicionar, remover e reordenar etapas e tarefas, mover tarefas entre etapas, "Pedir outra versão" (Tarefa 15), "Na verdade é só uma tarefa" e **Criar projeto**.
5. **Criar projeto** chama `createProjectFromStructure(…, 'ai', suggestionId)`, depois `finalizeSuggestion` e `markProcessed`.

- [ ] **Passo 1:** escrever os testes:
  - `diffStructures` detecta 1 removida, 1 adicionada e 1 renomeada (mesma posição, título diferente);
  - `buildLearningContext` devolve no máximo 3 referências, prioriza a mesma categoria e nunca inclui projeto `ai_disabled`;
  - e2e com `AI_MOCK=1`: capturar "criar um novo site para a Alfamarine", processar, responder chips, desmarcar 1 tarefa, criar e ver o projeto com as etapas da fixture menos a tarefa desmarcada, e o item sumindo da caixa.
- [ ] **Passo 2:** rodar. Esperado: FAIL.
- [ ] **Passo 3:** implementar.
- [ ] **Passo 4:** rodar. Esperado: PASS.
- [ ] **Passo 5:** commit `feat(ai): quebra de projetos com aprendizado e revisão`.

---

### Tarefa 13: Sessões de trabalho e ponto de retomada

**Arquivos:**
- Criar: `lib/data/sessions.ts`, `lib/ai/prompts/resume-note.ts`, `app/api/ai/resume-note/route.ts`, `components/session/EndSessionDialog.tsx`, `components/session/MissingNoteBanner.tsx`
- Modificar:
  - `components/projects/ResumeCard.tsx`, para incluir o diário de notas (P7) colapsável abaixo do card;
  - `app/(app)/layout.tsx`, para verificar a expiração quando o app ganha foco;
  - `lib/data/tasks.ts`, para que as mutações de tarefa de projeto chamem `touchSession`.
- Teste: `tests/integration/sessions.test.ts`, `tests/e2e/resume.spec.ts`

**Interfaces:**
- Consome: `sessionState` e `SESSION_IDLE_MS`.
- Produz:
  - `startSession(sb, projectId): Promise<{session: SessionRow; closedPrevious: SessionRow | null}>`. Encerra a sessão aberta anterior (de qualquer projeto) antes de inserir a nova.
  - `touchSession(sb, projectId): Promise<void>`. Atualiza `last_activity_at` se houver sessão aberta no projeto. É chamada por toda mutação de tarefa do projeto.
  - `endSession(sb, sessionId, note?: string): Promise<void>`. Cria uma `resume_notes` com `next_task_id` calculado se a nota não estiver vazia.
  - `expireStaleSessions(sb, now: Date): Promise<SessionRow[]>`. Fecha as sessões com `ended_at = last_activity_at` quando `sessionState(...).expired`.
  - `projectNeedsNote(sb, projectId): Promise<boolean>`. É `true` se a última sessão encerrada for posterior à última nota.
  - A rota `POST /api/ai/resume-note` recebe `{projectId}` e devolve `{text}`. Usa os `task_events` desde a última nota, a próxima tarefa e a nota anterior, e respeita `assertProjectAiAllowed`.

- [ ] **Passo 1:** escrever os testes:
  - `startSession no projeto B fecha a sessão aberta do projeto A e devolve closedPrevious`;
  - `expireStaleSessions fecha sessão com última atividade há 2h01 usando ended_at = last_activity_at`;
  - `projectNeedsNote fica true após expiração sem nota`;
  - e2e: Continuar → concluir tarefa → Encerrar sessão → a nota sugerida (mock) aparece preenchida → salvar → o card "Onde você parou" mostra a nova nota e a próxima tarefa.
- [ ] **Passo 2:** rodar. Esperado: FAIL.
- [ ] **Passo 3:** implementar. Ao trocar de projeto com sessão aberta, `EndSessionDialog` abre para o projeto anterior, com "Pular". O `MissingNoteBanner` aparece na central quando `projectNeedsNote`.
- [ ] **Passo 4:** rodar. Esperado: PASS.
- [ ] **Passo 5:** commit `feat(session): sessões de trabalho e ponto de retomada`.

---

### Tarefa 14: Hoje, Todas as tarefas e recorrência

**Arquivos:**
- Criar: `lib/data/today.ts`, `app/(app)/hoje/page.tsx`, `app/(app)/todas/page.tsx`, `components/tasks/TodayList.tsx`, `components/tasks/AllTasksList.tsx`
- Teste: `tests/integration/today.test.ts`, `tests/e2e/today.spec.ts`

**Interfaces:**
- Consome: `buildToday`, `isDueOn` e `todayInSaoPaulo`.
- Produz:
  - `fetchTodayInput(sb, today: string): Promise<Parameters<typeof buildToday>[0]>`
  - `completeTask(sb, task: DomainTask, today: string): Promise<void>`. Se a tarefa for recorrente, insere `task_completions {task_id, date: today}`. Senão, marca `status='done'` e `completed_at`.
  - `hideProjectToday(sb, projectId, today)`

Telas:
- **Hoje:** as linhas "Avançar em X" abrem `/projetos/[id]` e têm o menu "Hoje não".
- **Todas as tarefas:** abas "Sem data" e "Próximas", com filtro por projeto, categoria e etiqueta.

- [ ] **Passo 1:** escrever os testes:
  - `completeTask em recorrente timesPerWeek 3 cria task_completion e não muda status`;
  - e2e: tarefa recorrente "Ver videoaula DS Itaú" (3x/semana) aparece no Hoje, ao concluir some até amanhã, e "Avançar em App" com "Hoje não" some só hoje.
- [ ] **Passo 2:** rodar. Esperado: FAIL.
- [ ] **Passo 3:** implementar. O "hoje" do cliente vem de `todayInSaoPaulo(new Date())`.
- [ ] **Passo 4:** rodar. Esperado: PASS.
- [ ] **Passo 5:** commit `feat(today): Hoje, Todas as tarefas e recorrência`.

---

### Tarefa 15: Modelos, outra versão e IA no meio do projeto

**Arquivos:**
- Criar: `lib/data/templates.ts`, `app/api/ai/split-task/route.ts`, `app/api/ai/stage-tasks/route.ts`, `lib/ai/prompts/{regenerate,split-task,stage-tasks}.ts`, `components/ai/SplitTaskDialog.tsx`, `components/ai/StageTasksDialog.tsx`
- Modificar: `app/api/ai/breakdown/route.ts` (aceitar `previous` para `regenerate`), `BreakdownReview.tsx` e `NewProjectDialog.tsx` ("Usar modelo")
- Teste: `tests/integration/templates.test.ts`, `tests/integration/ai-midproject.test.ts`

**Interfaces:**
- Produz:
  - `saveAsTemplate(sb, projectId, name): Promise<string>`. Copia etapas e tarefas finitas abertas e concluídas, sem datas nem status.
  - `listTemplates(sb)`, `applyTemplate(sb, templateId, overrides:{name; categoryId?}): Promise<string>`
  - `POST /api/ai/split-task {taskId}` → `{suggestionId, result: TaskListResult}`. Ao confirmar, apaga a tarefa original e cria as novas na mesma etapa e posição, com `origin='ai'`.
  - `POST /api/ai/stage-tasks {projectId, stageId}` → `{suggestionId, result: TaskListResult}`
  - `POST /api/ai/breakdown` com `previous: BreakdownResult` usa `route:'regenerate'`.

- [ ] **Passo 1:** escrever os testes:
  - `saveAsTemplate + applyTemplate recria as mesmas etapas e tarefas em ordem, com status todo`;
  - `split-task em projeto ai_disabled responde 403`;
  - `confirmar split substitui a tarefa e grava evento deleted + created`.
- [ ] **Passo 2:** rodar. Esperado: FAIL.
- [ ] **Passo 3:** implementar.
- [ ] **Passo 4:** rodar. Esperado: PASS.
- [ ] **Passo 5:** commit `feat(ai): modelos, nova versão e sugestões no meio do projeto`.

---

### Tarefa 16: Configurações, categorias, busca e uso

**Arquivos:**
- Criar: `app/(app)/configuracoes/page.tsx`, `components/settings/{Categories,AiUsage,StorageUsage}.tsx`, `components/search/SearchCommand.tsx`, `lib/data/usage.ts`
- Teste: `tests/integration/usage.test.ts`, `tests/e2e/search.spec.ts`

**Interfaces:**
- Produz:
  - `aiUsageThisMonth(sb): Promise<{calls:number; byProvider: Record<string,number>}>` (lê `ai_suggestions`)
  - `storageUsedBytes(sb): Promise<number>` (soma `attachments.size`)
  - `<SearchCommand />`, que abre com `Ctrl+K` e chama `search_all`

Tela de configurações:
- CRUD de categorias (nome e cor).
- Chamadas de IA no mês por provedor.
- Armazenamento usado de 1 GB.
- Link "Exportar tudo" (Tarefa 17).
- Texto explicando a privacidade do nível gratuito (TRD 5.4).

- [ ] **Passo 1:** escrever os testes:
  - `storageUsedBytes soma os anexos do usuário`;
  - e2e: `Ctrl+K "referencia" encontra a tarefa "Buscar referências"`.
- [ ] **Passo 2:** rodar. Esperado: FAIL.
- [ ] **Passo 3:** implementar.
- [ ] **Passo 4:** rodar. Esperado: PASS.
- [ ] **Passo 5:** commit `feat(settings): categorias, busca e uso dos limites`.

---

### Tarefa 17: Backup diário e exportação

**Arquivos:**
- Criar: `.github/workflows/backup.yml`, `app/api/export/route.ts`, `lib/data/export.ts`
- Teste: `tests/integration/export.test.ts`

**Interfaces:**
- Produz:
  - `buildExport(sb): Promise<{json: ExportJson; files: {path:string; blob:Blob}[]}>`, onde `ExportJson` tem uma chave por tabela do TRD §3 (só as linhas do usuário);
  - `GET /api/export` → `application/zip` com `dados.json` + `anexos/…`.

Workflow `backup.yml`:
- `cron: '0 6 * * *'` (03h em Brasília) + `workflow_dispatch`.
- Instala o cliente Postgres e roda `pg_dump --no-owner --format=custom "$SUPABASE_DB_URL"` (pelo *session pooler*).
- Faz commit do arquivo `backups/AAAA-MM-DD.dump` no repositório privado `gestao-app-backups`, usando um token com escopo só nele, e apaga os dumps com mais de 30 dias.
- Secrets: `SUPABASE_DB_URL` e `BACKUP_REPO_TOKEN`.

- [ ] **Passo 1:** escrever o teste `buildExport inclui projetos, tarefas e task_events do usuário e nenhuma linha de outro usuário`.
- [ ] **Passo 2:** rodar. Esperado: FAIL.
- [ ] **Passo 3:** implementar a exportação e o workflow.
- [ ] **Passo 4:** rodar. Esperado: PASS.
- [ ] **Passo 5 (ação do Matheus):** criar o repositório privado `gestao-app-backups` e os dois secrets. Disparar o workflow manualmente. Esperado: um arquivo `.dump` de hoje no repositório.
- [ ] **Passo 6:** commit `feat(backup): backup diário no GitHub e exportação`.

---

### Tarefa 18: Deploy, avaliação da IA e checagem final

**Arquivos:**
- Criar: `tests/eval/ideas.json` (10 ideias), `scripts/eval-breakdown.ts`, `docs/eval/2026-xx-xx.md` (resultado)
- Modificar: `README.md` (deploy, variáveis e atalho no Windows)

**Interfaces:**
- Consome: `generateStructured` e `breakdownSchema`.

- [ ] **Passo 1 (ação do Matheus):** importar o repositório na Vercel (Hobby) e cadastrar as variáveis de ambiente de produção. Aplicar as migrações no projeto `gestao-app` (`supabase db push`).
- [ ] **Passo 2:** escrever `tests/eval/ideas.json` com 10 ideias: site, estudo, evento, transição de carreira, TCC, mudança de casa, curso online, relatório semanal (tarefa simples), ata de reunião (tarefa simples) e uma ideia ambígua.
- [ ] **Passo 3:** rodar `pnpm tsx scripts/eval-breakdown.ts` com o Gemini real. Ele grava em `docs/eval/` uma tabela com: tipo esperado × obtido, número de etapas e tarefas, tarefas grandes demais (julgadas à mão) e o provedor usado.
- [ ] **Passo 4:** ajustar os prompts se 2 ou mais ideias simples virarem projeto, ou se aparecerem tarefas vagas ("trabalhar no projeto"). Rodar de novo.
- [ ] **Passo 5:** rodar `pnpm lint && pnpm typecheck && pnpm test && pnpm test:e2e && pnpm build`. Esperado: tudo verde.
- [ ] **Passo 6 (com o Matheus):** checagem no ar:
  - instalar o PWA no Edge do notebook e no celular;
  - configurar a tecla de atalho;
  - capturar uma ideia real e quebrá-la;
  - abrir o mesmo projeto no celular e ver os dados iguais.
- [ ] **Passo 7:** commit `chore: avaliação da IA e documentação de deploy`.

---

## Cobertura da spec (conferência)

| Requisito | Tarefa |
|---|---|
| C1, C2, C3 | 10, 12 |
| IA1–IA6, IA10 | 11, 12 |
| IA7 | 2 (task_events), 12 |
| IA8, IA9, regenerate | 15 |
| P1, P2, P3, P4, P5 | 6, 7, 4 |
| P6, P7 | 13 |
| P8, P10 | 9 |
| P9 (recorrência) | 5, 14 |
| V1, V1b | 5, 14 |
| V2, V3 | 7, 8 |
| G1, G2, G3, G4 | 16, 2, 6, global |
| TRD 5.4 (ai_disabled) | 2, 7, 11 |
| TRD 7 (backup, exportação) | 17 |
| TRD 6 (PWA, atalho, celular) | 10, 18 |
| TRD 2.3 (Design System M3, tema claro/escuro, ícones) | 1B, 6 |
| Fora da v1: roadmap, habit tracker, foco da semana, áudio, WhatsApp, avisos | — |
