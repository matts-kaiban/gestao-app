-- 0006: FKs com dono, histórico só leitura e busca com acento.
--
-- 1) FKs com dono. O Postgres confere FKs sem RLS, então o usuário B conseguia
--    gravar linhas próprias apontando para o projeto/etapa/tarefa de A (ocupando
--    chaves de A, sendo apagado pelas cascatas de A e descobrindo se um id existe).
--    Agora cada pai tem unique (id, user_id) e cada FK de filho inclui user_id:
--    só dá para referenciar linhas do mesmo dono. Os comportamentos de on delete
--    são os mesmos; nos "set null" só a coluna do pai vira null.
-- 2) A etapa de uma tarefa precisa ser do mesmo projeto da tarefa.
-- 3) task_events: o usuário só lê. Quem grava é o trigger (security definer).
-- 4) Cópias (snapshots) do histórico sem a coluna gerada fts.
-- 5) Busca: unaccent antes de separar as palavras. As funções de busca são
--    recriadas aqui na versão final (inclui a correção de ordenação de
--    similar_projects), para que um banco novo e o de teste fiquem iguais.

-- 1) Chaves (id, user_id) nos pais ------------------------------------------

alter table public.categories add constraint categories_id_user_id_key unique (id, user_id);
alter table public.projects add constraint projects_id_user_id_key unique (id, user_id);
alter table public.tasks add constraint tasks_id_user_id_key unique (id, user_id);
alter table public.tags add constraint tags_id_user_id_key unique (id, user_id);
alter table public.ai_suggestions add constraint ai_suggestions_id_user_id_key unique (id, user_id);
alter table public.inbox_items add constraint inbox_items_id_user_id_key unique (id, user_id);
alter table public.work_sessions add constraint work_sessions_id_user_id_key unique (id, user_id);
-- tasks referencia stages por (id, project_id, user_id): mesmo dono e mesmo projeto.
alter table public.stages
  add constraint stages_id_project_id_user_id_key unique (id, project_id, user_id);

-- FKs -> projects -------------------------------------------------------------

alter table public.project_links
  drop constraint project_links_project_id_fkey,
  add constraint project_links_project_id_fkey foreign key (project_id, user_id)
    references public.projects (id, user_id) on delete cascade;

alter table public.stages
  drop constraint stages_project_id_fkey,
  add constraint stages_project_id_fkey foreign key (project_id, user_id)
    references public.projects (id, user_id) on delete cascade;

alter table public.tasks
  drop constraint tasks_project_id_fkey,
  add constraint tasks_project_id_fkey foreign key (project_id, user_id)
    references public.projects (id, user_id) on delete cascade;

alter table public.work_sessions
  drop constraint work_sessions_project_id_fkey,
  add constraint work_sessions_project_id_fkey foreign key (project_id, user_id)
    references public.projects (id, user_id) on delete cascade;

alter table public.resume_notes
  drop constraint resume_notes_project_id_fkey,
  add constraint resume_notes_project_id_fkey foreign key (project_id, user_id)
    references public.projects (id, user_id) on delete cascade;

alter table public.next_task_overrides
  drop constraint next_task_overrides_project_id_fkey,
  add constraint next_task_overrides_project_id_fkey foreign key (project_id, user_id)
    references public.projects (id, user_id) on delete cascade;

alter table public.today_hidden
  drop constraint today_hidden_project_id_fkey,
  add constraint today_hidden_project_id_fkey foreign key (project_id, user_id)
    references public.projects (id, user_id) on delete cascade;

alter table public.ai_suggestions
  drop constraint ai_suggestions_project_id_fkey,
  add constraint ai_suggestions_project_id_fkey foreign key (project_id, user_id)
    references public.projects (id, user_id) on delete set null (project_id);

-- FKs -> stages ---------------------------------------------------------------

alter table public.tasks
  drop constraint tasks_stage_id_fkey,
  add constraint tasks_stage_id_fkey foreign key (stage_id, project_id, user_id)
    references public.stages (id, project_id, user_id) on delete cascade,
  -- com MATCH SIMPLE a FK acima não confere nada se project_id for null:
  -- tarefa avulsa não pode ter etapa.
  add constraint tasks_stage_requires_project check (stage_id is null or project_id is not null);

-- FKs -> tasks ----------------------------------------------------------------

alter table public.task_completions
  drop constraint task_completions_task_id_fkey,
  add constraint task_completions_task_id_fkey foreign key (task_id, user_id)
    references public.tasks (id, user_id) on delete cascade;

alter table public.task_tags
  drop constraint task_tags_task_id_fkey,
  add constraint task_tags_task_id_fkey foreign key (task_id, user_id)
    references public.tasks (id, user_id) on delete cascade;

alter table public.attachments
  drop constraint attachments_task_id_fkey,
  add constraint attachments_task_id_fkey foreign key (task_id, user_id)
    references public.tasks (id, user_id) on delete cascade;

alter table public.next_task_overrides
  drop constraint next_task_overrides_task_id_fkey,
  add constraint next_task_overrides_task_id_fkey foreign key (task_id, user_id)
    references public.tasks (id, user_id) on delete cascade;

alter table public.resume_notes
  drop constraint resume_notes_next_task_id_fkey,
  add constraint resume_notes_next_task_id_fkey foreign key (next_task_id, user_id)
    references public.tasks (id, user_id) on delete set null (next_task_id);

-- FKs -> tags, categories, ai_suggestions, inbox_items, work_sessions ----------

alter table public.task_tags
  drop constraint task_tags_tag_id_fkey,
  add constraint task_tags_tag_id_fkey foreign key (tag_id, user_id)
    references public.tags (id, user_id) on delete cascade;

alter table public.projects
  drop constraint projects_category_id_fkey,
  add constraint projects_category_id_fkey foreign key (category_id, user_id)
    references public.categories (id, user_id) on delete set null (category_id);

alter table public.templates
  drop constraint templates_category_id_fkey,
  add constraint templates_category_id_fkey foreign key (category_id, user_id)
    references public.categories (id, user_id) on delete set null (category_id);

alter table public.tasks
  drop constraint tasks_ai_suggestion_id_fkey,
  add constraint tasks_ai_suggestion_id_fkey foreign key (ai_suggestion_id, user_id)
    references public.ai_suggestions (id, user_id) on delete set null (ai_suggestion_id);

alter table public.ai_suggestions
  drop constraint ai_suggestions_inbox_item_id_fkey,
  add constraint ai_suggestions_inbox_item_id_fkey foreign key (inbox_item_id, user_id)
    references public.inbox_items (id, user_id) on delete set null (inbox_item_id);

alter table public.resume_notes
  drop constraint resume_notes_session_id_fkey,
  add constraint resume_notes_session_id_fkey foreign key (session_id, user_id)
    references public.work_sessions (id, user_id) on delete set null (session_id);

-- 3) task_events só leitura para o usuário -------------------------------------

drop policy task_events_insert_own on public.task_events;
drop policy task_events_update_own on public.task_events;
drop policy task_events_delete_own on public.task_events;
revoke insert, update, delete, truncate on public.task_events from authenticated;

-- 4) Trigger do histórico sem fts nas cópias -----------------------------------

create or replace function public.log_task_event()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  moved_from jsonb := '{}'::jsonb;
  moved_to jsonb := '{}'::jsonb;
begin
  if tg_op = 'INSERT' then
    insert into public.task_events (user_id, task_id, project_id, type, from_json, to_json)
    values (new.user_id, new.id, new.project_id, 'created', null, to_jsonb(new) - 'fts');
    return new;
  end if;

  if tg_op = 'DELETE' then
    -- Conta sendo apagada (cascata de auth.users): não há histórico a guardar,
    -- e o evento violaria a FK de task_events.user_id.
    if not exists (select 1 from auth.users u where u.id = old.user_id) then
      return old;
    end if;
    insert into public.task_events (user_id, task_id, project_id, type, from_json, to_json)
    values (old.user_id, old.id, old.project_id, 'deleted', to_jsonb(old) - 'fts', null);
    return old;
  end if;

  -- UPDATE
  if new.title is distinct from old.title then
    insert into public.task_events (user_id, task_id, project_id, type, from_json, to_json)
    values (new.user_id, new.id, new.project_id, 'renamed',
            jsonb_build_object('title', old.title), jsonb_build_object('title', new.title));
  end if;

  if new.project_id is distinct from old.project_id then
    moved_from := moved_from || jsonb_build_object('project_id', old.project_id);
    moved_to := moved_to || jsonb_build_object('project_id', new.project_id);
  end if;
  if new.stage_id is distinct from old.stage_id then
    moved_from := moved_from || jsonb_build_object('stage_id', old.stage_id);
    moved_to := moved_to || jsonb_build_object('stage_id', new.stage_id);
  end if;
  if new.position is distinct from old.position then
    moved_from := moved_from || jsonb_build_object('position', old.position);
    moved_to := moved_to || jsonb_build_object('position', new.position);
  end if;
  if moved_from <> '{}'::jsonb then
    insert into public.task_events (user_id, task_id, project_id, type, from_json, to_json)
    values (new.user_id, new.id, new.project_id, 'moved', moved_from, moved_to);
  end if;

  if new.status is distinct from old.status then
    insert into public.task_events (user_id, task_id, project_id, type, from_json, to_json)
    values (new.user_id, new.id, new.project_id, 'status_changed',
            jsonb_build_object('status', old.status), jsonb_build_object('status', new.status));
  end if;

  if new.weight is distinct from old.weight then
    insert into public.task_events (user_id, task_id, project_id, type, from_json, to_json)
    values (new.user_id, new.id, new.project_id, 'weight_changed',
            jsonb_build_object('weight', old.weight), jsonb_build_object('weight', new.weight));
  end if;

  return new;
end;
$$;

revoke all on function public.log_task_event() from public, anon, authenticated;

-- 5) Busca: versão final das funções -------------------------------------------

-- Tira os acentos antes de separar as palavras: o separador não depende de como o
-- locale do banco classifica letras acentuadas. Só letras e números viram termos,
-- então nenhuma sintaxe de tsquery vem da entrada.
--   mode 'all' -> todas as palavras, com prefixo (busca enquanto digita)
--   mode 'any' -> qualquer palavra (projetos parecidos com uma ideia)
create or replace function public.build_search_query(q text, mode text)
returns tsquery
language sql
stable
set search_path = ''
as $$
  select case
    when count(w) = 0 then null
    when mode = 'any' then
      pg_catalog.to_tsquery('public.pt_unaccent'::regconfig, string_agg(w, ' | '))
    else
      pg_catalog.to_tsquery('public.pt_unaccent'::regconfig, string_agg(w || ':*', ' & '))
  end
  from pg_catalog.regexp_split_to_table(
         pg_catalog.lower(extensions.unaccent('extensions.unaccent'::regdictionary, coalesce(q, ''))),
         '[^[:alnum:]]+'
       ) as w
  where w <> '';
$$;

create or replace function public.search_all(q text)
returns table (kind text, id uuid, title text, rank real)
language sql
stable
security invoker
set search_path = ''
as $$
  with query as (
    select public.build_search_query(q, 'all') as tsq
  )
  select r.kind, r.id, r.title, r.rank
  from (
    select 'project'::text as kind, p.id, p.name as title, pg_catalog.ts_rank(p.fts, query.tsq) as rank
      from public.projects p, query
     where p.fts @@ query.tsq
    union all
    select 'task'::text, t.id, t.title, pg_catalog.ts_rank(t.fts, query.tsq)
      from public.tasks t, query
     where t.fts @@ query.tsq
    union all
    select 'inbox'::text, i.id, pg_catalog.left(i.text, 200), pg_catalog.ts_rank(i.fts, query.tsq)
      from public.inbox_items i, query
     where i.fts @@ query.tsq
  ) r
  order by r.rank desc, r.title
  limit 50;
$$;

create or replace function public.similar_projects(q text, category uuid, lim int)
returns setof public.projects
language sql
stable
security invoker
set search_path = ''
as $$
  with query as (
    select public.build_search_query(q, 'any') as tsq
  )
  select p.*
    from public.projects p, query
   where not p.ai_disabled
     and (
       (similar_projects.category is not null and p.category_id = similar_projects.category)
       or (query.tsq is not null and p.fts @@ query.tsq)
     )
   order by
     coalesce(p.category_id = similar_projects.category, false) desc,
     coalesce(pg_catalog.ts_rank(p.fts, query.tsq), 0) desc,
     p.updated_at desc
   limit greatest(coalesce(similar_projects.lim, 3), 0);
$$;

revoke all on function public.build_search_query(text, text) from public, anon;
revoke all on function public.search_all(text) from public, anon;
revoke all on function public.similar_projects(text, uuid, int) from public, anon;
grant execute on function public.build_search_query(text, text) to authenticated, service_role;
grant execute on function public.search_all(text) to authenticated, service_role;
grant execute on function public.similar_projects(text, uuid, int) to authenticated, service_role;
