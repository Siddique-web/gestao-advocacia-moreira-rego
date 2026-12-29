-- Moreira Rêgo Advogado — base partilhada.
-- Cole este ficheiro inteiro no SQL Editor do Supabase e carregue em Run.
-- Pode voltar a correr: não apaga clientes, processos nem contas já criadas.
-- A chave service_role não entra neste ficheiro nem na aplicação.

create extension if not exists pgcrypto;

create table if not exists public.organizations (
  id uuid primary key,
  name text not null
);

insert into public.organizations (id, name)
values ('6f0c9a2e-4b71-4e3a-9c55-1d2e3f4a5b6c', 'Moreira Rêgo Advogado')
on conflict (id) do nothing;

create table if not exists public.staff_roster (
  email text primary key,
  name text not null,
  role text not null check (role in ('administrador', 'advogado', 'estagiario', 'administrativo')),
  phone text
);

insert into public.staff_roster (email, name, role, phone) values
  ('siddiquerego08@gmail.com', 'Administrador', 'administrador', '+258 84 596 1528'),
  ('hmapangane@gmail.com', 'Helton Ernesto Mapangane', 'advogado', '+258 84 574 4457'),
  ('eanesmarimbique990@gmail.com', 'Eanes Noé Marimbique', 'advogado', '+258 86 360 9776'),
  ('crimildofrederico07@gmail.com', 'Crimildo Frederico Manhenguele', 'advogado', '+258 84 249 0577'),
  ('ivanquinopaula@gmail.com', 'Ivan Manuel Quino', 'advogado', '+258 85 285 9301'),
  ('marvellcley325@gmail.com', 'Antonieto Clemente', 'advogado', '+258 84 677 4981'),
  ('moreira.regolu@gmail.com', 'Moreira Rêgo - Administrador', 'administrador', '+258 84 790 0097')
on conflict (email) do update set name = excluded.name, role = excluded.role, phone = excluded.phone;

create table if not exists public.members (
  id uuid primary key references auth.users (id) on delete cascade,
  org_id uuid not null references public.organizations (id),
  name text not null,
  email text not null unique,
  role text not null check (role in ('administrador', 'advogado', 'estagiario', 'administrativo')),
  avatar_url text,
  professional_id text,
  phone text,
  status text not null default 'Ativo' check (status in ('Ativo', 'Inativo')),
  alert_days integer[] default '{5}',
  alert_sound boolean default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.clients (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id),
  type text not null check (type in ('singular', 'coletiva')),
  name text not null,
  nuit text not null,
  phone text,
  email text,
  province text,
  city text,
  neighborhood text,
  address text,
  status text not null default 'Ativo' check (status in ('Ativo', 'Inativo')),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.cases (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id),
  number text not null,
  court text not null,
  judge text,
  area text not null check (area in (
    'Cível', 'Laboral', 'Criminal', 'Comercial/Societário', 'Fiscal/Tributário',
    'Administrativo', 'Família', 'Transgressão', 'Outras'
  )),
  value numeric(14, 2) not null default 0,
  client_id uuid not null references public.clients (id) on delete restrict,
  lawyer_ids text[] not null default '{}',
  status text not null check (status in ('Aberto', 'Em Andamento', 'Suspenso', 'Encerrado')),
  description text,
  client_duty text,
  lawyer_duty text,
  opened_at date not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.case_events (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id),
  case_id uuid not null references public.cases (id) on delete cascade,
  date date not null,
  title text not null,
  description text,
  author_id uuid references public.members (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.tasks (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id),
  title text not null,
  description text,
  priority text not null check (priority in ('Baixa', 'Média', 'Alta', 'Urgente')),
  due_date date,
  assignee_id uuid references public.members (id) on delete set null,
  case_id uuid references public.cases (id) on delete set null,
  client_id uuid references public.clients (id) on delete set null,
  status text not null check (status in ('Novo', 'Em Progresso', 'Concluído')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.calendar_events (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id),
  title text not null,
  type text not null check (type in ('Pronúncia', 'Prazo', 'Custo', 'Audiência', 'Reunião', 'Reação')),
  start_at timestamptz not null,
  end_at timestamptz,
  priority text not null check (priority in ('Baixa', 'Média', 'Alta', 'Urgente')),
  case_id uuid references public.cases (id) on delete set null,
  client_id uuid references public.clients (id) on delete set null,
  assignee_id uuid references public.members (id) on delete set null,
  done boolean not null default false,
  location text,
  notes text,
  alert_days integer,
  alert_on integer[],
  party text check (party is null or party in ('advogado', 'cliente', 'ambos')),
  amount numeric(14, 2),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.documents (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id),
  name text not null,
  category text not null check (category in ('Contratos', 'Petições', 'Procurações', 'Pareceres', 'Comprovativos', 'Outros')),
  client_id uuid references public.clients (id) on delete set null,
  case_id uuid references public.cases (id) on delete set null,
  storage_path text not null,
  mime_type text,
  size bigint not null default 0,
  version integer not null default 1,
  uploaded_by uuid references public.members (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.transactions (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id),
  type text not null check (type in ('receita', 'despesa')),
  description text not null,
  category text not null,
  amount numeric(14, 2) not null,
  date date not null,
  invoice_id uuid,
  case_id uuid references public.cases (id) on delete set null,
  client_id uuid references public.clients (id) on delete set null,
  member_id uuid references public.members (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.invoices (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id),
  number text not null,
  client_id uuid not null references public.clients (id) on delete restrict,
  case_id uuid references public.cases (id) on delete set null,
  description text,
  amount numeric(14, 2) not null,
  issue_date date not null,
  due_date date not null,
  status text not null check (status in ('Pendente de Pagamento', 'Pago', 'Vencido')),
  paid_at date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.activity (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id),
  entity text not null check (entity in (
    'members', 'clients', 'cases', 'caseEvents', 'tasks', 'events',
    'documents', 'transactions', 'invoices', 'provisionMoves'
  )),
  entity_id uuid not null,
  title text not null,
  field text not null default 'estado',
  "from" text,
  "to" text not null,
  author_id uuid references public.members (id) on delete set null,
  at timestamptz not null default now(),
  pushed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.provision_moves (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id),
  client_id uuid not null references public.clients (id) on delete restrict,
  case_id uuid references public.cases (id) on delete set null,
  kind text not null check (kind in ('disponibilizado', 'uso', 'acrescentado', 'reembolso')),
  purpose text check (purpose is null or purpose in ('copias', 'deslocamento', 'outro')),
  amount numeric(14, 2) not null,
  note text,
  date date not null,
  author_id uuid references public.members (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.transactions
  drop constraint if exists transactions_invoice_fk;
alter table public.transactions
  add constraint transactions_invoice_fk foreign key (invoice_id) references public.invoices (id) on delete set null;

create index if not exists members_org_idx on public.members (org_id);
create index if not exists clients_org_idx on public.clients (org_id);
create index if not exists cases_org_idx on public.cases (org_id);
create index if not exists cases_client_idx on public.cases (client_id);
create index if not exists activity_feed_idx on public.activity (org_id, at desc);

-- Quem está ligado e a que escritório pertence. Corre como dono da função para não entrar em ciclo com as regras.
create or replace function public.adv_org()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select org_id from public.members where id = auth.uid() and status = 'Ativo' limit 1
$$;

create or replace function public.adv_role()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select role from public.members where id = auth.uid() and status = 'Ativo' limit 1
$$;

-- Espelha PERMISSIONS em packages/shared/src/rbac.ts. A aplicação esconde botões; esta função é a barreira.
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

create or replace function public.adv_touch()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    if new.id is null then new.id := gen_random_uuid(); end if;
    if new.created_at is null then new.created_at := now(); end if;
    if auth.uid() is not null and tg_table_name <> 'members' then new.org_id := public.adv_org(); end if;
  end if;
  new.updated_at := now();
  return new;
end;
$$;

create or replace function public.adv_guard_member()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is not null then
    if not public.has_perm('team', 'update') then
      new.role := old.role;
      new.status := old.status;
      new.email := old.email;
    end if;
    new.org_id := public.adv_org();
  end if;
  return new;
end;
$$;

create or replace function public.adv_handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  roster public.staff_roster%rowtype;
begin
  select * into roster from public.staff_roster where lower(email) = lower(new.email);
  if not found then return new; end if;
  insert into public.members (id, org_id, name, email, role, phone, status)
  values (
    new.id,
    '6f0c9a2e-4b71-4e3a-9c55-1d2e3f4a5b6c',
    roster.name,
    lower(new.email),
    roster.role,
    roster.phone,
    'Ativo'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

revoke all on function public.adv_touch() from public, anon, authenticated;
revoke all on function public.adv_guard_member() from public, anon, authenticated;
revoke all on function public.adv_handle_new_user() from public, anon, authenticated;
revoke all on function public.adv_org() from public, anon;
revoke all on function public.adv_role() from public, anon;
revoke all on function public.has_perm(text, text) from public, anon;
grant execute on function public.adv_org() to authenticated;
grant execute on function public.adv_role() to authenticated;
grant execute on function public.has_perm(text, text) to authenticated;

drop trigger if exists adv_on_auth_user on auth.users;
create trigger adv_on_auth_user
  after insert on auth.users
  for each row execute function public.adv_handle_new_user();

do $$
declare
  t text;
begin
  foreach t in array array[
    'members', 'clients', 'cases', 'case_events', 'tasks', 'calendar_events',
    'documents', 'transactions', 'invoices', 'activity', 'provision_moves'
  ]
  loop
    execute format('drop trigger if exists adv_touch on public.%I', t);
    execute format('create trigger adv_touch before insert or update on public.%I for each row execute function public.adv_touch()', t);
  end loop;
end $$;

drop trigger if exists adv_guard_member on public.members;
create trigger adv_guard_member
  before update on public.members
  for each row execute function public.adv_guard_member();

alter table public.organizations enable row level security;
alter table public.staff_roster enable row level security;
alter table public.members enable row level security;
alter table public.clients enable row level security;
alter table public.cases enable row level security;
alter table public.case_events enable row level security;
alter table public.tasks enable row level security;
alter table public.calendar_events enable row level security;
alter table public.documents enable row level security;
alter table public.transactions enable row level security;
alter table public.invoices enable row level security;
alter table public.activity enable row level security;
alter table public.provision_moves enable row level security;

grant usage on schema public to authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
revoke all on table public.staff_roster from anon, authenticated;
revoke all on all tables in schema public from anon;

drop policy if exists organizations_read on public.organizations;
create policy organizations_read on public.organizations
  for select to authenticated using (id = public.adv_org());

drop policy if exists members_read on public.members;
create policy members_read on public.members
  for select to authenticated
  using (org_id = public.adv_org() and public.has_perm('team', 'read'));

drop policy if exists members_update on public.members;
create policy members_update on public.members
  for update to authenticated
  using (org_id = public.adv_org() and (id = auth.uid() or public.has_perm('team', 'update')))
  with check (org_id = public.adv_org() and (id = auth.uid() or public.has_perm('team', 'update')));

do $$
declare
  spec record;
begin
  for spec in
    select * from (values
      ('clients', 'clients'),
      ('cases', 'cases'),
      ('case_events', 'cases'),
      ('tasks', 'tasks'),
      ('calendar_events', 'calendar'),
      ('documents', 'documents'),
      ('transactions', 'finance'),
      ('invoices', 'finance'),
      ('provision_moves', 'provision')
    ) as t(tbl, resource)
  loop
    execute format('drop policy if exists %I on public.%I', spec.tbl || '_read', spec.tbl);
    execute format('drop policy if exists %I on public.%I', spec.tbl || '_insert', spec.tbl);
    execute format('drop policy if exists %I on public.%I', spec.tbl || '_update', spec.tbl);
    execute format('drop policy if exists %I on public.%I', spec.tbl || '_delete', spec.tbl);
    execute format(
      'create policy %I on public.%I for select to authenticated using (org_id = public.adv_org() and public.has_perm(%L, %L))',
      spec.tbl || '_read', spec.tbl, spec.resource, 'read');
    execute format(
      'create policy %I on public.%I for insert to authenticated with check (org_id = public.adv_org() and public.has_perm(%L, %L))',
      spec.tbl || '_insert', spec.tbl, spec.resource, 'create');
    execute format(
      'create policy %I on public.%I for update to authenticated using (org_id = public.adv_org() and public.has_perm(%L, %L)) with check (org_id = public.adv_org() and public.has_perm(%L, %L))',
      spec.tbl || '_update', spec.tbl, spec.resource, 'update', spec.resource, 'update');
    execute format(
      'create policy %I on public.%I for delete to authenticated using (org_id = public.adv_org() and public.has_perm(%L, %L))',
      spec.tbl || '_delete', spec.tbl, spec.resource, 'delete');
  end loop;
end $$;

drop policy if exists activity_read on public.activity;
create policy activity_read on public.activity
  for select to authenticated
  using (org_id = public.adv_org() and public.has_perm('dashboard', 'read'));

drop policy if exists activity_insert on public.activity;
create policy activity_insert on public.activity
  for insert to authenticated
  with check (
    org_id = public.adv_org()
    and public.has_perm('dashboard', 'read')
    and (author_id is null or author_id = auth.uid())
  );

-- Histórico só se acrescenta. Não há política de alteração nem de apagar.

insert into storage.buckets (id, name, public)
values ('documents', 'documents', false)
on conflict (id) do update set public = false;

drop policy if exists adv_documents_read on storage.objects;
drop policy if exists adv_documents_insert on storage.objects;
drop policy if exists adv_documents_update on storage.objects;
drop policy if exists adv_documents_delete on storage.objects;

create policy adv_documents_read on storage.objects
  for select to authenticated
  using (
    bucket_id = 'documents'
    and (storage.foldername(name))[1] = public.adv_org()::text
    and public.has_perm('documents', 'read')
  );

create policy adv_documents_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'documents'
    and (storage.foldername(name))[1] = public.adv_org()::text
    and public.has_perm('documents', 'create')
  );

create policy adv_documents_update on storage.objects
  for update to authenticated
  using (
    bucket_id = 'documents'
    and (storage.foldername(name))[1] = public.adv_org()::text
    and public.has_perm('documents', 'update')
  );

create policy adv_documents_delete on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'documents'
    and (storage.foldername(name))[1] = public.adv_org()::text
    and public.has_perm('documents', 'delete')
  );

do $$
declare
  t text;
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    raise exception 'Não encontrei a publicação supabase_realtime. No painel: Database, Publications, e confirme que supabase_realtime existe.';
  end if;
  foreach t in array array[
    'members', 'clients', 'cases', 'case_events', 'tasks', 'calendar_events',
    'documents', 'transactions', 'invoices', 'activity', 'provision_moves'
  ]
  loop
    execute format('alter table public.%I replica identity full', t);
    begin
      execute format('alter publication supabase_realtime add table public.%I', t);
    exception
      when duplicate_object then null;
    end;
  end loop;
end $$;

-- Se as contas já tiverem sido criadas antes deste script, liga-as agora ao perfil.
insert into public.members (id, org_id, name, email, role, phone, status)
select
  u.id,
  '6f0c9a2e-4b71-4e3a-9c55-1d2e3f4a5b6c',
  r.name,
  lower(u.email),
  r.role,
  r.phone,
  'Ativo'
from auth.users u
join public.staff_roster r on lower(r.email) = lower(u.email)
on conflict (id) do nothing;

notify pgrst, 'reload schema';
