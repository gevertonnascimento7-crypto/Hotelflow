-- LifeOS — parte 7 de 13. Execute as partes em ordem (01, 02, ...).
-- Supabase → SQL Editor → New query → cole TODO o conteúdo → Run → deve aparecer "Success".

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
