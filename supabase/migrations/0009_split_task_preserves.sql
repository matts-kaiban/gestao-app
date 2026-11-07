-- 0009: split_task preserva o que a pessoa juntou na tarefa original e fica
-- mais rígida na entrada.
--
-- 1) A PRIMEIRA parte herda da original: descrição (json + texto), data,
--    "aguardando alguém", etiquetas (task_tags) e anexos (attachments). As
--    linhas de anexos só trocam de task_id; o caminho no Storage
--    (<user_id>/<task_original>/<arquivo>) continua válido, porque a política
--    do bucket olha só o 1º segmento (user_id). Nada sai do Storage.
--    A troca manual da próxima tarefa (next_task_overrides) e a referência de
--    notas de retomada (resume_notes.next_task_id) também passam para ela.
-- 2) Entrada: título de 1 a 300 caracteres, peso 1..3 e de 1 a 50 partes.
--    Tarefa recorrente ou concluída não é dividida (22023).
-- Tudo continua numa transação: qualquer erro desfaz também o deslocamento
-- das posições das vizinhas.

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
  v_original public.tasks%rowtype;
  v_count integer;
  v_item jsonb;
  v_title text;
  v_weight smallint;
  v_index integer := 0;
  v_id uuid;
  v_ids uuid[] := '{}';
begin
  select t.*
    into v_original
    from public.tasks t
   where t.id = p_task_id
     for update;
  if not found then
    raise exception 'Tarefa não encontrada' using errcode = 'P0002';
  end if;
  if v_original.project_id is null then
    raise exception 'Só tarefas de projeto podem ser divididas'
      using errcode = '22023';
  end if;
  if v_original.recurrence is not null then
    raise exception 'Tarefas que se repetem não podem ser divididas'
      using errcode = '22023';
  end if;
  if v_original.status = 'done' then
    raise exception 'Tarefas concluídas não podem ser divididas'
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
       and t.position > v_original.position
       and t.project_id = v_original.project_id
       and t.stage_id is not distinct from v_original.stage_id;
  end if;

  for v_item in select value from jsonb_array_elements(p_tasks)
  loop
    if jsonb_typeof(v_item) <> 'object' then
      raise exception 'Tarefa inválida' using errcode = '22023';
    end if;
    v_title := btrim(coalesce(v_item ->> 'title', ''));
    if v_title = '' then
      raise exception 'Título vazio' using errcode = '22023';
    end if;
    if char_length(v_title) > 300 then
      raise exception 'Título com mais de 300 caracteres' using errcode = '22023';
    end if;
    if coalesce(v_item ->> 'weight', '') not in ('1', '2', '3') then
      raise exception 'Peso inválido' using errcode = '22023';
    end if;
    v_weight := (v_item ->> 'weight')::smallint;

    if v_index = 0 then
      insert into public.tasks
        (project_id, stage_id, title, weight, status, position, origin,
         ai_suggestion_id, description_json, description_text, due_date, waiting_on)
      values
        (v_original.project_id, v_original.stage_id, v_title, v_weight, 'todo',
         v_original.position, 'ai', p_ai_suggestion_id,
         v_original.description_json, v_original.description_text,
         v_original.due_date, v_original.waiting_on)
      returning id into v_id;
    else
      insert into public.tasks
        (project_id, stage_id, title, weight, status, position, origin, ai_suggestion_id)
      values
        (v_original.project_id, v_original.stage_id, v_title, v_weight, 'todo',
         v_original.position + v_index, 'ai', p_ai_suggestion_id)
      returning id into v_id;
    end if;

    v_ids := v_ids || v_id;
    v_index := v_index + 1;
  end loop;

  -- O que estava pendurado na original passa para a 1ª parte.
  update public.task_tags set task_id = v_ids[1] where task_id = p_task_id;
  update public.attachments set task_id = v_ids[1] where task_id = p_task_id;
  update public.next_task_overrides set task_id = v_ids[1] where task_id = p_task_id;
  update public.resume_notes set next_task_id = v_ids[1] where next_task_id = p_task_id;

  delete from public.tasks where id = p_task_id;

  return v_ids;
end;
$$;

revoke all on function public.split_task(uuid, jsonb, uuid) from public, anon;
grant execute on function public.split_task(uuid, jsonb, uuid) to authenticated, service_role;
