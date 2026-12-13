-- LifeOS — parte 9 de 13. Execute as partes em ordem (01, 02, ...).
-- Supabase → SQL Editor → New query → cole TODO o conteúdo → Run → deve aparecer "Success".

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
