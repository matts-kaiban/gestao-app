-- 0001: tabelas da v1 (TRD §3).
-- Toda tabela tem user_id (default auth.uid()) ligado a auth.users com cascata:
-- apagar a conta apaga os dados. As políticas de RLS ficam em 0002.

-- Atualiza updated_at em qualquer UPDATE.
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- Categorias (G1)
create table public.categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null,
  color text
);

-- Projetos
create table public.projects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null,
  description text,
  category_id uuid references public.categories (id) on delete set null,
  color text,
  status text not null default 'active'
    check (status in ('active', 'paused', 'done', 'archived')),
  deadline date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  completed_at timestamptz,
  -- TRD §5.4: "Não enviar para a IA"
  ai_disabled boolean not null default false
);

create trigger projects_set_updated_at
  before update on public.projects
  for each row execute function public.set_updated_at();

-- Links de apoio (P1)
create table public.project_links (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  project_id uuid not null references public.projects (id) on delete cascade,
  label text,
  url text not null,
  position integer not null default 0
);

-- Etapas
create table public.stages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  project_id uuid not null references public.projects (id) on delete cascade,
  name text not null,
  position integer not null default 0,
  est_weeks numeric,
  est_start date,
  est_end date
);

-- Sugestões da IA (IA7) — antes de tasks por causa de tasks.ai_suggestion_id.
-- inbox_item_id ganha FK depois que inbox_items existir.
create table public.ai_suggestions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null,
  provider text not null,
  model text not null,
  project_id uuid references public.projects (id) on delete set null,
  inbox_item_id uuid,
  input_json jsonb not null,
  output_json jsonb not null,
  final_json jsonb,
  input_tokens integer not null default 0,
  output_tokens integer not null default 0,
  created_at timestamptz not null default now()
);

-- Tarefas. Tarefa avulsa = project_id nulo.
create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  project_id uuid references public.projects (id) on delete cascade,
  stage_id uuid references public.stages (id) on delete cascade,
  title text not null,
  description_json jsonb,
  description_text text,
  weight smallint not null default 1 check (weight in (1, 2, 3)),
  status text not null default 'todo' check (status in ('todo', 'doing', 'done')),
  position integer not null default 0,
  due_date date,
  waiting_on text,
  recurrence jsonb
    check (recurrence is null or recurrence ->> 'type' in ('daily', 'weekdays', 'timesPerWeek')),
  origin text not null default 'user' check (origin in ('ai', 'user', 'template')),
  ai_suggestion_id uuid references public.ai_suggestions (id) on delete set null,
  created_at timestamptz not null default now(),
  completed_at timestamptz
);

-- Histórico de toda mudança em tarefa (trigger em 0003).
-- Sem FK em task_id/project_id: o evento "deleted" sobrevive à tarefa e ao projeto.
create table public.task_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  task_id uuid not null,
  project_id uuid,
  type text not null
    check (type in ('created', 'deleted', 'renamed', 'moved', 'status_changed', 'weight_changed')),
  from_json jsonb,
  to_json jsonb,
  at timestamptz not null default now()
);

-- Ocorrências concluídas de tarefas recorrentes (habit tracker na v2)
create table public.task_completions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  task_id uuid not null references public.tasks (id) on delete cascade,
  date date not null,
  completed_at timestamptz not null default now(),
  unique (task_id, date)
);

-- Etiquetas (P10)
create table public.tags (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null,
  color text
);

create table public.task_tags (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  task_id uuid not null references public.tasks (id) on delete cascade,
  tag_id uuid not null references public.tags (id) on delete cascade,
  primary key (task_id, tag_id)
);

-- Anexos: arquivo no bucket privado attachments/<user_id>/<uuid>-<nome> (até 10 MB) ou link
create table public.attachments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  task_id uuid not null references public.tasks (id) on delete cascade,
  kind text not null check (kind in ('file', 'link')),
  name text not null,
  storage_path_or_url text not null,
  size bigint check (size is null or size between 0 and 10485760),
  mime text,
  created_at timestamptz not null default now()
);

-- Caixa de entrada
create table public.inbox_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  text text not null check (btrim(text) <> ''),
  source text not null default 'text' check (source in ('text', 'audio', 'whatsapp')),
  status text not null default 'new' check (status in ('new', 'processed', 'discarded')),
  created_at timestamptz not null default now(),
  processed_at timestamptz,
  result_type text,
  result_id uuid
);

alter table public.ai_suggestions
  add constraint ai_suggestions_inbox_item_id_fkey
  foreign key (inbox_item_id) references public.inbox_items (id) on delete set null;

-- Sessões de trabalho (P6): no máximo uma aberta por usuário.
create table public.work_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  project_id uuid not null references public.projects (id) on delete cascade,
  started_at timestamptz not null default now(),
  last_activity_at timestamptz not null default now(),
  ended_at timestamptz
);

create unique index work_sessions_one_open on public.work_sessions (user_id) where ended_at is null;

-- Notas de retomada (P7)
create table public.resume_notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  project_id uuid not null references public.projects (id) on delete cascade,
  session_id uuid references public.work_sessions (id) on delete set null,
  text text not null,
  next_task_id uuid references public.tasks (id) on delete set null,
  created_at timestamptz not null default now()
);

-- Troca manual da próxima tarefa (P5)
create table public.next_task_overrides (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  project_id uuid primary key references public.projects (id) on delete cascade,
  task_id uuid not null references public.tasks (id) on delete cascade
);

-- "Hoje não" na linha "Avançar em X" (V1)
create table public.today_hidden (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  project_id uuid not null references public.projects (id) on delete cascade,
  date date not null,
  primary key (project_id, date)
);

-- Modelos (IA8)
create table public.templates (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null,
  category_id uuid references public.categories (id) on delete set null,
  structure_json jsonb not null,
  created_at timestamptz not null default now()
);

-- Preferências (chave/valor por usuário)
create table public.settings (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  key text not null,
  value_json jsonb,
  primary key (user_id, key)
);

-- Índices de FK e de consulta (RLS filtra por user_id em todas)
create index categories_user_id_idx on public.categories (user_id);
create index projects_user_id_idx on public.projects (user_id);
create index projects_category_id_idx on public.projects (category_id);
create index project_links_project_id_idx on public.project_links (project_id);
create index stages_project_id_idx on public.stages (project_id, position);
create index ai_suggestions_user_id_idx on public.ai_suggestions (user_id, created_at);
create index ai_suggestions_project_id_idx on public.ai_suggestions (project_id);
create index ai_suggestions_inbox_item_id_idx on public.ai_suggestions (inbox_item_id);
create index tasks_user_id_idx on public.tasks (user_id, due_date);
create index tasks_project_id_idx on public.tasks (project_id);
create index tasks_stage_id_idx on public.tasks (stage_id, position);
create index tasks_ai_suggestion_id_idx on public.tasks (ai_suggestion_id);
create index task_events_task_id_idx on public.task_events (task_id);
create index task_events_project_id_idx on public.task_events (project_id, at);
create index task_events_user_id_idx on public.task_events (user_id);
create index task_completions_user_id_idx on public.task_completions (user_id, date);
create index tags_user_id_idx on public.tags (user_id);
create index task_tags_tag_id_idx on public.task_tags (tag_id);
create index task_tags_user_id_idx on public.task_tags (user_id);
create index attachments_task_id_idx on public.attachments (task_id);
create index attachments_user_id_idx on public.attachments (user_id);
create index inbox_items_user_id_idx on public.inbox_items (user_id, status);
create index work_sessions_project_id_idx on public.work_sessions (project_id);
create index resume_notes_project_id_idx on public.resume_notes (project_id, created_at);
create index resume_notes_session_id_idx on public.resume_notes (session_id);
create index resume_notes_next_task_id_idx on public.resume_notes (next_task_id);
create index next_task_overrides_task_id_idx on public.next_task_overrides (task_id);
create index next_task_overrides_user_id_idx on public.next_task_overrides (user_id);
create index today_hidden_user_id_idx on public.today_hidden (user_id, date);
create index templates_user_id_idx on public.templates (user_id);
create index templates_category_id_idx on public.templates (category_id);
