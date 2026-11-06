-- 0004: busca (G2) e projetos parecidos para a IA (TRD §5.3).
-- Configuração de texto "pt_unaccent" = portuguese + unaccent: tira acentos antes
-- do stemmer, então "referencia" encontra "referências".

create extension if not exists unaccent with schema extensions;

create text search configuration public.pt_unaccent (copy = pg_catalog.portuguese);

alter text search configuration public.pt_unaccent
  alter mapping for hword, hword_part, word
  with extensions.unaccent, pg_catalog.portuguese_stem;

-- Colunas tsvector geradas + índices GIN
alter table public.projects
  add column fts tsvector generated always as (
    setweight(to_tsvector('public.pt_unaccent'::regconfig, coalesce(name, '')), 'A') ||
    setweight(to_tsvector('public.pt_unaccent'::regconfig, coalesce(description, '')), 'B')
  ) stored;

alter table public.tasks
  add column fts tsvector generated always as (
    setweight(to_tsvector('public.pt_unaccent'::regconfig, coalesce(title, '')), 'A') ||
    setweight(to_tsvector('public.pt_unaccent'::regconfig, coalesce(description_text, '')), 'B')
  ) stored;

alter table public.inbox_items
  add column fts tsvector generated always as (
    to_tsvector('public.pt_unaccent'::regconfig, coalesce(text, ''))
  ) stored;

create index projects_fts_idx on public.projects using gin (fts);
create index tasks_fts_idx on public.tasks using gin (fts);
create index inbox_items_fts_idx on public.inbox_items using gin (fts);

-- Monta o tsquery a partir do texto livre do usuário. Só usa as palavras
-- (letras e números), então nenhuma sintaxe de tsquery vem da entrada.
--   mode 'all'    -> todas as palavras, com prefixo (busca enquanto digita)
--   mode 'any'    -> qualquer palavra (projetos parecidos com uma ideia)
create or replace function public.build_search_query(q text, mode text)
returns tsquery
language sql
immutable
set search_path = ''
as $$
  select case
    when count(w) = 0 then null
    when mode = 'any' then
      pg_catalog.to_tsquery('public.pt_unaccent'::regconfig, string_agg(w, ' | '))
    else
      pg_catalog.to_tsquery('public.pt_unaccent'::regconfig, string_agg(w || ':*', ' & '))
  end
  from pg_catalog.regexp_split_to_table(pg_catalog.lower(coalesce(q, '')), '[^[:alnum:]]+') as w
  where w <> '';
$$;

-- Busca global: projetos, tarefas e caixa de entrada do próprio usuário (RLS vale:
-- security invoker).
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

-- Projetos de referência para a IA: primeiro os da mesma categoria, completando
-- com a busca textual pelos termos da ideia. Nunca devolve projeto com ai_disabled
-- (TRD §5.4).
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
