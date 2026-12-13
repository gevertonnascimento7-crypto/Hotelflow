-- LifeOS — parte 10 de 13. Execute as partes em ordem (01, 02, ...).
-- Supabase → SQL Editor → New query → cole TODO o conteúdo → Run → deve aparecer "Success".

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
