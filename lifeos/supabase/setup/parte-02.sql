-- LifeOS — parte 2 de 13. Execute as partes em ordem (01, 02, ...).
-- Supabase → SQL Editor → New query → cole TODO o conteúdo → Run → deve aparecer "Success".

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
