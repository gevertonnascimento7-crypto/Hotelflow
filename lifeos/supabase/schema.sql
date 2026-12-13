-- =====================================================================
-- LifeOS — banco de dados completo (gerado por scripts/bundle-schema.mjs)
-- Como usar: Supabase → SQL Editor → New query → cole TODO este arquivo → Run.
-- No celular, prefira as partes menores em supabase/setup/ (parte-01, 02, ...).
-- É seguro executar novamente: o script é idempotente.
-- =====================================================================

-- >>> 20261213000001_core.sql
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


-- >>> 20261213000002_goals_projects.sql
-- LifeOS — metas de vida, projetos, etapas, histórico de alterações e oportunidades de renda.

create table if not exists public.goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 140),
  area text not null default 'personal'
    check (area in ('financial', 'professional', 'academic', 'physical', 'personal', 'entrepreneurial', 'patrimonial')),
  horizon text not null default '1y' check (horizon in ('30d', '90d', '1y', '3y', '5y', '10y')),
  objective text check (char_length(objective) <= 2000),
  actions text check (char_length(actions) <= 4000),
  unit text not null default '' check (char_length(unit) <= 20),
  start_value numeric(16, 2) not null default 0,
  target_value numeric(16, 2),
  current_value numeric(16, 2) not null default 0,
  start_date date not null default current_date,
  deadline date,
  status text not null default 'active' check (status in ('active', 'paused', 'done', 'dropped')),
  completed_at timestamptz,
  color text not null default '#10b981' check (color ~ '^#[0-9a-fA-F]{6}$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  check (deadline is null or deadline >= start_date)
);
select lifeos_private.setup_owned_table('public.goals');

create table if not exists public.goal_steps (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  goal_id uuid not null,
  title text not null check (char_length(btrim(title)) between 1 and 200),
  done boolean not null default false,
  due_date date,
  position integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (goal_id, user_id) references public.goals (id, user_id) on delete cascade
);
select lifeos_private.setup_owned_table('public.goal_steps');
create index if not exists goal_steps_goal_idx on public.goal_steps (goal_id);

-- Histórico do indicador (valor absoluto após cada atualização)
create table if not exists public.goal_progress (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  goal_id uuid not null,
  date date not null default current_date,
  value numeric(16, 2) not null,
  note text check (char_length(note) <= 500),
  created_at timestamptz not null default now(),
  foreign key (goal_id, user_id) references public.goals (id, user_id) on delete cascade
);
select lifeos_private.setup_owned_table('public.goal_progress');
create index if not exists goal_progress_goal_idx on public.goal_progress (goal_id, date);

create or replace function lifeos_private.goal_progress_apply() returns trigger
language plpgsql set search_path = '' as $$
begin
  update public.goals g
     set current_value = new.value,
         status = case when g.target_value is not null and g.status = 'active' and (
                    (g.target_value >= g.start_value and new.value >= g.target_value) or
                    (g.target_value < g.start_value and new.value <= g.target_value)) then 'done' else g.status end,
         completed_at = case when g.target_value is not null and g.completed_at is null and (
                    (g.target_value >= g.start_value and new.value >= g.target_value) or
                    (g.target_value < g.start_value and new.value <= g.target_value)) then now() else g.completed_at end
   where g.id = new.goal_id and g.user_id = new.user_id;
  return new;
end $$;
drop trigger if exists goal_progress_apply on public.goal_progress;
create trigger goal_progress_apply after insert on public.goal_progress
  for each row execute function lifeos_private.goal_progress_apply();

-- ---------------------------------------------------------------------
-- Projetos
-- ---------------------------------------------------------------------
create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 120),
  description text check (char_length(description) <= 4000),
  category text not null default 'personal'
    check (category in ('game', 'app', 'site', 'content', 'digital_business', 'professional', 'personal', 'other')),
  objective text check (char_length(objective) <= 2000),
  start_date date not null default current_date,
  deadline date,
  budget numeric(14, 2) check (budget is null or budget >= 0),
  status text not null default 'active' check (status in ('planning', 'active', 'paused', 'done', 'cancelled')),
  priority smallint not null default 2 check (priority between 1 and 3),
  color text not null default '#3b82f6' check (color ~ '^#[0-9a-fA-F]{6}$'),
  links jsonb not null default '[]'::jsonb check (jsonb_typeof(links) = 'array' and pg_column_size(links) < 16384),
  goal_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (goal_id, user_id) references public.goals (id, user_id) on delete set null (goal_id)
);
select lifeos_private.setup_owned_table('public.projects');

create table if not exists public.project_stages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  project_id uuid not null,
  name text not null check (char_length(btrim(name)) between 1 and 120),
  due_date date,
  done boolean not null default false,
  position integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (project_id, user_id) references public.projects (id, user_id) on delete cascade
);
select lifeos_private.setup_owned_table('public.project_stages');
create index if not exists project_stages_project_idx on public.project_stages (project_id);

-- Histórico de alterações (escrito por gatilhos; o usuário só lê)
create table if not exists public.activity_log (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  entity text not null check (char_length(entity) <= 40),
  entity_id uuid not null,
  project_id uuid,
  action text not null check (action in ('insert', 'update', 'delete')),
  summary text not null check (char_length(summary) <= 300),
  changes jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
alter table public.activity_log enable row level security;
drop policy if exists owner_read on public.activity_log;
create policy owner_read on public.activity_log for select to authenticated using (user_id = (select auth.uid()));
create index if not exists activity_log_user_idx on public.activity_log (user_id, created_at desc);
create index if not exists activity_log_project_idx on public.activity_log (project_id, created_at desc);
revoke all on public.activity_log from anon, public;
grant select on public.activity_log to authenticated;
grant all on public.activity_log to service_role;

-- Registra mudanças relevantes (sem duplicar conteúdo inteiro)
create or replace function lifeos_private.log_activity() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  rec jsonb;
  old_rec jsonb;
  diff jsonb := '{}'::jsonb;
  k text;
  label text;
  proj uuid;
begin
  -- Exclusões em cascata (ex.: conta excluída) não geram histórico
  if tg_op = 'DELETE' and pg_trigger_depth() > 1 then return old; end if;
  if tg_op = 'DELETE' then rec := to_jsonb(old); else rec := to_jsonb(new); end if;
  if tg_op = 'UPDATE' then
    old_rec := to_jsonb(old);
    for k in select jsonb_object_keys(rec) loop
      if k not in ('updated_at', 'created_at', 'position') and (rec -> k) is distinct from (old_rec -> k) then
        diff := diff || jsonb_build_object(k, jsonb_build_object('de', old_rec -> k, 'para', rec -> k));
      end if;
    end loop;
    if diff = '{}'::jsonb then return new; end if;
  end if;
  label := coalesce(rec ->> 'name', rec ->> 'title', '');
  proj := case when tg_table_name = 'projects' then (rec ->> 'id')::uuid else (rec ->> 'project_id')::uuid end;
  if tg_table_name = 'tasks' and proj is null then
    if tg_op = 'DELETE' then return old; else return new; end if;
  end if;
  insert into public.activity_log (user_id, entity, entity_id, project_id, action, summary, changes)
  values ((rec ->> 'user_id')::uuid, tg_table_name, (rec ->> 'id')::uuid,
          case when tg_op = 'DELETE' and tg_table_name = 'projects' then null else proj end,
          lower(tg_op), left(label, 300), diff);
  if tg_op = 'DELETE' then return old; else return new; end if;
end $$;

drop trigger if exists log_activity on public.projects;
create trigger log_activity after insert or update or delete on public.projects
  for each row execute function lifeos_private.log_activity();
drop trigger if exists log_activity on public.project_stages;
create trigger log_activity after insert or update or delete on public.project_stages
  for each row execute function lifeos_private.log_activity();

-- ---------------------------------------------------------------------
-- Oportunidades de renda (cadastro manual, sem dados inventados)
-- ---------------------------------------------------------------------
create table if not exists public.opportunities (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 140),
  category text not null default 'other' check (category in (
    'freelance', 'entrepreneurship', 'digital_business', 'content', 'app_dev', 'game_dev',
    'services', 'digital_marketing', 'job', 'product_sales', 'other')),
  description text check (char_length(description) <= 4000),
  initial_investment numeric(14, 2) not null default 0 check (initial_investment >= 0),
  monthly_costs numeric(14, 2) not null default 0 check (monthly_costs >= 0),
  expected_monthly_revenue numeric(14, 2) check (expected_monthly_revenue is null or expected_monthly_revenue >= 0),
  hours_per_week numeric(5, 1) not null default 0 check (hours_per_week between 0 and 168),
  difficulty smallint not null default 3 check (difficulty between 1 and 5),
  risk smallint not null default 3 check (risk between 1 and 5),
  growth smallint not null default 3 check (growth between 1 and 5),
  competition smallint not null default 3 check (competition between 1 and 5),
  knowledge_required text check (char_length(knowledge_required) <= 1000),
  payback_months integer check (payback_months is null or payback_months between 0 and 600),
  status text not null default 'idea' check (status in ('idea', 'researching', 'testing', 'active', 'discarded', 'converted')),
  sources text check (char_length(sources) <= 4000),
  links jsonb not null default '[]'::jsonb check (jsonb_typeof(links) = 'array' and pg_column_size(links) < 16384),
  viability jsonb check (viability is null or (jsonb_typeof(viability) = 'object' and pg_column_size(viability) < 8192)),
  project_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (project_id, user_id) references public.projects (id, user_id) on delete set null (project_id)
);
select lifeos_private.setup_owned_table('public.opportunities');


-- >>> 20261213000003_finance.sql
-- LifeOS — finanças: recorrências, lista de desejos, lançamentos, dívidas, patrimônio.

create table if not exists public.recurrences (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null check (kind in ('income', 'expense')),
  description text not null check (char_length(btrim(description)) between 1 and 200),
  amount numeric(14, 2) not null check (amount > 0 and amount < 1e12),
  category_id uuid,
  account_id uuid,
  frequency text not null default 'monthly' check (frequency in ('weekly', 'monthly', 'yearly')),
  interval_count smallint not null default 1 check (interval_count between 1 and 24),
  start_date date not null,
  end_date date,
  is_fixed boolean not null default true,
  active boolean not null default true,
  generated_until date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  check (end_date is null or end_date >= start_date),
  foreign key (category_id, user_id) references public.categories (id, user_id) on delete set null (category_id),
  foreign key (account_id, user_id) references public.accounts (id, user_id) on delete set null (account_id)
);
select lifeos_private.setup_owned_table('public.recurrences');

-- Compras planejadas
create table if not exists public.wishlist_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 140),
  category text check (char_length(category) <= 60),
  priority smallint not null default 2 check (priority between 1 and 3),
  target_price numeric(14, 2) check (target_price is null or target_price >= 0),
  status text not null default 'wanted' check (status in ('wanted', 'planned', 'bought', 'dropped')),
  url text check (url is null or (url ~* '^https?://' and char_length(url) <= 1000)),
  notes text check (char_length(notes) <= 2000),
  goal_id uuid,
  bought_on date,
  bought_price numeric(14, 2) check (bought_price is null or bought_price >= 0),
  store text check (char_length(store) <= 100),
  warranty_until date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (goal_id, user_id) references public.goals (id, user_id) on delete set null (goal_id)
);
select lifeos_private.setup_owned_table('public.wishlist_items');

create table if not exists public.price_records (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  item_id uuid not null,
  store text not null check (char_length(btrim(store)) between 1 and 100),
  price numeric(14, 2) not null check (price >= 0),
  installments smallint not null default 1 check (installments between 1 and 72),
  installment_value numeric(14, 2) check (installment_value is null or installment_value >= 0),
  shipping numeric(14, 2) not null default 0 check (shipping >= 0),
  url text check (url is null or (url ~* '^https?://' and char_length(url) <= 1000)),
  recorded_on date not null default current_date,
  notes text check (char_length(notes) <= 500),
  created_at timestamptz not null default now(),
  foreign key (item_id, user_id) references public.wishlist_items (id, user_id) on delete cascade
);
select lifeos_private.setup_owned_table('public.price_records');
create index if not exists price_records_item_idx on public.price_records (item_id, recorded_on);

-- Lançamentos (receitas, despesas e transferências)
create table if not exists public.transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null check (kind in ('income', 'expense', 'transfer')),
  amount numeric(14, 2) not null check (amount > 0 and amount < 1e12),
  description text not null check (char_length(btrim(description)) between 1 and 200),
  date date not null,
  status text not null default 'paid' check (status in ('paid', 'pending')),
  paid_at date,
  is_fixed boolean not null default false,
  category_id uuid,
  account_id uuid,
  to_account_id uuid,
  recurrence_id uuid,
  installment_group uuid,
  installment_number smallint check (installment_number is null or installment_number between 1 and 480),
  installment_total smallint check (installment_total is null or installment_total between 1 and 480),
  project_id uuid,
  goal_id uuid,
  wishlist_id uuid,
  notes text check (char_length(notes) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  check (kind <> 'transfer' or (account_id is not null and to_account_id is not null and account_id <> to_account_id)),
  check ((installment_number is null) = (installment_total is null) and (installment_number is null or installment_number <= installment_total)),
  foreign key (category_id, user_id) references public.categories (id, user_id) on delete set null (category_id),
  foreign key (account_id, user_id) references public.accounts (id, user_id) on delete set null (account_id),
  foreign key (to_account_id, user_id) references public.accounts (id, user_id) on delete set null (to_account_id),
  foreign key (recurrence_id, user_id) references public.recurrences (id, user_id) on delete set null (recurrence_id),
  foreign key (project_id, user_id) references public.projects (id, user_id) on delete set null (project_id),
  foreign key (goal_id, user_id) references public.goals (id, user_id) on delete set null (goal_id),
  foreign key (wishlist_id, user_id) references public.wishlist_items (id, user_id) on delete set null (wishlist_id)
);
select lifeos_private.setup_owned_table('public.transactions');
create index if not exists transactions_user_date_idx on public.transactions (user_id, date desc);
create index if not exists transactions_project_idx on public.transactions (project_id) where project_id is not null;
create unique index if not exists transactions_recurrence_date_uq on public.transactions (recurrence_id, date)
  where recurrence_id is not null;

-- Pagamento registra a data automaticamente
create or replace function lifeos_private.transaction_paid_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.status = 'paid' and new.paid_at is null then new.paid_at := least(current_date, new.date); end if;
  if new.status = 'pending' then new.paid_at := null; end if;
  if new.kind = 'transfer' then new.category_id := null; end if;
  return new;
end $$;
drop trigger if exists transaction_paid_at on public.transactions;
create trigger transaction_paid_at before insert or update on public.transactions
  for each row execute function lifeos_private.transaction_paid_at();

-- Dívidas
create table if not exists public.debts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 120),
  creditor text check (char_length(creditor) <= 120),
  original_amount numeric(14, 2) check (original_amount is null or original_amount >= 0),
  balance numeric(14, 2) not null check (balance >= 0),
  monthly_rate numeric(6, 3) not null default 0 check (monthly_rate between 0 and 100),
  min_payment numeric(14, 2) check (min_payment is null or min_payment >= 0),
  due_day smallint check (due_day between 1 and 31),
  status text not null default 'active' check (status in ('active', 'paid', 'negotiating')),
  notes text check (char_length(notes) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
select lifeos_private.setup_owned_table('public.debts');

-- Investimentos e bens (patrimônio)
create table if not exists public.assets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 120),
  type text not null default 'outro' check (type in (
    'tesouro', 'cdb', 'lci_lca', 'renda_fixa', 'fundo_imobiliario', 'etf', 'acao', 'cripto',
    'poupanca', 'previdencia', 'imovel', 'veiculo', 'outro')),
  institution text check (char_length(institution) <= 120),
  invested numeric(14, 2) not null default 0 check (invested >= 0),
  current_value numeric(14, 2) not null default 0 check (current_value >= 0),
  liquidity text check (char_length(liquidity) <= 60),
  maturity_date date,
  value_date date not null default current_date,
  notes text check (char_length(notes) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
select lifeos_private.setup_owned_table('public.assets');

-- Evolução patrimonial: uma fotografia por mês (calculada no servidor)
create table if not exists public.net_worth_snapshots (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  month date not null check (extract(day from month) = 1),
  cash numeric(16, 2) not null,
  investments numeric(16, 2) not null,
  debts numeric(16, 2) not null,
  net_worth numeric(16, 2) not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, month)
);
select lifeos_private.setup_owned_table('public.net_worth_snapshots');

-- Data local do usuário (fuso do perfil)
create or replace function lifeos_private.user_today(p_uid uuid) returns date
language sql stable security definer set search_path = '' as $$
  select (now() at time zone coalesce((select p.timezone from public.profiles p
    where p.id = p_uid and (p_uid = auth.uid() or auth.role() = 'service_role' or auth.uid() is null)), 'America/Bahia'))::date;
$$;

-- Gera os lançamentos das recorrências até p_until (sem duplicar)
create or replace function public.generate_recurrences(p_until date default null) returns integer
language plpgsql security invoker set search_path = '' as $$
declare
  r public.recurrences;
  d date;
  n integer;
  total integer := 0;
  lim date := coalesce(p_until, (lifeos_private.user_today(auth.uid()) + interval '45 days')::date);
  ins integer;
begin
  if auth.uid() is null then raise exception 'LO:not_authenticated' using errcode = 'P0001'; end if;
  if lim > lifeos_private.user_today(auth.uid()) + 400 then lim := lifeos_private.user_today(auth.uid()) + 400; end if;
  for r in select * from public.recurrences where user_id = auth.uid() and active loop
    n := 0;
    loop
      d := case r.frequency
        when 'weekly' then r.start_date + (n * 7 * r.interval_count)
        when 'monthly' then (r.start_date + make_interval(months => n * r.interval_count))::date
        else (r.start_date + make_interval(years => n * r.interval_count))::date end;
      exit when d > lim or (r.end_date is not null and d > r.end_date) or n > 2000;
      if r.generated_until is null or d > r.generated_until then
        insert into public.transactions (user_id, kind, amount, description, date, status, is_fixed, category_id, account_id, recurrence_id)
        values (r.user_id, r.kind, r.amount, r.description, d, 'pending', r.is_fixed, r.category_id, r.account_id, r.id)
        on conflict (recurrence_id, date) where recurrence_id is not null do nothing;
        get diagnostics ins = row_count;
        total := total + ins;
      end if;
      n := n + 1;
    end loop;
    update public.recurrences set generated_until = greatest(coalesce(generated_until, lim), lim) where id = r.id;
  end loop;
  return total;
end $$;

-- Saldo atual (contas incluídas no saldo)
create or replace function public.account_balances() returns table (account_id uuid, name text, type text, balance numeric)
language sql stable security invoker set search_path = '' as $$
  select a.id, a.name, a.type,
    a.initial_balance
    + coalesce((select sum(case
        when t.kind = 'income' and t.account_id = a.id then t.amount
        when t.kind = 'expense' and t.account_id = a.id then -t.amount
        when t.kind = 'transfer' and t.account_id = a.id then -t.amount
        when t.kind = 'transfer' and t.to_account_id = a.id then t.amount
        else 0 end)
      from public.transactions t
      where t.user_id = a.user_id and t.status = 'paid' and (t.account_id = a.id or t.to_account_id = a.id)), 0)
  from public.accounts a
  where a.user_id = auth.uid() and not a.archived
  order by a.name;
$$;

-- Registra (ou atualiza) a fotografia patrimonial do mês corrente
create or replace function public.snapshot_net_worth() returns public.net_worth_snapshots
language plpgsql security invoker set search_path = '' as $$
declare
  m date := date_trunc('month', lifeos_private.user_today(auth.uid()))::date;
  v_cash numeric;
  v_inv numeric;
  v_debts numeric;
  result public.net_worth_snapshots;
begin
  if auth.uid() is null then raise exception 'LO:not_authenticated' using errcode = 'P0001'; end if;
  select coalesce(sum(b.balance), 0) into v_cash from public.account_balances() b
    join public.accounts a on a.id = b.account_id where a.include_in_balance;
  select coalesce(sum(current_value), 0) into v_inv from public.assets where user_id = auth.uid();
  select coalesce(sum(balance), 0) into v_debts from public.debts where user_id = auth.uid() and status <> 'paid';
  insert into public.net_worth_snapshots (user_id, month, cash, investments, debts, net_worth)
  values (auth.uid(), m, v_cash, v_inv, v_debts, v_cash + v_inv - v_debts)
  on conflict (user_id, month) do update
    set cash = excluded.cash, investments = excluded.investments, debts = excluded.debts, net_worth = excluded.net_worth
  returning * into result;
  return result;
end $$;

revoke all on function public.generate_recurrences(date) from public, anon;
revoke all on function public.account_balances() from public, anon;
revoke all on function public.snapshot_net_worth() from public, anon;
grant execute on function public.generate_recurrences(date) to authenticated;
grant execute on function public.account_balances() to authenticated;
grant execute on function public.snapshot_net_worth() to authenticated;
revoke all on function lifeos_private.user_today(uuid) from public, anon;
grant execute on function lifeos_private.user_today(uuid) to authenticated, service_role;


-- >>> 20261213000004_productivity.sql
-- LifeOS — produtividade: tarefas, compromissos, hábitos, planos de estudo e registro de tempo.

create table if not exists public.tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 200),
  notes text check (char_length(notes) <= 4000),
  area text not null default 'personal' check (area in ('personal', 'professional', 'financial', 'educational', 'health', 'other')),
  priority smallint not null default 2 check (priority between 1 and 3),
  status text not null default 'todo' check (status in ('todo', 'doing', 'done')),
  due_date date,
  due_time time,
  reminder_at timestamptz,
  done_at timestamptz,
  parent_id uuid,
  project_id uuid,
  stage_id uuid,
  goal_id uuid,
  recurrence text check (recurrence in ('daily', 'weekdays', 'weekly', 'monthly')),
  estimate_min integer check (estimate_min is null or estimate_min between 1 and 1440),
  position integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  check (parent_id is null or parent_id <> id),
  foreign key (parent_id, user_id) references public.tasks (id, user_id) on delete cascade,
  foreign key (project_id, user_id) references public.projects (id, user_id) on delete cascade,
  foreign key (stage_id, user_id) references public.project_stages (id, user_id) on delete set null (stage_id),
  foreign key (goal_id, user_id) references public.goals (id, user_id) on delete set null (goal_id)
);
select lifeos_private.setup_owned_table('public.tasks');
create index if not exists tasks_user_due_idx on public.tasks (user_id, status, due_date);
create index if not exists tasks_project_idx on public.tasks (project_id) where project_id is not null;
create index if not exists tasks_parent_idx on public.tasks (parent_id) where parent_id is not null;

-- Conclusão: registra a data e cria a próxima ocorrência das tarefas recorrentes
create or replace function lifeos_private.task_status_change() returns trigger
language plpgsql set search_path = '' as $$
declare
  next_due date;
begin
  if new.status = 'done' and (tg_op = 'INSERT' or old.status <> 'done') then
    new.done_at := coalesce(new.done_at, now());
  elsif new.status <> 'done' then
    new.done_at := null;
  end if;
  return new;
end $$;
drop trigger if exists task_status_change on public.tasks;
create trigger task_status_change before insert or update on public.tasks
  for each row execute function lifeos_private.task_status_change();

create or replace function lifeos_private.task_spawn_next() returns trigger
language plpgsql set search_path = '' as $$
declare
  base date := coalesce(new.due_date, current_date);
  next_due date;
begin
  if new.recurrence is null or new.status <> 'done' or old.status = 'done' then return new; end if;
  next_due := case new.recurrence
    when 'daily' then base + 1
    when 'weekdays' then base + case extract(isodow from base)::int when 5 then 3 when 6 then 2 else 1 end
    when 'weekly' then base + 7
    else (base + interval '1 month')::date end;
  insert into public.tasks (user_id, title, notes, area, priority, due_date, due_time, project_id, stage_id, goal_id, recurrence, estimate_min)
  values (new.user_id, new.title, new.notes, new.area, new.priority, next_due, new.due_time, new.project_id, new.stage_id, new.goal_id, new.recurrence, new.estimate_min);
  -- a ocorrência concluída deixa de ser recorrente (a próxima assume)
  update public.tasks set recurrence = null where id = new.id;
  return new;
end $$;
drop trigger if exists task_spawn_next on public.tasks;
create trigger task_spawn_next after update of status on public.tasks
  for each row when (new.recurrence is not null and new.status = 'done' and old.status <> 'done')
  execute function lifeos_private.task_spawn_next();

drop trigger if exists log_activity on public.tasks;
create trigger log_activity after insert or update or delete on public.tasks
  for each row execute function lifeos_private.log_activity();

-- Compromissos (agenda)
create table if not exists public.events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 200),
  start_at timestamptz not null,
  end_at timestamptz,
  all_day boolean not null default false,
  location text check (char_length(location) <= 200),
  area text not null default 'personal' check (area in ('personal', 'professional', 'financial', 'educational', 'health', 'other')),
  notes text check (char_length(notes) <= 4000),
  reminder_min integer check (reminder_min is null or reminder_min between 0 and 20160),
  recurrence text check (recurrence in ('daily', 'weekly', 'monthly', 'yearly')),
  recurrence_until date,
  project_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (end_at is null or end_at >= start_at),
  foreign key (project_id, user_id) references public.projects (id, user_id) on delete set null (project_id)
);
select lifeos_private.setup_owned_table('public.events');
create index if not exists events_user_start_idx on public.events (user_id, start_at);

-- Hábitos
create table if not exists public.habits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 80),
  icon text not null default 'check' check (char_length(icon) <= 40),
  color text not null default '#10b981' check (color ~ '^#[0-9a-fA-F]{6}$'),
  target_count integer not null default 1 check (target_count between 1 and 100000),
  unit text check (char_length(unit) <= 20),
  -- dias da semana em que o hábito é esperado (0 = domingo ... 6 = sábado)
  days smallint[] not null default '{0,1,2,3,4,5,6}' check (days <@ '{0,1,2,3,4,5,6}'::smallint[] and cardinality(days) between 1 and 7),
  weekly_target smallint check (weekly_target is null or weekly_target between 1 and 7),
  reminder_time time,
  goal_id uuid,
  archived boolean not null default false,
  position integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (goal_id, user_id) references public.goals (id, user_id) on delete set null (goal_id)
);
select lifeos_private.setup_owned_table('public.habits');

create table if not exists public.habit_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  habit_id uuid not null,
  date date not null,
  count integer not null default 1 check (count between 0 and 100000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (habit_id, date),
  foreign key (habit_id, user_id) references public.habits (id, user_id) on delete cascade
);
select lifeos_private.setup_owned_table('public.habit_logs');
create index if not exists habit_logs_user_date_idx on public.habit_logs (user_id, date);

-- Planos de estudo (qualquer assunto)
create table if not exists public.study_plans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  subject text not null check (char_length(btrim(subject)) between 1 and 120),
  category text not null default 'other' check (category in (
    'finance', 'entrepreneurship', 'programming', 'communication', 'administration', 'ai',
    'marketing', 'personal_dev', 'language', 'hospitality', 'other')),
  goal text check (char_length(goal) <= 2000),
  target_date date,
  weekly_minutes_target integer check (weekly_minutes_target is null or weekly_minutes_target between 1 and 10080),
  status text not null default 'active' check (status in ('active', 'paused', 'done')),
  notes text check (char_length(notes) <= 8000),
  goal_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (goal_id, user_id) references public.goals (id, user_id) on delete set null (goal_id)
);
select lifeos_private.setup_owned_table('public.study_plans');

create table if not exists public.study_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  plan_id uuid not null,
  title text not null check (char_length(btrim(title)) between 1 and 200),
  kind text not null default 'topic' check (kind in ('topic', 'material', 'exercise', 'link')),
  url text check (url is null or (url ~* '^https?://' and char_length(url) <= 1000)),
  notes text check (char_length(notes) <= 4000),
  done boolean not null default false,
  position integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (plan_id, user_id) references public.study_plans (id, user_id) on delete cascade
);
select lifeos_private.setup_owned_table('public.study_items');

-- Registro de tempo (cronômetro, Pomodoro, manual)
create table if not exists public.time_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  label text not null check (char_length(btrim(label)) between 1 and 200),
  kind text not null default 'timer' check (kind in ('timer', 'pomodoro', 'manual')),
  started_at timestamptz not null,
  ended_at timestamptz not null,
  duration_sec integer not null check (duration_sec between 0 and 86400),
  task_id uuid,
  project_id uuid,
  study_plan_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ended_at >= started_at),
  foreign key (task_id, user_id) references public.tasks (id, user_id) on delete set null (task_id),
  foreign key (project_id, user_id) references public.projects (id, user_id) on delete set null (project_id),
  foreign key (study_plan_id, user_id) references public.study_plans (id, user_id) on delete set null (study_plan_id)
);
select lifeos_private.setup_owned_table('public.time_entries');
create index if not exists time_entries_user_start_idx on public.time_entries (user_id, started_at desc);


-- >>> 20261213000005_career_health.sql
-- LifeOS — carreira (trabalho, ponto, currículo, candidaturas) e saúde (corpo, treinos, alimentação).

create table if not exists public.jobs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  company text not null check (char_length(btrim(company)) between 1 and 120),
  role text not null check (char_length(btrim(role)) between 1 and 120),
  salary numeric(14, 2) check (salary is null or salary >= 0),
  start_date date,
  end_date date,
  is_current boolean not null default true,
  schedule_type text not null default '6x1' check (schedule_type in ('5x2', '6x1', '12x36', 'custom')),
  work_days smallint[] not null default '{1,2,3,4,5,6}' check (work_days <@ '{0,1,2,3,4,5,6}'::smallint[]),
  cycle_start date,
  start_time time,
  end_time time,
  break_min integer not null default 60 check (break_min between 0 and 600),
  daily_hours numeric(4, 2) not null default 7.33 check (daily_hours between 0 and 24),
  monthly_hours numeric(5, 1) not null default 220 check (monthly_hours between 1 and 744),
  overtime_pct numeric(5, 1) not null default 50 check (overtime_pct between 0 and 400),
  holiday_pct numeric(5, 1) not null default 100 check (holiday_pct between 0 and 400),
  night_pct numeric(5, 1) not null default 20 check (night_pct between 0 and 400),
  night_start time not null default '22:00',
  night_end time not null default '05:00',
  benefits jsonb not null default '[]'::jsonb check (jsonb_typeof(benefits) = 'array' and pg_column_size(benefits) < 8192),
  notes text check (char_length(notes) <= 4000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id)
);
select lifeos_private.setup_owned_table('public.jobs');

create table if not exists public.salary_history (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  job_id uuid,
  date date not null,
  amount numeric(14, 2) not null check (amount >= 0),
  note text check (char_length(note) <= 300),
  created_at timestamptz not null default now(),
  foreign key (job_id, user_id) references public.jobs (id, user_id) on delete cascade
);
select lifeos_private.setup_owned_table('public.salary_history');

-- Registro de ponto / folgas / férias
create table if not exists public.work_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  job_id uuid not null,
  date date not null,
  kind text not null default 'work' check (kind in ('work', 'day_off', 'vacation', 'holiday', 'holiday_work', 'sick', 'absence', 'comp_off')),
  clock_in time,
  clock_out time,
  break_min integer not null default 0 check (break_min between 0 and 600),
  note text check (char_length(note) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, job_id, date),
  foreign key (job_id, user_id) references public.jobs (id, user_id) on delete cascade
);
select lifeos_private.setup_owned_table('public.work_logs');

create table if not exists public.experiences (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  company text not null check (char_length(btrim(company)) between 1 and 120),
  role text not null check (char_length(btrim(role)) between 1 and 120),
  location text check (char_length(location) <= 120),
  start_date date,
  end_date date,
  is_current boolean not null default false,
  description text check (char_length(description) <= 4000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
select lifeos_private.setup_owned_table('public.experiences');

create table if not exists public.skills (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 80),
  category text not null default 'technical' check (category in ('technical', 'soft', 'language', 'tool')),
  level smallint not null default 2 check (level between 1 and 5),
  target_level smallint check (target_level between 1 and 5),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
select lifeos_private.setup_owned_table('public.skills');

create table if not exists public.certificates (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 160),
  issuer text check (char_length(issuer) <= 120),
  issued_on date,
  expires_on date,
  hours numeric(6, 1) check (hours is null or hours >= 0),
  url text check (url is null or (url ~* '^https?://' and char_length(url) <= 1000)),
  file_path text check (char_length(file_path) <= 300),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
select lifeos_private.setup_owned_table('public.certificates');

create table if not exists public.resume_profile (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  full_name text check (char_length(full_name) <= 120),
  headline text check (char_length(headline) <= 160),
  email text check (char_length(email) <= 200),
  phone text check (char_length(phone) <= 40),
  city text check (char_length(city) <= 120),
  summary text check (char_length(summary) <= 3000),
  education jsonb not null default '[]'::jsonb check (jsonb_typeof(education) = 'array' and pg_column_size(education) < 16384),
  languages jsonb not null default '[]'::jsonb check (jsonb_typeof(languages) = 'array' and pg_column_size(languages) < 8192),
  links jsonb not null default '[]'::jsonb check (jsonb_typeof(links) = 'array' and pg_column_size(links) < 8192),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
select lifeos_private.setup_owned_table('public.resume_profile');

create table if not exists public.applications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  company text not null check (char_length(btrim(company)) between 1 and 120),
  role text not null check (char_length(btrim(role)) between 1 and 120),
  status text not null default 'applied' check (status in ('saved', 'applied', 'interview', 'test', 'offer', 'accepted', 'rejected', 'withdrawn')),
  applied_on date,
  link text check (link is null or (link ~* '^https?://' and char_length(link) <= 1000)),
  salary_offer numeric(14, 2) check (salary_offer is null or salary_offer >= 0),
  benefits_value numeric(14, 2) check (benefits_value is null or benefits_value >= 0),
  commute_min integer check (commute_min is null or commute_min between 0 and 600),
  weekly_hours numeric(5, 1) check (weekly_hours is null or weekly_hours between 0 and 168),
  work_model text check (work_model in ('onsite', 'hybrid', 'remote')),
  next_step text check (char_length(next_step) <= 300),
  next_step_date date,
  notes text check (char_length(notes) <= 4000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
select lifeos_private.setup_owned_table('public.applications');

create table if not exists public.interview_answers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  question_key text not null check (char_length(question_key) <= 80),
  question text not null check (char_length(question) <= 500),
  answer text not null check (char_length(answer) <= 6000),
  self_rating smallint check (self_rating between 1 and 5),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
select lifeos_private.setup_owned_table('public.interview_answers');

-- ---------------------------------------------------------------------
-- Saúde
-- ---------------------------------------------------------------------
create table if not exists public.health_profile (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  birth_date date,
  sex text check (sex in ('male', 'female')),
  height_cm numeric(5, 1) check (height_cm is null or height_cm between 50 and 260),
  goal text check (goal in ('lose_fat', 'gain_muscle', 'maintain', 'conditioning')),
  activity_level text check (activity_level in ('sedentary', 'light', 'moderate', 'active', 'very_active')),
  training_days_week smallint check (training_days_week between 0 and 7),
  physical_job boolean not null default false,
  kcal_target integer check (kcal_target is null or kcal_target between 500 and 10000),
  protein_target integer check (protein_target is null or protein_target between 0 and 1000),
  carbs_target integer check (carbs_target is null or carbs_target between 0 and 2000),
  fat_target integer check (fat_target is null or fat_target between 0 and 1000),
  water_target_ml integer check (water_target_ml is null or water_target_ml between 0 and 10000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
select lifeos_private.setup_owned_table('public.health_profile');

create table if not exists public.body_measurements (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  date date not null default current_date,
  weight_kg numeric(5, 2) check (weight_kg is null or weight_kg between 20 and 400),
  body_fat_pct numeric(4, 1) check (body_fat_pct is null or body_fat_pct between 2 and 70),
  waist_cm numeric(5, 1) check (waist_cm is null or waist_cm between 20 and 300),
  chest_cm numeric(5, 1) check (chest_cm is null or chest_cm between 20 and 300),
  hip_cm numeric(5, 1) check (hip_cm is null or hip_cm between 20 and 300),
  arm_cm numeric(5, 1) check (arm_cm is null or arm_cm between 10 and 100),
  thigh_cm numeric(5, 1) check (thigh_cm is null or thigh_cm between 10 and 150),
  notes text check (char_length(notes) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
select lifeos_private.setup_owned_table('public.body_measurements');
create index if not exists body_measurements_date_idx on public.body_measurements (user_id, date);

create table if not exists public.progress_photos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  date date not null default current_date,
  path text not null check (char_length(path) <= 300),
  pose text check (pose in ('front', 'side', 'back', 'other')),
  note text check (char_length(note) <= 500),
  created_at timestamptz not null default now()
);
select lifeos_private.setup_owned_table('public.progress_photos');

create table if not exists public.exercises (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 100),
  muscle_group text not null default 'other' check (muscle_group in (
    'chest', 'back', 'shoulders', 'biceps', 'triceps', 'legs', 'glutes', 'calves', 'core', 'full_body', 'cardio', 'other')),
  equipment text check (char_length(equipment) <= 60),
  notes text check (char_length(notes) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  unique (user_id, name)
);
select lifeos_private.setup_owned_table('public.exercises');

create table if not exists public.workout_plans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 80),
  description text check (char_length(description) <= 1000),
  days smallint[] not null default '{}' check (days <@ '{0,1,2,3,4,5,6}'::smallint[]),
  active boolean not null default true,
  position integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id)
);
select lifeos_private.setup_owned_table('public.workout_plans');

create table if not exists public.workout_plan_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  plan_id uuid not null,
  exercise_id uuid not null,
  sets smallint not null default 3 check (sets between 1 and 20),
  reps text not null default '10' check (char_length(reps) <= 20),
  load_kg numeric(6, 2) check (load_kg is null or load_kg between 0 and 1000),
  rest_sec integer not null default 90 check (rest_sec between 0 and 1800),
  notes text check (char_length(notes) <= 500),
  position integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (plan_id, user_id) references public.workout_plans (id, user_id) on delete cascade,
  foreign key (exercise_id, user_id) references public.exercises (id, user_id) on delete cascade
);
select lifeos_private.setup_owned_table('public.workout_plan_items');

create table if not exists public.workout_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  plan_id uuid,
  name text not null check (char_length(btrim(name)) between 1 and 80),
  date date not null default current_date,
  started_at timestamptz,
  ended_at timestamptz,
  rpe smallint check (rpe between 1 and 10),
  notes text check (char_length(notes) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (plan_id, user_id) references public.workout_plans (id, user_id) on delete set null (plan_id)
);
select lifeos_private.setup_owned_table('public.workout_sessions');
create index if not exists workout_sessions_date_idx on public.workout_sessions (user_id, date);

create table if not exists public.workout_sets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  session_id uuid not null,
  exercise_id uuid not null,
  set_number smallint not null check (set_number between 1 and 50),
  reps smallint not null check (reps between 0 and 1000),
  load_kg numeric(6, 2) not null default 0 check (load_kg between 0 and 1000),
  rpe smallint check (rpe between 1 and 10),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (session_id, user_id) references public.workout_sessions (id, user_id) on delete cascade,
  foreign key (exercise_id, user_id) references public.exercises (id, user_id) on delete cascade
);
select lifeos_private.setup_owned_table('public.workout_sets');
create index if not exists workout_sets_session_idx on public.workout_sets (session_id);
create index if not exists workout_sets_exercise_idx on public.workout_sets (exercise_id);

create table if not exists public.foods (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 120),
  portion_g numeric(7, 1) not null default 100 check (portion_g > 0 and portion_g <= 5000),
  portion_label text check (char_length(portion_label) <= 40),
  kcal numeric(7, 1) not null check (kcal between 0 and 10000),
  protein numeric(6, 1) not null default 0 check (protein between 0 and 1000),
  carbs numeric(6, 1) not null default 0 check (carbs between 0 and 1000),
  fat numeric(6, 1) not null default 0 check (fat between 0 and 1000),
  source text not null default 'user' check (source in ('user', 'reference', 'label')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  unique (user_id, name)
);
select lifeos_private.setup_owned_table('public.foods');

create table if not exists public.meals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  date date not null default current_date,
  meal_type text not null default 'lunch' check (meal_type in ('breakfast', 'morning_snack', 'lunch', 'afternoon_snack', 'dinner', 'supper', 'other')),
  food_id uuid,
  name text not null check (char_length(btrim(name)) between 1 and 160),
  quantity_g numeric(7, 1) check (quantity_g is null or (quantity_g > 0 and quantity_g <= 10000)),
  kcal numeric(7, 1) not null default 0 check (kcal between 0 and 20000),
  protein numeric(6, 1) not null default 0 check (protein between 0 and 2000),
  carbs numeric(6, 1) not null default 0 check (carbs between 0 and 2000),
  fat numeric(6, 1) not null default 0 check (fat between 0 and 2000),
  source text not null default 'user' check (source in ('user', 'reference', 'label', 'estimate')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (food_id, user_id) references public.foods (id, user_id) on delete set null (food_id)
);
select lifeos_private.setup_owned_table('public.meals');
create index if not exists meals_date_idx on public.meals (user_id, date);

create table if not exists public.water_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  date date not null default current_date,
  ml integer not null check (ml between 1 and 5000),
  created_at timestamptz not null default now()
);
select lifeos_private.setup_owned_table('public.water_logs');
create index if not exists water_logs_date_idx on public.water_logs (user_id, date);


-- >>> 20261213000006_learning_knowledge.sql
-- LifeOS — idiomas (progresso, flashcards, erros) e segundo cérebro (notas, pastas, arquivos, prompts).

create table if not exists public.lesson_progress (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  language text not null check (language in ('en', 'es')),
  lesson_key text not null check (char_length(lesson_key) <= 80),
  best_score smallint not null default 0 check (best_score between 0 and 100),
  last_score smallint not null default 0 check (last_score between 0 and 100),
  attempts integer not null default 1 check (attempts >= 0),
  completed_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, language, lesson_key)
);
select lifeos_private.setup_owned_table('public.lesson_progress');

-- Flashcards com revisão espaçada (SM-2 simplificado)
create table if not exists public.flashcards (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  deck text not null default 'Geral' check (char_length(btrim(deck)) between 1 and 60),
  language text check (language in ('en', 'es', 'pt')),
  front text not null check (char_length(btrim(front)) between 1 and 500),
  back text not null check (char_length(btrim(back)) between 1 and 1000),
  example text check (char_length(example) <= 1000),
  ease numeric(4, 2) not null default 2.5 check (ease between 1.3 and 5),
  interval_days integer not null default 0 check (interval_days between 0 and 36500),
  repetitions integer not null default 0 check (repetitions >= 0),
  lapses integer not null default 0 check (lapses >= 0),
  due_date date not null default current_date,
  last_reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, deck, front)
);
select lifeos_private.setup_owned_table('public.flashcards');
create index if not exists flashcards_due_idx on public.flashcards (user_id, due_date);

create table if not exists public.language_mistakes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  language text not null check (language in ('en', 'es')),
  context text check (char_length(context) <= 120),
  prompt text not null check (char_length(prompt) <= 500),
  expected text not null check (char_length(expected) <= 500),
  answer text check (char_length(answer) <= 500),
  explanation text check (char_length(explanation) <= 1000),
  reviewed boolean not null default false,
  created_at timestamptz not null default now()
);
select lifeos_private.setup_owned_table('public.language_mistakes');

-- ---------------------------------------------------------------------
-- Segundo cérebro
-- ---------------------------------------------------------------------
create table if not exists public.folders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 80),
  parent_id uuid,
  color text not null default '#64748b' check (color ~ '^#[0-9a-fA-F]{6}$'),
  position integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  check (parent_id is null or parent_id <> id),
  foreign key (parent_id, user_id) references public.folders (id, user_id) on delete cascade
);
select lifeos_private.setup_owned_table('public.folders');

create table if not exists public.notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null default '' check (char_length(title) <= 200),
  content text not null default '' check (char_length(content) <= 200000),
  kind text not null default 'note' check (kind in (
    'note', 'idea', 'knowledge', 'link', 'book', 'summary', 'learning', 'reference', 'future_project', 'procedure')),
  folder_id uuid,
  tags text[] not null default '{}' check (cardinality(tags) <= 30),
  favorite boolean not null default false,
  pinned boolean not null default false,
  archived boolean not null default false,
  url text check (url is null or (url ~* '^https?://' and char_length(url) <= 1000)),
  project_id uuid,
  search tsvector,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (folder_id, user_id) references public.folders (id, user_id) on delete set null (folder_id),
  foreign key (project_id, user_id) references public.projects (id, user_id) on delete set null (project_id)
);
select lifeos_private.setup_owned_table('public.notes');
create index if not exists notes_search_idx on public.notes using gin (search);
create index if not exists notes_tags_idx on public.notes using gin (tags);
create index if not exists notes_user_updated_idx on public.notes (user_id, updated_at desc);

create or replace function lifeos_private.notes_search_vector() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.tags := coalesce((select array_agg(distinct lower(btrim(t))) from unnest(new.tags) t where btrim(t) <> ''), '{}');
  new.search :=
    setweight(to_tsvector('pg_catalog.portuguese', coalesce(new.title, '')), 'A') ||
    setweight(to_tsvector('pg_catalog.simple', array_to_string(new.tags, ' ')), 'A') ||
    setweight(to_tsvector('pg_catalog.portuguese', left(coalesce(new.content, ''), 100000)), 'B');
  return new;
end $$;
drop trigger if exists notes_search_vector on public.notes;
create trigger notes_search_vector before insert or update of title, content, tags on public.notes
  for each row execute function lifeos_private.notes_search_vector();

-- Histórico de edição (guarda a versão anterior; mantém as 50 mais recentes)
create table if not exists public.note_versions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  note_id uuid not null,
  title text not null,
  content text not null,
  created_at timestamptz not null default now(),
  foreign key (note_id, user_id) references public.notes (id, user_id) on delete cascade
);
alter table public.note_versions enable row level security;
drop policy if exists owner_read on public.note_versions;
create policy owner_read on public.note_versions for select to authenticated using (user_id = (select auth.uid()));
create index if not exists note_versions_note_idx on public.note_versions (note_id, created_at desc);
revoke all on public.note_versions from anon, public;
grant select on public.note_versions to authenticated;
grant all on public.note_versions to service_role;

create or replace function lifeos_private.note_keep_version() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (old.title, old.content) is distinct from (new.title, new.content) and (old.title <> '' or old.content <> '') then
    -- agrupa edições seguidas: só guarda nova versão se a última tiver mais de 5 minutos
    if not exists (select 1 from public.note_versions v where v.note_id = old.id and v.created_at > now() - interval '5 minutes') then
      insert into public.note_versions (user_id, note_id, title, content) values (old.user_id, old.id, old.title, old.content);
      delete from public.note_versions v where v.note_id = old.id and v.id not in (
        select v2.id from public.note_versions v2 where v2.note_id = old.id order by v2.created_at desc limit 50);
    end if;
  end if;
  return new;
end $$;
drop trigger if exists note_keep_version on public.notes;
create trigger note_keep_version after update of title, content on public.notes
  for each row execute function lifeos_private.note_keep_version();

-- Conexões entre anotações
create table if not exists public.note_links (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  from_note_id uuid not null,
  to_note_id uuid not null,
  created_at timestamptz not null default now(),
  unique (from_note_id, to_note_id),
  check (from_note_id <> to_note_id),
  foreign key (from_note_id, user_id) references public.notes (id, user_id) on delete cascade,
  foreign key (to_note_id, user_id) references public.notes (id, user_id) on delete cascade
);
select lifeos_private.setup_owned_table('public.note_links');

-- Arquivos (armazenados no bucket privado lifeos-files, pasta = id do usuário)
create table if not exists public.files (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 200),
  path text not null unique check (char_length(path) <= 300),
  mime text not null check (char_length(mime) <= 120),
  size_bytes integer not null check (size_bytes between 0 and 10485760),
  note_id uuid,
  project_id uuid,
  created_at timestamptz not null default now(),
  check (split_part(path, '/', 1) = user_id::text),
  foreign key (note_id, user_id) references public.notes (id, user_id) on delete set null (note_id),
  foreign key (project_id, user_id) references public.projects (id, user_id) on delete set null (project_id)
);
select lifeos_private.setup_owned_table('public.files');

-- Central de prompts com versões
create table if not exists public.prompts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 160),
  content text not null check (char_length(content) between 1 and 50000),
  category text check (char_length(category) <= 60),
  tags text[] not null default '{}' check (cardinality(tags) <= 20),
  favorite boolean not null default false,
  project_id uuid,
  version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (project_id, user_id) references public.projects (id, user_id) on delete set null (project_id)
);
select lifeos_private.setup_owned_table('public.prompts');

create table if not exists public.prompt_versions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  prompt_id uuid not null,
  version integer not null,
  title text not null,
  content text not null,
  created_at timestamptz not null default now(),
  unique (prompt_id, version),
  foreign key (prompt_id, user_id) references public.prompts (id, user_id) on delete cascade
);
alter table public.prompt_versions enable row level security;
drop policy if exists owner_read on public.prompt_versions;
create policy owner_read on public.prompt_versions for select to authenticated using (user_id = (select auth.uid()));
create index if not exists prompt_versions_prompt_idx on public.prompt_versions (prompt_id, version desc);
revoke all on public.prompt_versions from anon, public;
grant select on public.prompt_versions to authenticated;
grant all on public.prompt_versions to service_role;

create or replace function lifeos_private.prompt_versioning() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.content is distinct from old.content then
    insert into public.prompt_versions (user_id, prompt_id, version, title, content)
    values (old.user_id, old.id, old.version, old.title, old.content)
    on conflict (prompt_id, version) do nothing;
    new.version := old.version + 1;
  else
    new.version := old.version;
  end if;
  return new;
end $$;
drop trigger if exists prompt_versioning on public.prompts;
create trigger prompt_versioning before update on public.prompts
  for each row execute function lifeos_private.prompt_versioning();


-- >>> 20261213000007_notifications_storage.sql
-- LifeOS — notificações, Web Push, arquivos privados, pesquisa global e exclusão de conta.

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null check (char_length(kind) <= 30),
  title text not null check (char_length(title) <= 160),
  body text not null default '' check (char_length(body) <= 500),
  link text check (link is null or (link ~ '^/' and char_length(link) <= 300)),
  due_at timestamptz,
  read_at timestamptz,
  pushed_at timestamptz,
  dedupe_key text check (char_length(dedupe_key) <= 200),
  created_at timestamptz not null default now(),
  unique (user_id, dedupe_key)
);
select lifeos_private.setup_owned_table('public.notifications');
create index if not exists notifications_user_created_idx on public.notifications (user_id, created_at desc);
create index if not exists notifications_push_idx on public.notifications (created_at) where pushed_at is null;

create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  endpoint text not null unique check (endpoint ~ '^https://' and char_length(endpoint) <= 1000),
  p256dh text not null check (char_length(p256dh) <= 200),
  auth text not null check (char_length(auth) <= 100),
  user_agent text check (char_length(user_agent) <= 300),
  created_at timestamptz not null default now()
);
select lifeos_private.setup_owned_table('public.push_subscriptions');

create or replace function lifeos_private.brl(v numeric) returns text
language sql immutable set search_path = '' as $$
  select 'R$ ' || replace(replace(replace(to_char(v, 'FM999,999,999,990.00'), ',', '#'), '.', ','), '#', '.');
$$;

-- Gera as notificações internas de um usuário (sem duplicar: dedupe_key único)
create or replace function lifeos_private.build_notifications(p_uid uuid) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  tz text;
  prefs jsonb;
  today date;
  local_now timestamp;
  dow int;
  total int := 0;
  c int;
  pending_habits int;
  plan_names text;
  job record;
  cards int;
begin
  select coalesce(p.timezone, 'America/Bahia'), coalesce(p.settings -> 'notifications', '{}'::jsonb)
    into tz, prefs from public.profiles p where p.id = p_uid;
  if not found then return 0; end if;
  if coalesce((prefs ->> 'all_enabled')::boolean, true) = false then return 0; end if;
  local_now := now() at time zone tz;
  today := local_now::date;
  dow := extract(dow from today)::int;

  -- Contas a vencer e atrasadas
  if coalesce((prefs -> 'bills' ->> 'enabled')::boolean, true) then
    insert into public.notifications (user_id, kind, title, body, link, due_at, dedupe_key)
    select p_uid, 'bill',
      case when t.date < today then 'Conta atrasada' when t.date = today then 'Conta vence hoje' else 'Conta a vencer' end,
      left(t.description, 120) || ' · ' || lifeos_private.brl(t.amount) || ' · ' || to_char(t.date, 'DD/MM/YYYY'),
      '/financas/contas', (t.date::timestamp at time zone tz),
      'bill:' || t.id || ':' || t.date || ':' || case when t.date < today then 'late' when t.date = today then 'today' else 'soon' end
    from public.transactions t
    where t.user_id = p_uid and t.kind = 'expense' and t.status = 'pending'
      and t.date between today - 60 and today + least(greatest(coalesce((prefs -> 'bills' ->> 'days_before')::int, 3), 0), 30)
    on conflict (user_id, dedupe_key) do nothing;
    get diagnostics c = row_count; total := total + c;
  end if;

  -- Tarefas do dia e atrasadas
  if coalesce((prefs -> 'tasks' ->> 'enabled')::boolean, true) then
    insert into public.notifications (user_id, kind, title, body, link, due_at, dedupe_key)
    select p_uid, 'task', case when t.due_date < today then 'Tarefa atrasada' else 'Tarefa para hoje' end,
      left(t.title, 160), '/meu-dia', (t.due_date::timestamp at time zone tz), 'task:' || t.id || ':' || t.due_date
    from public.tasks t
    where t.user_id = p_uid and t.status <> 'done' and t.parent_id is null and t.due_date between today - 30 and today
    on conflict (user_id, dedupe_key) do nothing;
    get diagnostics c = row_count; total := total + c;
  end if;

  -- Compromissos de hoje (inclui recorrentes)
  if coalesce((prefs -> 'events' ->> 'enabled')::boolean, true) then
    insert into public.notifications (user_id, kind, title, body, link, due_at, dedupe_key)
    select p_uid, 'event', 'Compromisso hoje',
      left(e.title, 120) || case when e.all_day then ' · dia todo' else ' · ' || to_char(e.start_at at time zone tz, 'HH24:MI') end,
      '/agenda', ((today + (e.start_at at time zone tz)::time) at time zone tz), 'event:' || e.id || ':' || today
    from public.events e
    where e.user_id = p_uid
      and (e.start_at at time zone tz)::date <= today
      and (e.recurrence_until is null or e.recurrence_until >= today)
      and (
        ((e.start_at at time zone tz)::date = today)
        or e.recurrence = 'daily'
        or (e.recurrence = 'weekly' and extract(dow from (e.start_at at time zone tz)) = dow)
        or (e.recurrence = 'monthly' and extract(day from (e.start_at at time zone tz)) = extract(day from today))
        or (e.recurrence = 'yearly' and to_char(e.start_at at time zone tz, 'MM-DD') = to_char(today, 'MM-DD')))
    on conflict (user_id, dedupe_key) do nothing;
    get diagnostics c = row_count; total := total + c;
  end if;

  -- Hábitos pendentes (após o horário configurado)
  if coalesce((prefs -> 'habits' ->> 'enabled')::boolean, true)
     and local_now::time >= coalesce((prefs -> 'habits' ->> 'time')::time, '20:00') then
    select count(*) into pending_habits from public.habits h
    where h.user_id = p_uid and not h.archived and dow = any (h.days)
      and coalesce((select l.count from public.habit_logs l where l.habit_id = h.id and l.date = today), 0) < h.target_count;
    if pending_habits > 0 then
      insert into public.notifications (user_id, kind, title, body, link, dedupe_key)
      values (p_uid, 'habit', 'Hábitos de hoje',
        pending_habits || case when pending_habits = 1 then ' hábito pendente. Um pequeno passo já conta.' else ' hábitos pendentes. Um pequeno passo já conta.' end,
        '/habitos', 'habits:' || today)
      on conflict (user_id, dedupe_key) do nothing;
      get diagnostics c = row_count; total := total + c;
    end if;
  end if;

  -- Treino programado para hoje
  if coalesce((prefs -> 'workouts' ->> 'enabled')::boolean, true) then
    select string_agg(w.name, ', ' order by w.position) into plan_names from public.workout_plans w
    where w.user_id = p_uid and w.active and dow = any (w.days);
    if plan_names is not null and not exists (
      select 1 from public.workout_sessions s where s.user_id = p_uid and s.date = today) then
      insert into public.notifications (user_id, kind, title, body, link, dedupe_key)
      values (p_uid, 'workout', 'Treino de hoje', left(plan_names, 400), '/saude/treinos', 'workout:' || today)
      on conflict (user_id, dedupe_key) do nothing;
      get diagnostics c = row_count; total := total + c;
    end if;
  end if;

  -- Expediente de trabalho
  if coalesce((prefs -> 'work' ->> 'enabled')::boolean, true) then
    for job in select * from public.jobs j where j.user_id = p_uid and j.is_current and j.start_time is not null loop
      if (job.schedule_type = '12x36' and job.cycle_start is not null and mod(today - job.cycle_start, 2) = 0)
         or (job.schedule_type <> '12x36' and dow = any (job.work_days)) then
        if not exists (select 1 from public.work_logs w where w.job_id = job.id and w.date = today and w.kind <> 'work') then
          insert into public.notifications (user_id, kind, title, body, link, dedupe_key)
          values (p_uid, 'work', 'Expediente hoje',
            left(job.company, 100) || ' · ' || to_char(job.start_time, 'HH24:MI') || coalesce('–' || to_char(job.end_time, 'HH24:MI'), ''),
            '/carreira/ponto', 'work:' || job.id || ':' || today)
          on conflict (user_id, dedupe_key) do nothing;
          get diagnostics c = row_count; total := total + c;
        end if;
      end if;
    end loop;
  end if;

  -- Prazos de metas
  if coalesce((prefs -> 'goals' ->> 'enabled')::boolean, true) then
    insert into public.notifications (user_id, kind, title, body, link, dedupe_key)
    select p_uid, 'goal', case when g.deadline < today then 'Prazo de meta vencido' else 'Prazo de meta próximo' end,
      left(g.title, 120) || ' · ' || to_char(g.deadline, 'DD/MM/YYYY'), '/metas',
      'goal:' || g.id || ':' || g.deadline || ':' || case when g.deadline < today then 'late' else 'soon' end
    from public.goals g
    where g.user_id = p_uid and g.status = 'active' and g.deadline is not null
      and g.deadline between today - 7 and today + least(greatest(coalesce((prefs -> 'goals' ->> 'days_before')::int, 7), 0), 60)
    on conflict (user_id, dedupe_key) do nothing;
    get diagnostics c = row_count; total := total + c;
  end if;

  -- Prazos de projetos
  if coalesce((prefs -> 'projects' ->> 'enabled')::boolean, true) then
    insert into public.notifications (user_id, kind, title, body, link, dedupe_key)
    select p_uid, 'project', case when p.deadline < today then 'Projeto atrasado' else 'Prazo de projeto próximo' end,
      left(p.name, 120) || ' · ' || to_char(p.deadline, 'DD/MM/YYYY'), '/projetos/' || p.id,
      'project:' || p.id || ':' || p.deadline || ':' || case when p.deadline < today then 'late' else 'soon' end
    from public.projects p
    where p.user_id = p_uid and p.status in ('planning', 'active') and p.deadline is not null
      and p.deadline between today - 30 and today + least(greatest(coalesce((prefs -> 'projects' ->> 'days_before')::int, 3), 0), 60)
    on conflict (user_id, dedupe_key) do nothing;
    get diagnostics c = row_count; total := total + c;
  end if;

  -- Estudos: revisões de flashcards
  if coalesce((prefs -> 'study' ->> 'enabled')::boolean, true) then
    select count(*) into cards from public.flashcards f where f.user_id = p_uid and f.due_date <= today;
    if cards > 0 then
      insert into public.notifications (user_id, kind, title, body, link, dedupe_key)
      values (p_uid, 'study', 'Revisão de flashcards', cards || ' cartão(ões) para revisar hoje.', '/aprender/flashcards', 'cards:' || today)
      on conflict (user_id, dedupe_key) do nothing;
      get diagnostics c = row_count; total := total + c;
    end if;
  end if;

  delete from public.notifications n where n.user_id = p_uid and n.created_at < now() - interval '90 days';
  return total;
end $$;
revoke all on function lifeos_private.build_notifications(uuid) from public, anon, authenticated;
grant execute on function lifeos_private.build_notifications(uuid) to service_role;

create or replace function public.refresh_notifications() returns integer
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'LO:not_authenticated' using errcode = 'P0001'; end if;
  return lifeos_private.build_notifications(auth.uid());
end $$;
revoke all on function public.refresh_notifications() from public, anon;
grant execute on function public.refresh_notifications() to authenticated;

-- Usado somente pela rota de cron no servidor (chave service_role)
create or replace function public.refresh_all_notifications() returns integer
language plpgsql security definer set search_path = '' as $$
declare
  u uuid;
  total int := 0;
begin
  for u in select p.id from public.profiles p loop
    total := total + lifeos_private.build_notifications(u);
  end loop;
  return total;
end $$;
revoke all on function public.refresh_all_notifications() from public, anon, authenticated;
grant execute on function public.refresh_all_notifications() to service_role;

-- ---------------------------------------------------------------------
-- Pesquisa global (respeita RLS: security invoker)
-- ---------------------------------------------------------------------
create or replace function public.global_search(p_query text)
returns table (kind text, id uuid, title text, snippet text, link text, rank real)
language plpgsql stable security invoker set search_path = '' as $$
declare
  q text := left(btrim(coalesce(p_query, '')), 100);
  pat text;
  ts tsquery;
begin
  if char_length(q) < 2 then return; end if;
  pat := '%' || replace(replace(replace(q, '\', '\\'), '%', '\%'), '_', '\_') || '%';
  ts := websearch_to_tsquery('pg_catalog.portuguese', q);
  return query
  (select 'note'::text, n.id, coalesce(nullif(n.title, ''), 'Sem título'),
          left(regexp_replace(n.content, '\s+', ' ', 'g'), 140), '/cerebro/' || n.id,
          (ts_rank(n.search, ts) + case when n.title ilike pat then 1 else 0 end)::real
     from public.notes n
    where n.user_id = auth.uid() and (n.search @@ ts or n.title ilike pat or n.content ilike pat)
    order by 6 desc limit 15)
  union all
  (select 'task', t.id, t.title, coalesce(to_char(t.due_date, 'DD/MM/YYYY'), ''), '/tarefas?task=' || t.id, 0.5::real
     from public.tasks t where t.user_id = auth.uid() and (t.title ilike pat or t.notes ilike pat) limit 10)
  union all
  (select 'transaction', x.id, x.description, lifeos_private.brl(x.amount) || ' · ' || to_char(x.date, 'DD/MM/YYYY'),
          '/financas/lancamentos?id=' || x.id, 0.4::real
     from public.transactions x where x.user_id = auth.uid() and (x.description ilike pat or x.notes ilike pat)
     order by x.date desc limit 10)
  union all
  (select 'project', p.id, p.name, left(coalesce(p.description, ''), 140), '/projetos/' || p.id, 0.8::real
     from public.projects p where p.user_id = auth.uid() and (p.name ilike pat or p.description ilike pat) limit 10)
  union all
  (select 'goal', g.id, g.title, left(coalesce(g.objective, ''), 140), '/metas?goal=' || g.id, 0.7::real
     from public.goals g where g.user_id = auth.uid() and (g.title ilike pat or g.objective ilike pat) limit 10)
  union all
  (select 'prompt', pr.id, pr.title, left(pr.content, 140), '/projetos/prompts?id=' || pr.id, 0.6::real
     from public.prompts pr where pr.user_id = auth.uid() and (pr.title ilike pat or pr.content ilike pat) limit 10)
  union all
  (select 'opportunity', o.id, o.title, left(coalesce(o.description, ''), 140), '/oportunidades?id=' || o.id, 0.5::real
     from public.opportunities o where o.user_id = auth.uid() and (o.title ilike pat or o.description ilike pat) limit 10)
  union all
  (select 'wishlist', w.id, w.name, coalesce(w.store, ''), '/compras?id=' || w.id, 0.4::real
     from public.wishlist_items w where w.user_id = auth.uid() and (w.name ilike pat or w.notes ilike pat) limit 10)
  union all
  (select 'study', s.id, s.subject, left(coalesce(s.goal, ''), 140), '/aprender/estudos?id=' || s.id, 0.5::real
     from public.study_plans s where s.user_id = auth.uid() and (s.subject ilike pat or s.goal ilike pat) limit 10);
end $$;
revoke all on function public.global_search(text) from public, anon;
grant execute on function public.global_search(text) to authenticated;

-- ---------------------------------------------------------------------
-- Exclusão definitiva da conta (todas as tabelas usam ON DELETE CASCADE)
-- Os arquivos do Storage são apagados pelo app antes de chamar esta função.
-- ---------------------------------------------------------------------
create or replace function public.delete_my_account(p_confirm text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'LO:not_authenticated' using errcode = 'P0001'; end if;
  if p_confirm is distinct from 'EXCLUIR' then raise exception 'LO:confirm_required' using errcode = 'P0001'; end if;
  delete from auth.users where id = auth.uid();
end $$;
revoke all on function public.delete_my_account(text) from public, anon;
grant execute on function public.delete_my_account(text) to authenticated;

-- ---------------------------------------------------------------------
-- Storage privado: cada usuário só acessa a própria pasta (<user_id>/...)
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('lifeos-files', 'lifeos-files', false, 10485760, array[
  'image/jpeg', 'image/png', 'image/webp', 'image/gif', 'application/pdf', 'text/plain', 'text/markdown', 'text/csv',
  'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "lifeos files select" on storage.objects;
create policy "lifeos files select" on storage.objects for select to authenticated
  using (bucket_id = 'lifeos-files' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists "lifeos files insert" on storage.objects;
create policy "lifeos files insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'lifeos-files' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists "lifeos files update" on storage.objects;
create policy "lifeos files update" on storage.objects for update to authenticated
  using (bucket_id = 'lifeos-files' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'lifeos-files' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists "lifeos files delete" on storage.objects;
create policy "lifeos files delete" on storage.objects for delete to authenticated
  using (bucket_id = 'lifeos-files' and (storage.foldername(name))[1] = (select auth.uid())::text);


-- >>> 20261213000008_fix_activity_on_account_delete.sql
-- Correção: excluir a conta (ou o usuário pelo painel) falhava quando havia projetos,
-- porque o histórico tentava gravar uma linha para um usuário que estava sendo apagado.
create or replace function lifeos_private.log_activity() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  rec jsonb;
  old_rec jsonb;
  diff jsonb := '{}'::jsonb;
  k text;
  label text;
  proj uuid;
begin
  -- Exclusões em cascata (ex.: conta excluída) não geram histórico
  if tg_op = 'DELETE' and pg_trigger_depth() > 1 then return old; end if;
  -- Exclusão da conta: o usuário já não existe, então não há histórico a gravar
  if tg_op = 'DELETE' and not exists (select 1 from auth.users u where u.id = old.user_id) then return old; end if;
  if tg_op = 'DELETE' then rec := to_jsonb(old); else rec := to_jsonb(new); end if;
  if tg_op = 'UPDATE' then
    old_rec := to_jsonb(old);
    for k in select jsonb_object_keys(rec) loop
      if k not in ('updated_at', 'created_at', 'position') and (rec -> k) is distinct from (old_rec -> k) then
        diff := diff || jsonb_build_object(k, jsonb_build_object('de', old_rec -> k, 'para', rec -> k));
      end if;
    end loop;
    if diff = '{}'::jsonb then return new; end if;
  end if;
  label := coalesce(rec ->> 'name', rec ->> 'title', '');
  proj := case when tg_table_name = 'projects' then (rec ->> 'id')::uuid else (rec ->> 'project_id')::uuid end;
  if tg_table_name = 'tasks' and proj is null then
    if tg_op = 'DELETE' then return old; else return new; end if;
  end if;
  insert into public.activity_log (user_id, entity, entity_id, project_id, action, summary, changes)
  values ((rec ->> 'user_id')::uuid, tg_table_name, (rec ->> 'id')::uuid,
          case when tg_op = 'DELETE' and tg_table_name = 'projects' then null else proj end,
          lower(tg_op), left(label, 300), diff);
  if tg_op = 'DELETE' then return old; else return new; end if;
end $$;
