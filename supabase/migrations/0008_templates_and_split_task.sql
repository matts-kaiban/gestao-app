-- 0008: modelos com privacidade e divisão de tarefa atômica.
--
-- 1) templates.ai_disabled: um modelo salvo de um projeto "Não enviar para a IA"
--    herda a marca. Ele nunca vai para a IA (contexto da breakdown/regenerate),
--    mas pode ser aplicado à mão.
-- 2) split_task: troca uma tarefa pelas partes dela numa única transação.
--    As tarefas novas entram na mesma etapa e na posição da original (as
--    seguintes andam para frente), com origin 'ai'; depois a original é apagada
--    (o trigger grava os eventos created + deleted). Se qualquer parte falhar
--    (título vazio, peso inválido, lista vazia), nada muda.
--    security invoker: roda com o RLS de quem chama; tarefa de outro usuário
--    não aparece e a função lança P0002.

-- 1) Modelos ---------------------------------------------------------------------

alter table public.templates
  add column if not exists ai_disabled boolean not null default false;

-- 2) split_task --------------------------------------------------------------------

create or replace function public.split_task(
  p_task_id uuid,
  p_tasks jsonb,
  p_ai_suggestion_id uuid default null
)
returns uuid[]
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_project_id uuid;
  v_stage_id uuid;
  v_position integer;
  v_count integer;
  v_item jsonb;
  v_title text;
  v_weight smallint;
  v_index integer := 0;
  v_id uuid;
  v_ids uuid[] := '{}';
begin
  select t.project_id, t.stage_id, t.position
    into v_project_id, v_stage_id, v_position
    from public.tasks t
   where t.id = p_task_id
     for update;
  if not found then
    raise exception 'Tarefa não encontrada' using errcode = 'P0002';
  end if;
  if v_project_id is null then
    raise exception 'Só tarefas de projeto podem ser divididas'
      using errcode = '22023';
  end if;

  if p_tasks is null or jsonb_typeof(p_tasks) <> 'array' then
    raise exception 'Lista de tarefas inválida' using errcode = '22023';
  end if;
  v_count := jsonb_array_length(p_tasks);
  if v_count = 0 or v_count > 50 then
    raise exception 'Informe de 1 a 50 tarefas' using errcode = '22023';
  end if;

  -- Abre espaço logo depois da original (ela mesma vira a 1ª parte).
  if v_count > 1 then
    update public.tasks t
       set position = t.position + (v_count - 1)
     where t.id <> p_task_id
       and t.position > v_position
       and t.project_id = v_project_id
       and t.stage_id is not distinct from v_stage_id;
  end if;

  for v_item in select value from jsonb_array_elements(p_tasks)
  loop
    v_title := btrim(coalesce(v_item ->> 'title', ''));
    if v_title = '' then
      raise exception 'Título vazio' using errcode = '22023';
    end if;
    if coalesce(v_item ->> 'weight', '') not in ('1', '2', '3') then
      raise exception 'Peso inválido' using errcode = '22023';
    end if;
    v_weight := (v_item ->> 'weight')::smallint;

    insert into public.tasks
      (project_id, stage_id, title, weight, status, position, origin, ai_suggestion_id)
    values
      (v_project_id, v_stage_id, v_title, v_weight, 'todo', v_position + v_index,
       'ai', p_ai_suggestion_id)
    returning id into v_id;

    v_ids := v_ids || v_id;
    v_index := v_index + 1;
  end loop;

  delete from public.tasks where id = p_task_id;

  return v_ids;
end;
$$;

revoke all on function public.split_task(uuid, jsonb, uuid) from public, anon;
grant execute on function public.split_task(uuid, jsonb, uuid) to authenticated, service_role;
