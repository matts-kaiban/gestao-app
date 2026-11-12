-- 0011: dados das telas do visual novo (Figma: Workspace, Hoje, Caixa, Configurações).
--
-- O que já existia e continua servindo:
--   * Rotinas (Hoje e Configurações)  -> tasks avulsas com recurrence + task_completions
--   * Preferências (Configurações)    -> settings (chave/valor): tela inicial, visão padrão,
--                                        período do roadmap, nomes/cores de status, esforço,
--                                        quais notificações ligar etc.
--   * "Foco agora" (Hoje)             -> work_sessions + resume_notes
--   * Entregas do roadmap             -> stages (est_start/est_end) + progresso das tasks
--
-- O que esta migração cria:
--   1) projects.icon              ícone do projeto na lista e no roadmap
--   2) stages.kind                entrega comum ou marco (ex.: "Lançamento")
--   3) inbox_items.suggested_type dica "parece um projeto / uma tarefa" na Caixa
--   4) weekly_focus               card "Foco da semana" (um por semana)
--   5) notifications              sino do topo da tela
--
-- Todas as FKs seguem o padrão de 0006: incluem user_id, então só dá para
-- referenciar linhas do mesmo dono.

-- 1) Ícone do projeto ----------------------------------------------------------------
-- Nome de ícone do app (lib/design/icons.ts). Nulo = ícone padrão.

alter table public.projects
  add column if not exists icon text
    check (icon is null or icon ~ '^[a-z0-9_]{1,64}$');

-- 2) Marcos no roadmap ---------------------------------------------------------------
-- Marco é uma etapa sem duração própria: a data dele é est_end.

alter table public.stages
  add column if not exists kind text not null default 'stage'
    check (kind in ('stage', 'milestone'));

-- 3) Dica da IA na Caixa ---------------------------------------------------------------
-- Classificação rápida que aparece no item e no card "Resumo". O detalhe
-- (perguntas, etapas sugeridas) continua em ai_suggestions.

alter table public.inbox_items
  add column if not exists suggested_type text
    check (suggested_type is null or suggested_type in ('project', 'task', 'note'));

-- 4) Foco da semana ------------------------------------------------------------------
-- Uma linha por usuário e semana (week_start = primeiro dia da semana, segundo a
-- preferência "A semana começa na"). "Mudar foco" troca project_id/stage_id.

create table public.weekly_focus (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  week_start date not null,
  project_id uuid not null,
  stage_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, week_start),
  constraint weekly_focus_project_id_fkey foreign key (project_id, user_id)
    references public.projects (id, user_id) on delete cascade,
  -- a entrega precisa ser do mesmo projeto do foco
  constraint weekly_focus_stage_id_fkey foreign key (stage_id, project_id, user_id)
    references public.stages (id, project_id, user_id) on delete set null (stage_id)
);

create trigger weekly_focus_set_updated_at
  before update on public.weekly_focus
  for each row execute function public.set_updated_at();

create index weekly_focus_project_id_idx on public.weekly_focus (project_id);
create index weekly_focus_stage_id_idx on public.weekly_focus (stage_id);

-- 5) Notificações --------------------------------------------------------------------
-- Tipos = toggles do card Notificações em Configurações:
--   deadline     prazo de entrega/tarefa chegando
--   milestone    marco do roadmap chegando
--   stale_inbox  item parado na caixa de entrada há N dias
--   day_summary  resumo do fim do dia
-- dedupe_key evita aviso repetido quando quem gera roda mais de uma vez
-- (ex.: 'deadline:<stage_id>:2026-11-12').

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  type text not null
    check (type in ('deadline', 'milestone', 'stale_inbox', 'day_summary')),
  title text not null check (btrim(title) <> ''),
  body text,
  project_id uuid,
  stage_id uuid,
  task_id uuid,
  inbox_item_id uuid,
  dedupe_key text,
  created_at timestamptz not null default now(),
  read_at timestamptz,
  unique (user_id, dedupe_key),
  constraint notifications_project_id_fkey foreign key (project_id, user_id)
    references public.projects (id, user_id) on delete cascade,
  constraint notifications_stage_id_fkey foreign key (stage_id, project_id, user_id)
    references public.stages (id, project_id, user_id) on delete cascade,
  constraint notifications_task_id_fkey foreign key (task_id, user_id)
    references public.tasks (id, user_id) on delete cascade,
  constraint notifications_inbox_item_id_fkey foreign key (inbox_item_id, user_id)
    references public.inbox_items (id, user_id) on delete cascade,
  -- com MATCH SIMPLE a FK de etapa não confere nada se project_id for null
  constraint notifications_stage_requires_project
    check (stage_id is null or project_id is not null)
);

-- Lista do sino: mais recentes primeiro; contador de não lidas.
create index notifications_user_id_idx on public.notifications (user_id, created_at desc);
create index notifications_unread_idx on public.notifications (user_id) where read_at is null;
create index notifications_project_id_idx on public.notifications (project_id);
create index notifications_stage_id_idx on public.notifications (stage_id);
create index notifications_task_id_idx on public.notifications (task_id);
create index notifications_inbox_item_id_idx on public.notifications (inbox_item_id);

-- RLS: mesmas políticas de 0002 (cada usuário só lê e escreve as próprias linhas)

do $$
declare
  t text;
begin
  foreach t in array array['weekly_focus', 'notifications']
  loop
    execute format('alter table public.%I enable row level security', t);

    execute format(
      'create policy %I on public.%I for select to authenticated using ((select auth.uid()) = user_id)',
      t || '_select_own', t);
    execute format(
      'create policy %I on public.%I for insert to authenticated with check ((select auth.uid()) = user_id)',
      t || '_insert_own', t);
    execute format(
      'create policy %I on public.%I for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)',
      t || '_update_own', t);
    execute format(
      'create policy %I on public.%I for delete to authenticated using ((select auth.uid()) = user_id)',
      t || '_delete_own', t);

    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;
end;
$$;

-- Trava de segurança: nenhuma tabela de public pode ficar sem RLS.
do $$
declare
  missing text;
begin
  select string_agg(c.relname, ', ')
    into missing
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public'
     and c.relkind = 'r'
     and not c.relrowsecurity;
  if missing is not null then
    raise exception 'Tabelas sem RLS em public: %', missing;
  end if;
end;
$$;
