-- Notificações da equipa e alarmes fora do site.
-- Cole no SQL Editor do Supabase e carregue em Run.
-- Não apaga clientes, processos, faturas nem documentos.

alter table public.members add column if not exists alert_days integer[] default '{5}';
alter table public.members add column if not exists alert_sound boolean default true;

alter table public.activity drop constraint if exists activity_entity_check;
alter table public.activity add constraint activity_entity_check check (entity in (
  'members', 'clients', 'cases', 'caseEvents', 'tasks', 'events',
  'documents', 'transactions', 'invoices', 'provisionMoves'
));
alter table public.activity add column if not exists pushed_at timestamptz;

create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id),
  member_id uuid not null references public.members (id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.alert_deliveries (
  member_id uuid not null references public.members (id) on delete cascade,
  alert_key text not null,
  day date not null,
  created_at timestamptz not null default now(),
  primary key (member_id, alert_key, day)
);

alter table public.push_subscriptions enable row level security;
alter table public.alert_deliveries enable row level security;
grant select, insert, update, delete on public.push_subscriptions to authenticated;
revoke all on public.alert_deliveries from anon, authenticated;

drop policy if exists push_own_read on public.push_subscriptions;
create policy push_own_read on public.push_subscriptions
  for select to authenticated
  using (member_id = auth.uid() and org_id = public.adv_org());

drop policy if exists push_own_insert on public.push_subscriptions;
create policy push_own_insert on public.push_subscriptions
  for insert to authenticated
  with check (member_id = auth.uid() and org_id = public.adv_org());

drop policy if exists push_own_update on public.push_subscriptions;
create policy push_own_update on public.push_subscriptions
  for update to authenticated
  using (member_id = auth.uid() and org_id = public.adv_org())
  with check (member_id = auth.uid() and org_id = public.adv_org());

drop policy if exists push_own_delete on public.push_subscriptions;
create policy push_own_delete on public.push_subscriptions
  for delete to authenticated
  using (member_id = auth.uid() and org_id = public.adv_org());

drop trigger if exists adv_touch on public.push_subscriptions;
create trigger adv_touch before insert or update on public.push_subscriptions
  for each row execute function public.adv_touch();
