-- LifeOS — parte 3 de 13. Execute as partes em ordem (01, 02, ...).
-- Supabase → SQL Editor → New query → cole TODO o conteúdo → Run → deve aparecer "Success".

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
