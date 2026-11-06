-- 0007: links de apoio só http(s) e mover tarefa entre etapas de forma atômica.
--
-- 1) project_links.url precisa ser absoluta http(s). A tela também confere na
--    renderização (safeLinkHref), mas o banco fecha a porta para `javascript:`,
--    `data:` etc. vindos de qualquer caminho.
-- 2) move_task: troca a etapa da tarefa e renumera as posições das duas etapas
--    (destino na ordem pedida, origem na ordem atual) numa única transação.
--    security invoker: roda com o RLS de quem chama, então só enxerga e altera
--    linhas do próprio usuário; etapa de outro projeto ou de outro usuário
--    lança erro e nada muda.

-- 1) Links ----------------------------------------------------------------------

alter table public.project_links
  add constraint project_links_url_http_check check (url ~* '^https?://');

-- 2) move_task ------------------------------------------------------------------

create or replace function public.move_task(
  p_task_id uuid,
  p_stage_id uuid,
  p_ordered_ids uuid[]
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_project_id uuid;
  v_from_stage_id uuid;
  v_target_project_id uuid;
begin
  select t.project_id, t.stage_id
    into v_project_id, v_from_stage_id
    from public.tasks t
   where t.id = p_task_id
     for update;
  if not found then
    raise exception 'Tarefa não encontrada' using errcode = 'P0002';
  end if;

  select s.project_id
    into v_target_project_id
    from public.stages s
   where s.id = p_stage_id;
  if not found or v_target_project_id is distinct from v_project_id then
    raise exception 'A etapa de destino não é deste projeto'
      using errcode = '22023';
  end if;

  update public.tasks
     set stage_id = p_stage_id
   where id = p_task_id
     and stage_id is distinct from p_stage_id;

  -- Destino: ordem pedida; ids de fora da etapa são ignorados e tarefas da
  -- etapa ausentes da lista vão para o fim, na ordem atual.
  with ordered as (
    select t.id,
           (row_number() over (
              order by array_position(p_ordered_ids, t.id) nulls last,
                       t.position, t.created_at, t.id
            ) - 1)::int as new_position
      from public.tasks t
     where t.stage_id = p_stage_id
  )
  update public.tasks t
     set position = o.new_position
    from ordered o
   where t.id = o.id
     and t.position is distinct from o.new_position;

  -- Origem: fecha o buraco deixado pela tarefa, mantendo a ordem.
  if v_from_stage_id is not null and v_from_stage_id <> p_stage_id then
    with ordered as (
      select t.id,
             (row_number() over (
                order by t.position, t.created_at, t.id
              ) - 1)::int as new_position
        from public.tasks t
       where t.stage_id = v_from_stage_id
    )
    update public.tasks t
       set position = o.new_position
      from ordered o
     where t.id = o.id
       and t.position is distinct from o.new_position;
  end if;
end;
$$;

revoke all on function public.move_task(uuid, uuid, uuid[]) from public, anon;
grant execute on function public.move_task(uuid, uuid, uuid[]) to authenticated, service_role;
