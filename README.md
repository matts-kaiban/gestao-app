# trequi

![Tela Hoje do trequi](docs/screenshots/home.jpg)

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

| Comando               | O que faz                                                               |
| --------------------- | ----------------------------------------------------------------------- |
| `pnpm dev`            | servidor de desenvolvimento                                             |
| `pnpm build`          | build de produção                                                       |
| `pnpm lint`           | ESLint                                                                  |
| `pnpm typecheck`      | checagem de tipos (`tsc --noEmit`)                                      |
| `pnpm test`           | testes unitários e de integração (Vitest)                               |
| `pnpm test:e2e`       | testes de ponta a ponta (Playwright)                                    |
| `pnpm eval:breakdown` | avaliação da IA com 10 ideias (ver [Avaliação da IA](#avaliação-da-ia)) |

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

## Captura rápida e PWA

- `/capturar` é uma página mínima (sem menu) para anotar uma ideia: digite e aperte **Enter**. **Shift+Enter** pula linha; **Ctrl+Enter** salva e abre a Caixa para processar. Se o salvamento falhar, o texto não se perde: fica no campo e em um rascunho local, e volta na próxima vez que a captura abrir.
- O botão **Capturar** do app abre a mesma captura num diálogo (no celular, numa folha na parte de baixo).
- Os ícones (`public/icons/`) são gerados por `pnpm icons` a partir do glifo `task_alt` do Material Symbols e da cor primária do tema. O manifesto (`app/manifest.ts`) lê as cores de `styles/m3-tokens.css`.
- O service worker (`public/sw.js`) só serve para o app ser instalável: ele não guarda páginas nem dados em cache, e só é registrado em produção (`pnpm build` + `pnpm start`, ou no site da Vercel).

### Atalho de teclado no Windows

Objetivo: estudando ou trabalhando em outra janela, apertar uma tecla e cair direto na captura. O Windows não deixa um site criar atalhos globais, mas deixa dar uma **tecla de atalho** a qualquer ícone do Menu Iniciar. Por isso o caminho é instalar o app e dar a tecla de atalho ao ícone dele.

> Os passos abaixo seguem o comportamento padrão do Windows 11 e do Edge/Chrome, mas **não foram testados na instalação real do Matheus**. Os pontos marcados com _(não verificado)_ podem variar com a versão.

1. **Instale o app.** Abra o site do trequi (o endereço da Vercel) no **Edge** ou no **Chrome**, entre na sua conta e instale:
   - Edge: menu **⋯** → **Aplicativos** → **Instalar este site como um aplicativo**.
   - Chrome: ícone de instalar na barra de endereço (ou menu **⋮** → **Transmitir, salvar e compartilhar** → **Instalar página como aplicativo**).
   - Confirme com **Instalar**. O app abre numa janela própria, sem abas.
2. **Ache o app no Menu Iniciar.** Aperte a tecla **Windows**, digite `trequi` e confirme que o ícone aparece.
3. **Abra a pasta do atalho.** Clique com o botão direito no ícone **trequi** → **Abrir local do arquivo**. Abre uma pasta com o atalho do app _(não verificado: em algumas versões o Windows 11 precisa de **Mostrar mais opções** antes)_.
4. **Defina a tecla de atalho.** Na pasta, clique com o botão direito no atalho **trequi** → **Propriedades** → aba **Atalho** → campo **Tecla de atalho**. Clique nele e aperte a combinação, por exemplo `Ctrl` + `Alt` + `Espaço`. O Windows escreve `Ctrl + Alt + Espaço` no campo. Clique em **OK**.
   - Use sempre `Ctrl` + `Alt` (ou `Ctrl` + `Shift`) com outra tecla, para não bater com os atalhos dos programas. Se a combinação já estiver em uso, o atalho antigo dela deixa de funcionar _(não verificado)_.
5. **Faça o atalho abrir direto na captura.** Sem este passo, a tecla abre o app na tela inicial (Hoje). Há três jeitos:
   - **Pelo ícone do app (atalho do manifesto):** com o app instalado, clique com o botão direito no ícone **trequi** (na barra de tarefas ou no Menu Iniciar) e escolha **Capturar**. Esse item vem do manifesto (`shortcuts`). Fixe o app na barra de tarefas se quiser o menu sempre à mão. Esse caminho abre a captura, mas **não** liga a tecla de atalho: serve de alternativa ao teclado _(não verificado)_.
   - **Editando o destino do atalho:** em **Propriedades** → aba **Atalho**, o campo **Destino** termina com algo como `--app-id=...` ou `--app=https://seu-app.vercel.app/hoje`. Troque o final do endereço para `/capturar` (ou acrescente `--app=https://seu-app.vercel.app/capturar` no fim, mantendo o que já estava antes) e clique em **OK** _(não verificado: o texto exato do campo **Destino** varia com o navegador; se ele só tiver `--app-id=`, use o terceiro jeito)_.
   - **Atalho novo só para captura (o mais garantido):** na área de trabalho, clique com o botão direito → **Novo** → **Atalho**. Em **Local do item**, cole o caminho do navegador seguido do endereço, por exemplo `"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe" --app=https://seu-app.vercel.app/capturar`. Dê o nome `Capturar ideia`, depois repita o passo 4 nesse atalho para dar a tecla `Ctrl + Alt + Espaço`. O caminho do Edge ou do Chrome pode ser outro no seu computador.
6. **Teste.** Aperte a tecla de atalho de qualquer janela: deve abrir a janela da captura, com o cursor já no campo. Digite, aperte **Enter** e a janela fecha sozinha. Se ela ficar aberta mostrando "Salvo", é porque não foi aberta como janela de aplicativo: isso é normal, o campo é limpo para a próxima ideia.

## Backup e exportação

O Supabase Free não faz backup e **pausa o projeto depois de 7 dias sem uso**. Por isso há duas proteções, e nada vai para o OneDrive corporativo.

### O que roda todo dia

O workflow `.github/workflows/backup.yml` roda todo dia às 06:00 UTC (03:00 em Brasília) e pode ser disparado à mão. Ele faz um `pg_dump --no-owner --format=custom` do banco de **produção** e grava `backups/AAAA-MM-DD.dump` (data de São Paulo) no repositório privado `gestao-app-backups`, apagando os dumps com mais de 30 dias. Como acessa o banco todo dia, também impede a pausa por inatividade. Duas execuções nunca se sobrepõem. Se o dump vier vazio, o workflow falha (e o GitHub avisa por e-mail).

### Configurar (uma vez)

1. **Crie o repositório privado** `gestao-app-backups` na sua conta do GitHub (pode estar vazio; marque "Add a README" para ele já ter o ramo `main`).
2. **Crie um token fine-grained**: GitHub → Settings → Developer settings → Personal access tokens → _Fine-grained tokens_ → _Generate new token_. Em _Repository access_ escolha **Only select repositories** e marque só `gestao-app-backups`. Em _Permissions → Repository permissions_ dê **Contents: Read and write** (nada mais). Defina a validade (ex.: 1 ano; anote para renovar).
3. **Crie os dois secrets** no repositório do app (Settings → Secrets and variables → Actions → _New repository secret_):
   - `SUPABASE_DB_URL`: a string de conexão do **session pooler** do projeto de **produção** (Supabase → Connect → _Session pooler_), com a senha do banco no lugar de `[YOUR-PASSWORD]`. Use o pooler (IPv4); a conexão direta só funciona por IPv6, que o GitHub Actions não tem.
   - `BACKUP_REPO_TOKEN`: o token do passo 2.
4. (Opcional) Se o repositório de backups não estiver na mesma conta/organização do repositório do app, crie a variável `BACKUP_REPO_OWNER` (aba _Variables_) com o dono dele. Sem ela, o dono é o mesmo do repositório do app.

### Disparar à mão

No repositório do app: **Actions → Backup diário → Run workflow**. Esperado: um arquivo `backups/<data de hoje>.dump` no repositório `gestao-app-backups`.

### Restaurar um dump

> **Este procedimento não foi executado de ponta a ponta.** Ele segue a documentação do `pg_restore` e do Supabase; teste num projeto descartável antes de precisar dele de verdade.

**O que o dump contém.** O workflow roda `pg_dump` sem `--schema`, então o arquivo traz o banco inteiro: o schema `public` (tabelas, RLS, funções, dados), o schema `auth` (**usuários e hashes de senha**, identidades de login) e os metadados do `storage` (a lista de buckets e objetos). **Os bytes dos anexos não estão no dump.** Como ele tem hashes de senha, o repositório `gestao-app-backups` **precisa continuar privado**.

**Por que não restaurar o dump inteiro.** Um projeto Supabase novo já tem os schemas `auth`, `storage` e as extensões criados e gerenciados pela plataforma; um `pg_restore` completo bate com esses objetos e dá erros. O caminho seguro é restaurar só os dados que importam:

1. **Crie um projeto Supabase novo e vazio** (nunca restaure por cima do projeto em uso) e aplique as migrações do repositório: `supabase link --project-ref <ref>` e `supabase db push`. Isso recria tabelas, RLS, funções, triggers e o bucket `attachments`.
2. **Restaure os usuários** (só dados, só as tabelas do Auth). Use o cliente PostgreSQL 17 ou mais novo e a string do **session pooler** do projeto novo:

   ```powershell
   pg_restore --data-only --no-owner --dbname "<string do projeto novo>" `
     -n auth -t users -t identities backups\AAAA-MM-DD.dump
   ```

   No `pg_restore`, `-t` aceita só o nome da tabela (sem o schema); o schema vem de `-n`, e as duas opções se combinam (segundo a documentação do `pg_restore`). Por isso **não** use `-t auth.users`: pode não restaurar nenhuma linha, sem dar erro. **Confira** depois: `select count(*) from auth.users;` precisa bater com o número de contas que você tinha (e `auth.identities` não pode estar vazia). Sessões e _refresh tokens_ não são restaurados: todos precisam entrar de novo.

3. **Restaure os dados do `public`.** O gatilho `log_task_event` (em `tasks`) gravaria eventos duplicados durante a carga, e `--disable-triggers` exige superusuário (o papel `postgres` do Supabase não é). Sem superusuário, desligue o gatilho só durante a carga:

   ```powershell
   psql "<string do projeto novo>" -c "alter table public.tasks disable trigger user;"
   pg_restore --data-only --schema=public --no-owner --exit-on-error --dbname "<string do projeto novo>" backups\AAAA-MM-DD.dump
   psql "<string do projeto novo>" -c "alter table public.tasks enable trigger user;"
   ```

   Se tiver superusuário (por exemplo num Postgres local ou no `supabase start`), pode usar `--disable-triggers` no `pg_restore` em vez de desligar o gatilho à mão.

4. **Reenvie os anexos.** Os arquivos não estão no dump: use um zip de "Exportar tudo" (pasta `anexos/<id da tarefa>/`) e envie cada arquivo para o bucket `attachments` com o mesmo caminho que está na coluna `storage_path_or_url` de cada linha de `attachments` (`<id do usuário>/<id da tarefa>/…`). Ainda não há ferramenta para isso no app. Mantenha também o zip mais recente de "Exportar tudo" guardado fora do Supabase.
5. Aponte as variáveis de ambiente do app (Vercel) para o projeto novo e entre de novo.

**O repositório de backups cresce.** Apagar um dump antigo só o tira da última versão: o histórico do Git guarda todos os arquivos já enviados. Se o repositório ficar grande demais, recomece o histórico (no repositório `gestao-app-backups`, com os dumps que quer manter):

Apague antes os dumps que não quer manter (`git rm backups\<arquivo>.dump`, ou apague os arquivos) e só então rode o `git add -A`. Se o ramo `main` tiver proteção, o `push --force` pode ser bloqueado: desligue a proteção só durante a operação.

```powershell
git checkout --orphan limpo
git add -A
git commit -m "histórico reiniciado"
git branch -D main
git branch -m main
git push --force origin main
```

### Exportar tudo (zip)

Em **Configurações → Exportar → Exportar tudo** o navegador baixa `gestao-app-AAAA-MM-DD.zip` com `dados.json` (uma chave por tabela, só as suas linhas) e `anexos/<id da tarefa>/<nome>`. Mostra "Exportando… N de M arquivos" e dá para cancelar. Um anexo que não puder ser baixado não aborta a exportação: aparece em `exportErrors` no `dados.json`.

> **Desvio do plano original:** não existe a rota `GET /api/export`. As funções da Vercel limitam a resposta a ~4,5 MB e os anexos podem somar 1 GB, então o zip é montado **no navegador** (`lib/data/export.ts`, com `fflate`), usando a sessão do próprio usuário. Como o zip é montado em memória, uma conta com muitos anexos grandes pode usar bastante RAM do aparelho.

## Avaliação da IA

`pnpm eval:breakdown` roda as 10 ideias de `tests/eval/ideas.json` pelo `classify` e, quando é projeto, pela `breakdown` (mesmos prompts e mesmo `generateStructured` do app) e grava `docs/eval/AAAA-MM-DD.md`: tipo esperado × obtido, etapas, tarefas, provedor/modelo, erros e uma coluna **Tarefas grandes demais** para você preencher à mão. Precisa de pelo menos um provedor no `.env.local` (chave + `GEMINI_MODEL` ou `GROQ_MODEL`); sem isso ele recusa rodar. `pnpm eval:breakdown --mock` usa as fixtures (grava `AAAA-MM-DD-mock.md`, ignorado pelo git) e só serve para testar o script. Critério para ajustar os prompts: 2 ou mais ideias simples virando projeto, ou tarefas vagas como "trabalhar no projeto".

## Publicar (deploy)

Passo a passo para colocar o app no ar, sem custo e sem cartão. Faça na ordem. Tudo aqui é feito por você; nada disso foi executado ainda (veja **Não verificado** no fim).

### 1. Repositório privado no GitHub

1. Entre em https://github.com/new, dê o nome `gestao-app`, marque **Private** e **não** marque README, .gitignore nem licença. Clique em **Create repository**.
2. No PowerShell, na pasta do projeto, rode (troque `SEU-USUARIO`):

   ```powershell
   git remote add origin https://github.com/SEU-USUARIO/gestao-app.git
   git push -u origin main
   ```

   O `.env.local` **não** sobe: o `.gitignore` já o ignora. Se o Git pedir login, entre pela janela do navegador.

### 2. Vercel (plano Hobby)

1. Entre em https://vercel.com/signup e escolha **Continue with GitHub** (o plano **Hobby** é gratuito e não pede cartão).
2. **Add New… → Project**, ache `gestao-app` e clique em **Import** (se não aparecer, **Adjust GitHub App Permissions** e dê acesso a esse repositório).
3. Deixe o _Framework Preset_ como **Next.js** e não mude os comandos. Ainda **não** clique em Deploy: abra **Environment Variables** e cadastre as variáveis abaixo (passo 3). Depois clique em **Deploy**.
4. Ao terminar, a Vercel mostra o endereço `https://<nome>.vercel.app`. Anote-o: você usa no passo 4.

### 3. Variáveis de ambiente

Cadastre cada uma em **Settings → Environment Variables** do projeto na Vercel, marcando **somente Production**. **Atenção:** se marcar também **Preview** com os valores do Supabase de produção, cada deploy de teste (cada branch ou pull request) passa a **gravar no banco de produção**; por isso deixe Preview desmarcado (ou use um projeto Supabase separado para ele). Os valores do Supabase estão em Supabase → **Project Settings → API**; as chaves de IA, nos sites indicados no `.env.example`.

| Variável                        | Onde fica            | Observação                                                                                                            |
| ------------------------------- | -------------------- | --------------------------------------------------------------------------------------------------------------------- |
| `NEXT_PUBLIC_SUPABASE_URL`      | navegador e servidor | URL do projeto Supabase **de produção** (`gestao-app`).                                                               |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | navegador e servidor | Chave pública (_anon_ / _publishable_). Protegida pelas regras RLS.                                                   |
| `GOOGLE_GENERATIVE_AI_API_KEY`  | **somente servidor** | Chave do Gemini (https://aistudio.google.com/apikey). Nunca com prefixo `NEXT_PUBLIC_`.                               |
| `GEMINI_MODEL`                  | somente servidor     | Nome do modelo gratuito (sugestões no `.env.example`).                                                                |
| `GROQ_API_KEY`                  | **somente servidor** | Chave da Groq, a reserva (https://console.groq.com/keys).                                                             |
| `GROQ_MODEL`                    | somente servidor     | Nome do modelo da Groq (sugestões no `.env.example`).                                                                 |
| `NEXT_PUBLIC_AUTH_GOOGLE`       | navegador            | **Opcional.** `true` mostra "Entrar com Google" (exige o provedor ligado no Supabase). Sem ela, só o link por e-mail. |

- **Não cadastre** `AI_MOCK` na Vercel. Em produção ele é ignorado de qualquer jeito, mas deixe ausente (ou `false`) para não haver dúvida.
- **Não cadastre** `SUPABASE_SERVICE_ROLE_KEY` nem nenhuma variável `SUPABASE_TEST_*`: o app no ar não usa; elas servem só aos testes e ao CI.
- Variável `NEXT_PUBLIC_*` é embutida no site na hora do build: se mudar uma, faça **Deployments → ⋯ → Redeploy**.

### 4. Supabase de produção

Use o projeto `gestao-app` (produção), **nunca o projeto de teste**.

1. **Aplicar as migrações 0001 a 0010.** Pegue a string do **session pooler** em Supabase → **Connect → Session pooler** (troque `[YOUR-PASSWORD]` pela senha do banco). No PowerShell, na pasta do projeto:

   ```powershell
   pnpm exec supabase db push --db-url "postgresql://postgres.<ref>:<SENHA>@aws-0-<regiao>.pooler.supabase.com:5432/postgres"
   ```

   Confira o projeto antes: o `<ref>` da URL tem de ser o de produção. O comando lista as 10 migrações e pede confirmação. Esperado: **Finished supabase db push**. A senha fica só no comando; não a grave em arquivo versionado.

2. **Authentication → URL Configuration:** _Site URL_ = `https://<nome>.vercel.app`. Em _Redirect URLs_ inclua `http://localhost:3000/auth/callback` e `https://<nome>.vercel.app/auth/callback`.
3. **Crie o seu usuário:** Authentication → **Users → Add user → Create new user**, com o seu e-mail (marque _Auto Confirm User_). A senha nunca é usada: o login é pelo link no e-mail.
4. **Confirme que cadastros ficam desligados:** Authentication → **Sign In / Providers**, e **Allow new users to sign up** deve estar **desligado**. Só o seu usuário entra.
5. Volte à Vercel e faça **Redeploy** se você mudou alguma variável depois do primeiro deploy.

### 5. Backup

Configure uma vez os secrets `SUPABASE_DB_URL` e `BACKUP_REPO_TOKEN` e o repositório `gestao-app-backups`, como descrito em [Backup e exportação](#backup-e-exportação). O workflow diário também evita que o Supabase pause o projeto por inatividade.

### 6. Instalar o app (PWA)

- **Edge no notebook:** abra o endereço da Vercel, entre pelo link do e-mail, menu **⋯ → Aplicativos → Instalar este site como um aplicativo**.
- **Celular (Android/Chrome):** abra o endereço, menu **⋮ → Adicionar à tela inicial** (ou **Instalar app**). No iPhone (Safari): **Compartilhar → Adicionar à Tela de Início**.
- **Tecla de atalho para capturar:** siga [Atalho de teclado no Windows](#atalho-de-teclado-no-windows), trocando o endereço de exemplo pelo da Vercel.

### 7. Conferir no ar

Entre no site, capture uma ideia, abra a Caixa e peça a quebra em etapas; abra o mesmo projeto no celular e veja os mesmos dados. Depois rode `pnpm eval:breakdown` no seu computador (com as chaves reais no `.env.local`) e preencha a coluna de tarefas grandes.

### Não verificado

Nada deste roteiro foi executado: ainda não existem repositório, projeto na Vercel nem chaves de produção. Os nomes de menus da Vercel, do Supabase e do GitHub podem ter mudado; em caso de diferença, siga o que o painel mostrar. O comando `supabase db push --db-url` e as telas de instalação do PWA no celular também não foram testados neste projeto.
