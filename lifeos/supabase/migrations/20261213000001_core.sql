-- LifeOS — núcleo: utilidades, instância (cadastro restrito), perfis, categorias e contas.
-- Idempotente: pode ser executado novamente sem erro.

create schema if not exists lifeos_private;
revoke all on schema lifeos_private from public;
grant usage on schema lifeos_private to authenticated, service_role;

-- Atualiza updated_at automaticamente
create or replace function lifeos_private.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- Aplica o padrão de segurança a uma tabela com coluna user_id:
-- RLS ligado, política "somente o dono", índice por usuário, gatilho de updated_at e permissões.
create or replace function lifeos_private.setup_owned_table(tbl regclass) returns void
language plpgsql set search_path = '' as $$
declare
  rel text := (select c.relname from pg_class c where c.oid = tbl);
  has_updated boolean := exists (
    select 1 from pg_attribute a where a.attrelid = tbl and a.attname = 'updated_at' and not a.attisdropped);
begin
  execute format('alter table %s enable row level security', tbl);
  execute format('drop policy if exists owner_all on %s', tbl);
  execute format(
    'create policy owner_all on %s for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))',
    tbl);
  execute format('create index if not exists %I on %s (user_id)', rel || '_user_idx', tbl);
  if has_updated then
    execute format('drop trigger if exists touch_updated_at on %s', tbl);
    execute format('create trigger touch_updated_at before update on %s for each row execute function lifeos_private.touch_updated_at()', tbl);
  end if;
  execute format('revoke all on %s from anon, public', tbl);
  execute format('grant select, insert, update, delete on %s to authenticated', tbl);
  execute format('grant all on %s to service_role', tbl);
end $$;

-- ---------------------------------------------------------------------
-- Instância: o primeiro usuário vira o dono; depois disso o cadastro
-- fica restrito (somente e-mails liberados pelo dono) até ele abrir.
-- ---------------------------------------------------------------------
create table if not exists lifeos_private.instance (
  id boolean primary key default true check (id),
  owner_id uuid references auth.users (id) on delete set null,
  restrict_signup boolean not null default true
);
insert into lifeos_private.instance (id) values (true) on conflict do nothing;

create table if not exists lifeos_private.allowed_emails (
  email text primary key check (email = lower(email) and length(email) between 3 and 320),
  created_at timestamptz not null default now()
);
revoke all on all tables in schema lifeos_private from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- Perfis
-- ---------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text check (char_length(display_name) <= 80),
  avatar_path text check (char_length(avatar_path) <= 300),
  currency text not null default 'BRL' check (currency ~ '^[A-Z]{3}$'),
  timezone text not null default 'America/Bahia' check (char_length(timezone) <= 64),
  theme text not null default 'system' check (theme in ('light', 'dark', 'system')),
  accent text not null default 'emerald' check (accent in ('emerald', 'blue', 'violet', 'amber', 'rose', 'cyan', 'slate')),
  settings jsonb not null default '{}'::jsonb check (jsonb_typeof(settings) = 'object' and pg_column_size(settings) < 65536),
  onboarded_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.profiles enable row level security;
drop policy if exists profile_select on public.profiles;
create policy profile_select on public.profiles for select to authenticated using (id = (select auth.uid()));
drop policy if exists profile_update on public.profiles;
create policy profile_update on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));
drop trigger if exists touch_updated_at on public.profiles;
create trigger touch_updated_at before update on public.profiles
  for each row execute function lifeos_private.touch_updated_at();
revoke all on public.profiles from anon, public;
grant select, update on public.profiles to authenticated;
grant all on public.profiles to service_role;

-- ---------------------------------------------------------------------
-- Categorias financeiras (padrão + personalizadas)
-- ---------------------------------------------------------------------
create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null check (kind in ('expense', 'income')),
  name text not null check (char_length(btrim(name)) between 1 and 60),
  color text not null default '#64748b' check (color ~ '^#[0-9a-fA-F]{6}$'),
  icon text not null default 'tag' check (char_length(icon) <= 40),
  essential boolean not null default false,
  monthly_budget numeric(14, 2) check (monthly_budget is null or monthly_budget >= 0),
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  unique (user_id, kind, name)
);
select lifeos_private.setup_owned_table('public.categories');

-- ---------------------------------------------------------------------
-- Contas / carteiras (para calcular o saldo)
-- ---------------------------------------------------------------------
create table if not exists public.accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 60),
  type text not null default 'checking' check (type in ('checking', 'savings', 'cash', 'credit_card', 'investment', 'other')),
  initial_balance numeric(14, 2) not null default 0 check (abs(initial_balance) < 1e12),
  include_in_balance boolean not null default true,
  color text not null default '#10b981' check (color ~ '^#[0-9a-fA-F]{6}$'),
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id)
);
select lifeos_private.setup_owned_table('public.accounts');

-- ---------------------------------------------------------------------
-- Cadastro: bloqueio (cadastro restrito) e criação do perfil + padrões
-- ---------------------------------------------------------------------
create or replace function lifeos_private.before_user_insert() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  inst lifeos_private.instance;
begin
  select * into inst from lifeos_private.instance where id;
  if inst.owner_id is not null and inst.restrict_signup
     and not exists (select 1 from lifeos_private.allowed_emails a where a.email = lower(new.email)) then
    raise exception 'LO:signup_closed' using errcode = 'P0001';
  end if;
  return new;
end $$;

create or replace function lifeos_private.after_user_insert() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, nullif(left(coalesce(new.raw_user_meta_data ->> 'display_name', ''), 80), ''))
  on conflict (id) do nothing;

  update lifeos_private.instance set owner_id = new.id where id and owner_id is null;
  delete from lifeos_private.allowed_emails where email = lower(new.email);

  insert into public.categories (user_id, kind, name, color, icon, essential)
  select new.id, c.kind, c.name, c.color, c.icon, c.essential
  from (values
    ('expense', 'Moradia', '#6366f1', 'home', true),
    ('expense', 'Alimentação', '#f59e0b', 'utensils', true),
    ('expense', 'Transporte', '#0ea5e9', 'bus', true),
    ('expense', 'Internet', '#06b6d4', 'wifi', true),
    ('expense', 'Academia', '#22c55e', 'dumbbell', false),
    ('expense', 'Educação', '#8b5cf6', 'graduation-cap', false),
    ('expense', 'Saúde', '#ef4444', 'heart-pulse', true),
    ('expense', 'Lazer', '#ec4899', 'party-popper', false),
    ('expense', 'Assinaturas', '#a855f7', 'repeat', false),
    ('expense', 'Compras pessoais', '#f97316', 'shopping-bag', false),
    ('expense', 'Dívidas', '#dc2626', 'landmark', true),
    ('expense', 'Investimentos', '#10b981', 'trending-up', false),
    ('expense', 'Outras despesas', '#64748b', 'tag', false),
    ('income', 'Salário', '#10b981', 'briefcase', false),
    ('income', 'Comissões', '#14b8a6', 'percent', false),
    ('income', 'Horas extras', '#0ea5e9', 'clock', false),
    ('income', 'Renda extra', '#22c55e', 'sparkles', false),
    ('income', 'Rendimentos', '#84cc16', 'trending-up', false),
    ('income', 'Bonificações', '#eab308', 'gift', false),
    ('income', 'Outras receitas', '#64748b', 'tag', false)
  ) as c (kind, name, color, icon, essential)
  on conflict (user_id, kind, name) do nothing;

  insert into public.accounts (user_id, name, type) values (new.id, 'Conta principal', 'checking');
  return new;
end $$;

drop trigger if exists lifeos_before_user_insert on auth.users;
create trigger lifeos_before_user_insert before insert on auth.users
  for each row execute function lifeos_private.before_user_insert();
drop trigger if exists lifeos_after_user_insert on auth.users;
create trigger lifeos_after_user_insert after insert on auth.users
  for each row execute function lifeos_private.after_user_insert();

-- Informações da instância para a tela de configurações
create or replace function public.instance_info() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'is_owner', i.owner_id = auth.uid(),
    'restrict_signup', i.restrict_signup,
    'allowed_emails', case when i.owner_id = auth.uid()
      then coalesce((select jsonb_agg(a.email order by a.email) from lifeos_private.allowed_emails a), '[]'::jsonb)
      else '[]'::jsonb end)
  from lifeos_private.instance i where i.id;
$$;

create or replace function public.set_signup_restricted(p_restricted boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from lifeos_private.instance where id and owner_id = auth.uid()) then
    raise exception 'LO:not_owner' using errcode = 'P0001';
  end if;
  update lifeos_private.instance set restrict_signup = p_restricted where id;
end $$;

create or replace function public.allow_signup_email(p_email text, p_allow boolean default true) returns void
language plpgsql security definer set search_path = '' as $$
declare
  e text := lower(btrim(p_email));
begin
  if not exists (select 1 from lifeos_private.instance where id and owner_id = auth.uid()) then
    raise exception 'LO:not_owner' using errcode = 'P0001';
  end if;
  if e !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'LO:invalid_email' using errcode = 'P0001';
  end if;
  if p_allow then
    insert into lifeos_private.allowed_emails (email) values (e) on conflict do nothing;
  else
    delete from lifeos_private.allowed_emails where email = e;
  end if;
end $$;

revoke all on function public.instance_info() from public, anon;
revoke all on function public.set_signup_restricted(boolean) from public, anon;
revoke all on function public.allow_signup_email(text, boolean) from public, anon;
grant execute on function public.instance_info() to authenticated;
grant execute on function public.set_signup_restricted(boolean) to authenticated;
grant execute on function public.allow_signup_email(text, boolean) to authenticated;
