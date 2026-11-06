-- 0003: histórico de tarefas. Toda mudança em tasks vira linha em task_events.
--   insert -> created (to_json = cópia da tarefa)
--   delete -> deleted (from_json = cópia da tarefa, inclusive em cascata de etapa/projeto)
--   update -> um evento por mudança, só com os campos alterados:
--             renamed (title), moved (stage_id/position/project_id),
--             status_changed (status), weight_changed (weight)
--
-- security definer: precisa consultar auth.users (ver abaixo). Os valores gravados
-- vêm só da própria linha da tarefa, que o RLS de tasks já restringe ao dono.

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
    values (new.user_id, new.id, new.project_id, 'created', null, to_jsonb(new));
    return new;
  end if;

  if tg_op = 'DELETE' then
    -- Conta sendo apagada (cascata de auth.users): não há histórico a guardar,
    -- e o evento violaria a FK de task_events.user_id.
    if not exists (select 1 from auth.users u where u.id = old.user_id) then
      return old;
    end if;
    insert into public.task_events (user_id, task_id, project_id, type, from_json, to_json)
    values (old.user_id, old.id, old.project_id, 'deleted', to_jsonb(old), null);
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

create trigger log_task_event
  after insert or update or delete on public.tasks
  for each row execute function public.log_task_event();
