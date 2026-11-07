-- 0010: uso dos limites gratuitos (tela Configurações).
-- Agregados no banco: o max-rows do PostgREST nunca corta a conta. As duas
-- funções são security invoker, então a RLS já limita ao usuário logado.

-- Chamadas de IA por provedor no intervalo [p_from, p_to) (o app passa o mês
-- de America/Sao_Paulo).
create or replace function public.ai_usage_month(p_from timestamptz, p_to timestamptz)
returns table (provider text, calls bigint)
language sql
stable
security invoker
set search_path = ''
as $$
  select s.provider, pg_catalog.count(*)::bigint as calls
    from public.ai_suggestions s
   where s.created_at >= p_from
     and s.created_at < p_to
   group by s.provider
   order by s.provider;
$$;

-- Bytes ocupados no Storage pelos arquivos anexados (links não contam).
create or replace function public.storage_used_bytes()
returns bigint
language sql
stable
security invoker
set search_path = ''
as $$
  select coalesce(pg_catalog.sum(a.size), 0)::bigint
    from public.attachments a
   where a.kind = 'file';
$$;

revoke all on function public.ai_usage_month(timestamptz, timestamptz) from public, anon;
revoke all on function public.storage_used_bytes() from public, anon;
grant execute on function public.ai_usage_month(timestamptz, timestamptz) to authenticated, service_role;
grant execute on function public.storage_used_bytes() to authenticated, service_role;
