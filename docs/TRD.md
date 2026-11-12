# TRD: Gestão App (nome provisório)

| | |
|---|---|
| **Base** | [PRD.md](PRD.md), aprovado em 06/11/2026 (com os ajustes da seção 11 do PRD) |
| **Autor** | Claude, com as decisões técnicas delegadas pelo Matheus |
| **Status** | Rascunho para aprovação, versão 2 (troca de app de desktop local para web na nuvem) |
| **Escopo detalhado** | v1. A v2 e a v3 aparecem só como direção, para a v1 não fechar portas |

> **Decisões que vieram do Matheus:**
> - banco de dados **na nuvem, com Supabase**, e nada guardado só no computador;
> - **custo zero**: nenhum serviço pago, e nada cobrado na conta dele;
> - IA **gratuita**;
> - uso em **mais de um computador**, inclusive no notebook corporativo da Ímpar;
> - acesso **pelo navegador, também no celular**;
> - **backup fora do OneDrive corporativo**;
> - **sem avisos de prazo**.
>
> Todas as outras escolhas técnicas são minhas e podem ser revistas antes da construção.

---

## 0. Resumo em palavras simples

- **O que é:** um **site privado** (aplicação web) que abre no navegador de qualquer computador e no celular. Também dá para "instalar" pelo navegador (PWA): ele vira um ícone no menu Iniciar ou na tela do celular e abre numa janela própria, como um aplicativo. Não precisa de instalador, então funciona no notebook da Ímpar sem pedir nada à TI.
- **Onde ficam os dados:** no **Supabase**, no plano gratuito. É um banco de dados na nuvem, com login e armazenamento de arquivos. Os mesmos dados aparecem em todos os dispositivos.
- **Onde o site fica hospedado:** na **Vercel**, no plano gratuito para uso pessoal.
- **A IA:** o **Gemini**, do Google, pela API gratuita. Ele quebra os projetos sem custo. O código deixa trocar de provedor por configuração (ex.: Groq, também gratuito) se o Google mudar as regras.
- **Backup:** uma rotina gratuita no **GitHub** salva uma cópia do banco todo dia, num repositório privado na sua conta pessoal. Nada vai para o OneDrive da empresa.
- **Atalho de captura:** no Windows, o ícone do app instalado ganha uma tecla de atalho (ex.: `Ctrl+Alt+Espaço`) que abre direto a tela de captura. O recurso é nativo do Windows e não instala nada.
- **Custo total:** **R$ 0**. Você só precisa criar 4 contas pessoais gratuitas: Supabase, Vercel, GitHub e Google AI Studio. Os limites dos planos grátis estão na seção 9.

---

## 1. Decisões principais

| Tema | Decisão | Por quê | Alternativa descartada |
|---|---|---|---|
| Plataforma | **Aplicação web responsiva + PWA** (instalável pelo navegador) | Abre em qualquer computador e no celular. Não precisa de instalador, o que evita bloqueio da TI no notebook gerenciado. Um código só para todos os dispositivos. | **App de desktop (Electron):** não abre no celular nem em navegador, e o instalador sem assinatura pode ser barrado no notebook corporativo. |
| Framework | **Next.js (App Router) + React + TypeScript** | Interface e servidor no mesmo projeto. As chamadas de IA rodam no servidor, onde a chave fica escondida. Hospedagem gratuita na Vercel. | Vite + Supabase Edge Functions (duas peças para manter em vez de uma). |
| Design System | **Material Design 3** (m3.material.io), aplicado como tokens e especificação de componentes. Detalhes na seção 2.3 | Escolha do Matheus. | — |
| Interface | **Tailwind CSS + componentes acessíveis (Radix / shadcn/ui)**, reestilizados com os tokens do M3 | O shadcn copia o código dos componentes para o projeto, então dá para vestir tudo com o M3. O Radix garante teclado, foco e leitor de tela. | **MUI:** o pacote principal ainda segue o Material 2 e conflita com o Tailwind. **Material Web (`@material/web`):** relatado como em modo de manutenção, com componentes faltando e encaixe ruim com React. |
| Ícones | **Material Symbols**, estilo Outlined, peso 400 | Os ícones nativos do M3. É uma **exceção, pedida pelo Matheus, à regra global** de usar RuneIcons. | RuneIcons (preferência global, trocada só neste projeto). |
| Banco de dados | **Supabase (Postgres)**, plano Free | Pedido do Matheus. Postgres completo com busca textual em português e com permissões por usuário (RLS). | — |
| Login | **Supabase Auth**, com login Google (conta pessoal) ou link mágico por e-mail. **Cadastro de novos usuários desativado** depois de criar a conta do Matheus | Só ele entra, e a sessão fica salva em cada dispositivo. | — |
| Arquivos (anexos) | **Supabase Storage**, num bucket privado, aberto por links temporários assinados | Os anexos ficam disponíveis em todos os dispositivos. | — |
| Hospedagem | **Vercel**, plano Hobby (gratuito, uso pessoal e não comercial) | Deploy automático a cada alteração no GitHub, com HTTPS e domínio `*.vercel.app` grátis. | Netlify ou Cloudflare Pages (equivalentes, também gratuitos). |
| IA | **Google Gemini API, nível gratuito** (modelos Flash), chamada pelo **AI SDK** (`ai` + `@ai-sdk/google`) com saída estruturada validada por esquema `zod` | É a opção gratuita de melhor qualidade, com suporte a JSON estruturado e a áudio, o que já serve para a v3. O AI SDK deixa trocar de provedor mudando uma configuração. | **ChatGPT, Gemini ou Claude "grátis" pelo site:** são produtos de chat e não podem ser usados por um app. **APIs da OpenAI e da Anthropic:** pagas, sem nível gratuito. |
| IA reserva | **Groq**, nível gratuito (modelos abertos, como o Llama), configurável | Plano B se o Gemini atingir o limite ou mudar as regras. | OpenRouter (só 50 pedidos por dia no grátis). |
| Backup | **GitHub Actions**: uma rotina diária exporta o banco (`pg_dump`) para um **repositório privado** da conta pessoal do GitHub, mantendo 30 cópias. Também há um botão **"Exportar tudo"** (JSON + anexos em .zip) | O Supabase Free não faz backups. A rotina é gratuita, fica fora do OneDrive corporativo e ainda **mantém o projeto ativo**, porque o Supabase Free pausa depois de 7 dias sem uso. | OneDrive corporativo, por pedido do Matheus. |
| Código | Repositório git **privado no GitHub pessoal**. A cópia local fica **fora do OneDrive** (ex.: `C:\dev\gestao-app`) | O `node_modules` tem dezenas de milhares de arquivos e travaria a sincronização. Também evita guardar código pessoal na nuvem da empresa. | Código dentro da pasta do OneDrive. |

---

## 2. Arquitetura

```
 Navegador / PWA (computador, notebook Ímpar, celular)
 ┌──────────────────────────────────────────────┐
 │ Next.js (React) · telas: Hoje · Todas ·      │
 │ Caixa · Projetos · Kanban · Central · Captura│
 └───────┬───────────────────────────┬──────────┘
         │ leitura/escrita direta    │ ações de IA
         │ (supabase-js + RLS)       ▼
         │                ┌──────────────────────┐        ┌──────────────┐
         │                │ Servidor Next.js     │ ─────► │ Gemini API   │
         │                │ (Vercel, rotas /api) │        │ (grátis)     │
         │                │ chave da IA escondida│ ─ ─ ─► │ Groq (reserva)│
         │                └──────────┬───────────┘        └──────────────┘
         ▼                           ▼
 ┌──────────────────────────────────────────────┐
 │ Supabase: Postgres + Auth + Storage (Free)   │
 └──────────────────────┬───────────────────────┘
                        │ pg_dump diário
                        ▼
          GitHub Actions → repositório privado (backup)
```

- **Leitura e escrita de dados:** o navegador fala direto com o Supabase, usando a sessão do usuário. Toda tabela tem **RLS** (`user_id = auth.uid()`), então mesmo a chave pública não dá acesso a dados de outra pessoa.
- **Chamadas de IA:** sempre passam pelo **servidor Next.js** (route handlers / server actions). A chave do Gemini nunca chega ao navegador. O servidor confere a sessão do Supabase antes de chamar a IA.
- **Regras de domínio** (progresso, próxima tarefa, Hoje, recorrência e sessões): ficam como **funções puras em TypeScript** num módulo `lib/domain`. Elas são usadas pela interface e testadas isoladamente.
- **Atualização entre dispositivos:** o TanStack Query recarrega os dados quando a aba ganha foco. Supabase Realtime fica como melhoria opcional.

### 2.1 Estrutura do repositório

```
gestao-app/
├─ docs/                    PRD, TRD, planos
├─ app/                     rotas Next.js
│  ├─ (app)/hoje, todas, caixa, projetos/[id], kanban, configuracoes
│  ├─ capturar/             tela de captura mínima (abre pelo atalho)
│  └─ api/ai/…              rotas de IA (classify, breakdown, …)
├─ components/              UI: ui/ (shadcn reestilizado), m3/ (componentes M3 próprios)
├─ styles/m3-tokens.css     tokens do Material 3 (gerados + escalas fixas)
├─ scripts/generate-theme.ts gera as cores do M3 a partir da cor semente
├─ lib/
│  ├─ domain/               regras puras e testadas
│  ├─ ai/                   provedores, prompts, esquemas zod, contexto de aprendizado
│  └─ supabase/             clientes (navegador e servidor) e tipos gerados
├─ supabase/
│  ├─ migrations/           SQL versionado (tabelas, RLS, índices, busca)
│  └─ seed.sql
├─ .github/workflows/backup.yml
└─ tests/                   Vitest (domínio, IA com fixtures) e Playwright (fumaça)
```

### 2.2 Bibliotecas

| Necessidade | Biblioteca |
|---|---|
| Base | Next.js, React, TypeScript (estrito), `pnpm` |
| Dados no cliente | `@supabase/supabase-js` + `@supabase/ssr`, TanStack Query |
| Estado local de interface | Zustand |
| Arrastar e soltar (kanban e reordenação) | `@dnd-kit` |
| Editor de descrição | TipTap, salvando JSON e texto puro (o texto puro alimenta a busca) |
| Datas | `date-fns` com locale `pt-BR` e fuso `America/Sao_Paulo` |
| Validação | `zod`, compartilhado entre IA e formulários |
| IA | AI SDK (`ai`, `@ai-sdk/google`, `@ai-sdk/groq`) |
| PWA | manifesto web + service worker simples (instalação e ícone) |
| Testes | Vitest e Playwright (`@axe-core/playwright` para acessibilidade) |
| Design System | `@material/material-color-utilities` (oficial do Google, gera as cores do M3), fonte Roboto via `next/font`, Material Symbols |

### 2.3 Design System: Material Design 3

O M3 é uma **especificação**: ele define cores, tipografia, formas, elevação, estados, movimento e o comportamento de cada componente. Por isso ele entra no app como **tokens e regras**, aplicados sobre o Tailwind e o shadcn/ui. Nenhuma biblioteca M3 pronta é usada.

| Parte | Decisão |
|---|---|
| **Tokens** | Variáveis CSS com os nomes oficiais do M3 (`--md-sys-color-*`, `--md-sys-typescale-*`, `--md-sys-shape-corner-*`, `--md-sys-state-*`, `--md-sys-motion-*`) em `styles/m3-tokens.css`. O Tailwind e as variáveis do shadcn (`--primary`, `--background`…) apontam para elas. **Nenhuma cor, raio ou tamanho de fonte solto nos componentes.** |
| **Cores** | Esquema **Tonal Spot** gerado a partir de uma **cor semente**, com claro e escuro. A semente inicial é o roxo dos mockups, `#7c3aed`, e dá para trocar rodando `pnpm theme --seed <cor>`. Os pesos usam cores customizadas **harmonizadas** com a semente: leve verde `#16a34a`, média âmbar `#d97706` e pesada vermelho `#dc2626`, cada uma com os papéis `color`, `on-color`, `color-container` e `on-color-container`. |
| **Tipografia** | A escala do M3 (display, headline, title, body e label, cada um em L, M e S) com **Roboto**, a fonte base do M3. |
| **Formas** | A escala de cantos do M3: 0, 4, 8, 12, 16, 28 e totalmente arredondado. |
| **Elevação** | Superfícies em camadas de tom (`surface-container-lowest` … `highest`). A sombra só aparece em FAB, menus e diálogos. |
| **Estados** | Camadas de estado do M3: hover 8%, foco 10%, pressionado 10% e arrastando 16%, aplicadas por um utilitário `state-layer`. |
| **Movimento** | As curvas e durações do M3 (`emphasized`, `standard`), respeitando `prefers-reduced-motion`. |
| **Ícones** | Material Symbols **Outlined**, peso 400, grade 0, tamanho óptico 24. O preenchimento (`FILL 1`) só aparece no item ativo da navegação, como manda o M3. Tudo passa por um componente `<Icon>`, e a fonte carrega só os ícones usados no app. |

**Componentes M3 por tela:**

| Componente M3 | Onde |
|---|---|
| Navigation rail (computador) e navigation bar (celular) | Navegação principal |
| FAB | "Capturar", sempre visível |
| Segmented button | Trocar entre lista, kanban e roadmap |
| Filter chips | Perguntas da IA e filtros |
| Assist / input chips | Etiquetas e links de apoio |
| Indicadores de progresso (linear e circular) | Porcentagens de projeto e etapa |
| Cards (elevated, filled, outlined) | Card de tarefa, projetos, ponto de retomada |
| Buttons (filled, tonal, outlined, text) | Ações em geral |
| Dialog e bottom sheet | Detalhe da tarefa (bottom sheet no celular) |
| Snackbar | Confirmações com "desfazer" |
| Text field outlined, menus, date picker | Formulários e datas |

**Referência visual:** a página `/design` do app mostra os tokens e todos os componentes em claro e escuro. É ali que o Matheus revisa e ajusta o visual. Se ele preferir desenhar o tema no Figma (Material 3 Design Kit + plugin Material Theme Builder), as Variables exportadas substituem as cores geradas, mantendo os mesmos nomes de token.

---

## 3. Modelo de dados (v1, Postgres no Supabase)

- **Chaves e datas:** IDs são `uuid`. Datas sem hora são `date`; data e hora são `timestamptz`.
- **Dono de cada linha:** toda tabela tem `user_id uuid` com RLS `user_id = auth.uid()` para ler e escrever. Essas colunas estão omitidas abaixo.
- **Migrações:** são versionadas em `supabase/migrations/` e aplicadas com a Supabase CLI.

| Tabela | Campos principais | Observações |
|---|---|---|
| `categories` | id, name, color | Mantidas pelo usuário (G1) |
| `projects` | id, name, description, category_id, color, status (`active`/`paused`/`done`/`archived`), deadline, icon?, created_at, updated_at, completed_at | `icon` = nome de ícone do app (0011) |
| `project_links` | id, project_id, label, url, position | Links de apoio (P1) |
| `stages` | id, project_id, name, position, kind (`stage`/`milestone`), est_weeks, est_start, est_end | `est_start`/`est_end` alimentam o roadmap. Marco (`milestone`) usa `est_end` como data (0011) |
| `tasks` | id, project_id?, stage_id?, title, description_json, description_text, weight (1/2/3), status (`todo`/`doing`/`done`), position, due_date?, waiting_on?, recurrence jsonb?, origin (`ai`/`user`/`template`), ai_suggestion_id?, created_at, completed_at? | Tarefa avulsa = `project_id` nulo. `waiting_on` = "aguardando alguém" (P8). `origin` alimenta o aprendizado |
| `task_events` | id, task_id, project_id?, type (`created`/`deleted`/`renamed`/`moved`/`status_changed`/`weight_changed`), from_json?, to_json?, at | **Histórico de toda mudança em tarefa, gravado desde a primeira migração** por um *trigger* do Postgres. Alimenta a nota sugerida (P6) e o aprendizado ao longo da vida do projeto (IA7). Ao apagar uma tarefa, o evento `deleted` guarda uma cópia dela |
| `task_completions` | id, task_id, date, completed_at | Uma linha por ocorrência concluída de tarefa recorrente. Base do habit tracker (v2) |
| `tags`, `task_tags` | id, name, color / task_id, tag_id | Etiquetas (P10) |
| `attachments` | id, task_id, kind (`file`/`link`), name, storage_path_or_url, size, mime, created_at | Arquivos no bucket privado `attachments/<user_id>/<uuid>-<nome>`, com **até 10 MB por arquivo** (seção 9) |
| `inbox_items` | id, text, source (`text`/`audio`/`whatsapp`), status (`new`/`processed`/`discarded`), created_at, processed_at, result_type?, result_id?, suggested_type? (`project`/`task`/`note`) | `source` já prevê a v3. `suggested_type` = dica "parece um projeto" da Caixa (0011) |
| `work_sessions` | id, project_id, started_at, last_activity_at, ended_at? | Sessão de trabalho (P6) |
| `resume_notes` | id, project_id, session_id?, text, next_task_id?, created_at | O histórico vira o diário do projeto (P7) |
| `next_task_overrides` | project_id, task_id | Troca manual da próxima tarefa (P5) |
| `today_hidden` | project_id, date | "Hoje não" na linha "Avançar em X" (V1) |
| `ai_suggestions` | id, kind, provider, model, project_id?, inbox_item_id?, input_json, output_json, final_json?, input_tokens, output_tokens, created_at | **Base do aprendizado** (IA7) e do controle de uso dos limites gratuitos |
| `templates` | id, name, category_id?, structure_json, created_at | Modelos (IA8) |
| `settings` | key, value_json | Provedor de IA, limite da semana (v2) e as preferências da tela Configurações |
| `weekly_focus` | week_start, project_id, stage_id?, created_at, updated_at | Card "Foco da semana": um por usuário e semana (0011) |
| `notifications` | id, type (`deadline`/`milestone`/`stale_inbox`/`day_summary`), title, body?, project_id?, stage_id?, task_id?, inbox_item_id?, dedupe_key?, created_at, read_at? | Sino do topo. `dedupe_key` único por usuário evita aviso repetido (0011) |

**Busca (G2):**
- Colunas `tsvector` geradas com a configuração **`portuguese` + `unaccent`**, com índices GIN em projetos, tarefas e caixa de entrada. Assim "referencia" encontra "referência".
- A mesma busca encontra projetos parecidos para a IA (seção 5.3).

**Tabelas previstas para a v2** (não entram na v1): `weekly_plans`, `week_deliverables`, `goals` e `milestones`.

---

## 4. Regras de domínio (`lib/domain`, funções puras e testadas)

| Regra | Definição |
|---|---|
| **Progresso** (P3, P9) | `soma(peso das tarefas finitas concluídas) / soma(peso das tarefas finitas)`, por etapa e por projeto. Recorrentes ficam de fora. Projeto sem tarefas finitas fica em 0%. |
| **Etapa atual** | A primeira etapa, na ordem, com alguma tarefa finita não concluída. |
| **Próxima tarefa** (P5) | O override manual, se existir e a tarefa ainda estiver aberta. Senão, a primeira tarefa aberta da etapa atual, priorizando as que estão em "Fazendo". |
| **Hoje** (V1) | Entram: (a) tarefas não concluídas com `due_date ≤ hoje`; (b) recorrentes que vencem hoje; (c) uma linha "Avançar em X" por projeto `active` que não esteja em `today_hidden` no dia. Ordem: atrasadas, de hoje, recorrentes, projetos. |
| **Recorrência** (P9) | `recurrence` = `{type: "daily"}`, `{type: "weekdays", days: [1..7]}` ou `{type: "timesPerWeek", times: n}`. A semana vai de segunda a domingo. No `timesPerWeek`, a tarefa aparece todo dia até haver `n` registros em `task_completions` na semana. Concluir uma ocorrência cria um registro e não fecha a tarefa. |
| **Sessão de trabalho** (P6) | Só existe **uma sessão aberta por vez**, em qualquer dispositivo. Continuar em outro projeto encerra a atual e pede a nota (dá para pular). Qualquer ação no projeto atualiza `last_activity_at`. Depois de **2 horas sem atividade**, a sessão é encerrada no horário da última atividade, sem nota (isso é verificado sempre que o app abre ou ganha foco). Na próxima abertura do projeto, a central mostra "Você não deixou uma nota da última vez", com a sugestão da IA para aceitar ou editar. |
| **Base da nota sugerida** | Os `task_events` do projeto **desde a última nota de retomada**, estando ou não dentro de uma sessão. Assim, uma tarefa concluída pelo Hoje ou pelo kanban também entra. |
| **Dia dedicado** (v2) | O dia conta se houve uma tarefa concluída do projeto, uma ocorrência recorrente do projeto ou uma sessão de trabalho nele. |

---

## 5. Serviço de IA

### 5.1 Chamadas

Todas as chamadas rodam no servidor Next.js, usando a **saída estruturada do AI SDK** com um esquema `zod`, para a resposta já chegar validada.

| Rota | Entrada | Saída (esquema) |
|---|---|---|
| `classify` (IA1, IA2, IA3) | texto do item, lista de projetos ativos e categorias | `{kind: "task"\|"project", title, weight, projectId?, categoryId?, questions: [{id, text, options[]}] (0–3)}` |
| `breakdown` (IA4, IA5, IA7, IA8) | ideia, respostas às perguntas, contexto de aprendizado, modelo opcional | `{name, categoryId?, deadline?, stages: [{name, estWeeks, tasks: [{title, weight}]}]}` |
| `regenerate` ("pedir outra versão") | o mesmo da `breakdown` + a versão anterior + "faça diferente" | igual à `breakdown` |
| `splitTask` (IA9) | tarefa, etapa e projeto | `{tasks: [{title, weight}]}` |
| `suggestStageTasks` (IA9) | projeto, etapas e tarefas existentes, etapa alvo | `{tasks: [{title, weight}]}` |
| `suggestResumeNote` (P6) | `task_events` desde a última nota, próxima tarefa e a nota anterior | `{text}` |

**Configuração comum:**
- **Provedor principal:** Gemini (modelo **Flash** do nível gratuito). O nome exato do modelo fica em variável de ambiente, porque o Google troca os modelos do plano grátis com frequência.
- **Provedor reserva:** Groq. Se o principal responder "limite atingido" (429) ou ficar indisponível, o servidor tenta o reserva **automaticamente** e grava em `ai_suggestions` quem respondeu.
- **Validação:** se a resposta não passar no esquema, o servidor tenta mais uma vez. Se falhar de novo, mostra "não consegui gerar, tente de novo".
- **Erros tratados:**
  - sem internet: o item fica na caixa de entrada com "tentar de novo";
  - limites esgotados nos dois provedores: aviso "a IA gratuita atingiu o limite de hoje, o item continua na caixa de entrada".
- **Nada é gravado sozinho (IA10):** a saída vai para a tela de revisão, e só a confirmação do usuário cria registros.
- **Proteção de custo:** as contas de IA são criadas **sem cartão de crédito**, então não existe como haver cobrança. Se um provedor passar a exigir cartão, o app só para de usá-lo.

### 5.2 Prompts

- Os prompts ficam versionados em `lib/ai/prompts/`, em português do Brasil.
- A instrução central da `breakdown`: as tarefas devem ser **pequenas e acionáveis**, com o objetivo de que cada uma caiba em uma sessão de trabalho.
- O prompt orienta a IA a se inspirar nos projetos de referência sem copiá-los e a adaptar ao contexto da ideia.
- Os prompts são escritos para funcionar bem com modelos menores (Flash, Llama): instruções diretas, exemplos curtos e esquema explícito.

### 5.3 Aprendizado (IA7), sem treino de modelo

O aprendizado funciona por **exemplos no prompt**:

1. **Duas fontes de edição:**
   - **Revisão inicial:** a diferença entre `output_json` e `final_json` em `ai_suggestions` (o que foi removido, adicionado e renomeado).
   - **Vida do projeto:** os `task_events` mostram o que foi acrescentado, apagado ou renomeado depois. A `origin` de cada tarefa diz se ela veio da IA, de um modelo ou do usuário. Para projetos concluídos, vale a estrutura real na conclusão.
2. Antes de uma `breakdown`, o servidor escolhe **até 3 projetos de referência**: primeiro os da **mesma categoria**, completando com a **busca textual** pelos termos da ideia.
3. Entram no prompt a estrutura de cada referência (etapas, tarefas e pesos) e um resumo das edições recorrentes. Por exemplo: "costuma remover 'formulário de contato'" ou "sempre adiciona 'benchmark de concorrentes'".
4. Se o usuário escolheu um modelo (IA8), ele entra como base principal, e a IA só adapta.

**Evolução possível:** busca por similaridade com embeddings (`pgvector` no Supabase + embeddings gratuitos do Gemini), se a busca textual não achar bem os projetos parecidos.

### 5.4 Atenção: privacidade no nível gratuito

No plano gratuito, o Google **pode usar o conteúdo enviado para melhorar os produtos dele**. É a troca pelo "grátis", e no plano pago isso não acontece. Na prática, as ideias e tarefas enviadas para a quebra podem ser lidas por esse processo. Para projetos pessoais isso costuma ser aceitável. **Para freelas com informação sensível de cliente**, o app oferece:
- uma opção por projeto, **"Não enviar para a IA"**, que desliga a quebra e as sugestões nesse projeto;
- a instrução, na tela de captura, de evitar dados confidenciais nos textos enviados.

Essas condições precisam ser conferidas nos termos atuais do Google antes da construção.

---

## 6. Captura rápida, PWA e celular

| Recurso | Implementação |
|---|---|
| **Instalar como app** | Manifesto web + service worker. No Edge ou Chrome, é só "Instalar app". No celular, "Adicionar à tela inicial". O app abre em janela própria, sem a barra do navegador. |
| **Atalho global no Windows** (C1) | A rota `/capturar` é uma tela mínima: um campo e um enter. Ao instalar o PWA, o Windows cria um ícone no menu Iniciar, e nas propriedades desse ícone dá para definir uma **tecla de atalho** (ex.: `Ctrl+Alt+Espaço`) que abre direto a captura. Recurso nativo do Windows, sem nenhum programa extra, e funciona no notebook gerenciado. O manifesto também declara um **atalho de app** "Capturar" (botão direito no ícone). Na captura: `Enter` salva, `Ctrl+Enter` salva e abre o fluxo da IA. Depois de salvar, a janela fecha. |
| **Celular** | Layout responsivo com foco em: captura, caixa de entrada, Hoje, central do projeto (retomada e tarefas) e revisão da sugestão da IA. Kanban e roadmap funcionam no celular, mas são pensados para tela grande. |
| **Sem internet** | A v1 precisa de internet. Uma fila de captura offline, guardada no navegador e enviada quando a conexão volta, fica como melhoria futura. |
| **Tema** | Claro e escuro do Material 3, seguindo o sistema (seção 2.3). |

**Limitação conhecida da captura (C1):** a janela abre em 1 a 2 segundos, porque é um app web, e não aparece instantaneamente por cima da tela como num programa de desktop. Se isso incomodar, um pequeno programa auxiliar de desktop pode ser feito depois, só no computador pessoal.

---

## 7. Backup

1. **Rotina diária no GitHub Actions** (`.github/workflows/backup.yml`, gratuita para repositórios privados dentro da cota mensal):
   - roda `pg_dump` do banco do Supabase;
   - compacta e salva num **repositório privado separado** (`gestao-app-backups`), mantendo os últimos 30 dias;
   - a senha do banco fica nos *secrets* do GitHub;
   - como acessa o banco todo dia, a rotina também **impede a pausa por inatividade** do plano Free.
2. **Botão "Exportar tudo"** nas configurações: gera um .zip com os dados em JSON e os anexos, baixado no dispositivo em uso (ex.: o computador pessoal).
3. **Anexos:** a v1 não tem backup automático deles. Ficam no Supabase Storage e saem na exportação manual.

Nada vai para o OneDrive corporativo.

---

## 8. Qualidade e testes

- **Domínio:** testes unitários das regras da seção 4, com casos de borda (virada de semana, recorrência `timesPerWeek`, sessão expirada, projeto sem tarefas).
- **Banco:** as migrações rodam num Supabase local (Supabase CLI + Docker) ou num projeto de teste. Há testes que confirmam que a **RLS bloqueia o acesso de outro usuário**.
- **IA:** testes com **respostas gravadas** (fixtures), sem chamar a API nos testes automáticos. Também um **conjunto de avaliação manual** com ~10 ideias variadas (site, estudo, evento, transição de carreira, tarefa simples disfarçada), rodado ao mudar prompts ou modelo.
- **Fumaça (Playwright):** login → captura → item na caixa de entrada → processar com a IA simulada → projeto criado → concluir tarefa → progresso atualizado, em tela de computador e de celular.
- **Código:** TypeScript estrito, ESLint e Prettier.

---

## 9. Limites dos planos gratuitos e o que acontece se forem atingidos

> Valores de novembro de 2026. Os provedores mudam esses números com frequência. Conferir no painel de cada um ao criar as contas.

| Serviço | Limite gratuito relevante | Uso esperado | Se atingir |
|---|---|---|---|
| **Supabase** | 500 MB de banco, 1 GB de arquivos, 5 GB de tráfego por mês, pausa após 7 dias sem atividade, sem backup automático | Banco: poucos MB por ano. Arquivos: depende dos anexos | O projeto fica restrito, sem cobrança. O app mostra o uso de armazenamento e limita anexos a 10 MB, incentivando **links** (Drive, Figma) para arquivos grandes. A pausa é evitada pela rotina de backup. |
| **Vercel Hobby** | Uso pessoal e não comercial, cota mensal de funções e tráfego | Muito baixo (um usuário) | Sem cobrança no plano Hobby, só bloqueio temporário. |
| **Gemini API (grátis)** | Limites por minuto e por dia, que o Google não publica mais em número fixo e varia por conta | Algumas dezenas de chamadas por dia | Cai para o Groq. Se os dois esgotarem, o item espera na caixa de entrada. |
| **Groq (grátis)** | Limites por minuto e por dia, definidos por conta | Só como reserva | O item espera na caixa de entrada. |
| **GitHub** | Minutos de Actions e espaço de repositório na cota gratuita | Um job curto por dia | — |

**Regra geral:** nenhuma conta é criada com cartão de crédito. Assim, nenhum limite atingido vira cobrança, só pausa ou bloqueio temporário.

---

## 10. Ordem sugerida de construção da v1

A ordem detalhada vai para o plano de construção. A linha geral:

1. **Fundação:** contas (Supabase, Vercel, GitHub, Google AI Studio, Groq), projeto Next.js, login, migrações com RLS, deploy e PWA instalável.
2. **Projetos, etapas e tarefas:** criação manual, central do projeto, lista do projeto, kanban, detalhe da tarefa (descrição, anexos, etiquetas) e progresso.
3. **Caixa de entrada e captura:** rota `/capturar`, tecla de atalho no Windows e layout de celular.
4. **IA:** `classify`, `breakdown`, tela de revisão e provedor reserva.
5. **Retomada:** sessões, "Continuar", "Encerrar sessão" e nota sugerida.
6. **Listas:** Hoje, Todas as tarefas, recorrência e kanban geral.
7. **Aprendizado e apoio da IA:** aprendizado, modelos, `splitTask` e `suggestStageTasks`.
8. **Fechamento:** backup diário, exportação, configurações e busca.

Ao fim da etapa 4 já dá para usar o núcleo do app: escrever uma ideia e recebê-la quebrada, em qualquer dispositivo.

---

## 11. Direção para v2 e v3

**v2:**
- **Roadmap:** componente próprio (grade de meses + barras posicionadas por `est_start`/`est_end`), arrastando com `@dnd-kit`.
- **Habit tracker:** grade calculada pela regra de "dia dedicado".
- **Foco da semana:** tabelas `weekly_plans` e `week_deliverables`.

**v3, captura de qualquer lugar.** Fica mais simples com a nuvem:
- **WhatsApp:**
  - uma rota `/api/whatsapp` no próprio Next.js recebe os webhooks da **WhatsApp Business Cloud API (Meta)**;
  - ela valida a assinatura, aceita só o número do Matheus e grava direto em `inbox_items`;
  - riscos: exige conta Meta Business e um número dedicado, e as regras de cobrança da Meta precisam ser conferidas na época (o objetivo é ficar no gratuito);
  - **plano B:** bot no Telegram, gratuito e bem mais simples.
- **Áudio:**
  - o Gemini aceita áudio, então a transcrição usa o mesmo provedor gratuito;
  - o áudio original vai para o Supabase Storage (C4, C5).

---

## 12. Fora do escopo técnico da v1

- Avisos e notificações de prazo (decisão do Matheus: não usa).
- Uso offline.
- Programa de desktop auxiliar.
- Supabase Realtime (as telas atualizam ao ganhar foco).
- Telemetria. Nenhum dado sai do Supabase e da Vercel, exceto o que é enviado à IA (seção 5.4).

## 13. Riscos

| Risco | Mitigação |
|---|---|
| O Google muda ou corta o nível gratuito | Provedor configurável, Groq como reserva, nome do modelo em variável de ambiente |
| Qualidade da quebra menor que a dos modelos pagos | Prompts escritos para modelos menores, conjunto de avaliação, aprendizado com projetos anteriores e modelos salvos |
| Privacidade no nível gratuito da IA | Opção "Não enviar para a IA" por projeto e aviso na captura (seção 5.4) |
| Pausa do Supabase por inatividade | A rotina diária de backup acessa o banco |
| Perda de dados | Backup diário no GitHub e exportação manual |
| Limite de 1 GB de arquivos | 10 MB por anexo, uso visível nas configurações e incentivo a links |
| Política de TI no notebook da Ímpar bloquear sites ou o PWA | É um site comum em HTTPS. Se a instalação do PWA for bloqueada, usar como site favorito (sem a tecla de atalho). Usar dados pessoais no notebook corporativo segue a política da empresa, e a decisão é do Matheus |
