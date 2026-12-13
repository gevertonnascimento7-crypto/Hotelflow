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
