-- LifeOS — parte 8 de 13. Execute as partes em ordem (01, 02, ...).
-- Supabase → SQL Editor → New query → cole TODO o conteúdo → Run → deve aparecer "Success".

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
