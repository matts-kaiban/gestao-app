-- 0002: RLS em todas as tabelas. Cada usuário só lê e escreve as próprias linhas
-- (user_id = auth.uid()). O papel anon não recebe acesso nenhum.

do $$
declare
  t text;
begin
  foreach t in array array[
    'categories', 'projects', 'project_links', 'stages', 'ai_suggestions', 'tasks',
    'task_events', 'task_completions', 'tags', 'task_tags', 'attachments', 'inbox_items',
    'work_sessions', 'resume_notes', 'next_task_overrides', 'today_hidden', 'templates',
    'settings'
  ]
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
