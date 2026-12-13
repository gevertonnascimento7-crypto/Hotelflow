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
