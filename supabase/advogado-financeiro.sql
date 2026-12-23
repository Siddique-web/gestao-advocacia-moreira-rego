-- O advogado passa a poder criar faturas e marcar quem pagou.
-- Cole no SQL Editor do Supabase e carregue em Run.
-- Não apaga clientes, processos nem faturas.

create or replace function public.has_perm(resource text, action text)
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  r text := public.adv_role();
begin
  if r is null then return false; end if;
  if r = 'administrador' then return true; end if;
  if r = 'advogado' then
    return (resource = 'dashboard' and action = 'read')
      or (resource = 'clients' and action in ('read', 'create', 'update'))
      or (resource = 'cases' and action in ('read', 'create', 'update'))
      or (resource = 'tasks' and action in ('read', 'create', 'update', 'delete'))
      or (resource = 'calendar' and action in ('read', 'create', 'update', 'delete'))
      or (resource = 'documents' and action in ('read', 'create', 'update', 'delete'))
      or (resource = 'finance' and action in ('read', 'create', 'update'))
      or (resource = 'team' and action = 'read')
      or (resource = 'reports' and action = 'read')
      or (resource = 'provision' and action in ('read', 'create', 'update', 'delete'));
  end if;
  if r = 'estagiario' then
    return (resource = 'dashboard' and action = 'read')
      or (resource = 'clients' and action = 'read')
      or (resource = 'cases' and action = 'read')
      or (resource = 'tasks' and action in ('read', 'create', 'update'))
      or (resource = 'calendar' and action in ('read', 'create', 'update'))
      or (resource = 'documents' and action in ('read', 'create'))
      or (resource = 'team' and action = 'read')
      or (resource = 'provision' and action in ('read', 'create', 'update'));
  end if;
  if r = 'administrativo' then
    return (resource = 'dashboard' and action = 'read')
      or (resource = 'clients' and action in ('read', 'create', 'update'))
      or (resource = 'cases' and action = 'read')
      or (resource = 'tasks' and action in ('read', 'create', 'update'))
      or (resource = 'calendar' and action in ('read', 'create', 'update'))
      or (resource = 'documents' and action in ('read', 'create', 'update', 'delete'))
      or (resource = 'finance' and action in ('read', 'create', 'update'))
      or (resource = 'team' and action = 'read')
      or (resource = 'reports' and action = 'read')
      or (resource = 'provision' and action in ('read', 'create', 'update', 'delete'));
  end if;
  return false;
end;
$$;
