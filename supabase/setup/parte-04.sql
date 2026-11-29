-- HotelFlow — parte 4 de 8. Execute as partes em ordem (01, 02, ...).
-- Supabase → SQL Editor → New query → cole TODO o conteúdo → Run → deve aparecer "Success".

-- ====================== ACHADOS E PERDIDOS ===========================
create table if not exists public.lost_items (
  id uuid primary key default gen_random_uuid(),
  hotel_id uuid not null references public.hotels(id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 2 and 120),
  description text check (description is null or char_length(description) <= 1000),
  category text not null default 'other'
    check (category in ('documents', 'electronics', 'clothing', 'accessories', 'money', 'other')),
  location text check (location is null or char_length(location) <= 120),
  found_at timestamptz not null default now(),
  photo_path text check (photo_path is null or char_length(photo_path) <= 300),
  status text not null default 'stored' check (status in ('stored', 'returned', 'discarded')),
  owner_name text check (owner_name is null or char_length(owner_name) <= 120),
  owner_contact text check (owner_contact is null or char_length(owner_contact) <= 120),
  created_by uuid not null references public.profiles(id) on delete cascade,
  closed_by uuid references public.profiles(id) on delete set null,
  closed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists lost_items_hotel_idx on public.lost_items (hotel_id, status, found_at desc);

-- ======================= GUIA LOCAL ==================================
create table if not exists public.guide_items (
  id uuid primary key default gen_random_uuid(),
  hotel_id uuid not null references public.hotels(id) on delete cascade,
  kind text not null default 'tour' check (kind in ('tour', 'event', 'food', 'service')),
  title text not null check (char_length(btrim(title)) between 2 and 120),
  description text check (description is null or char_length(description) <= 2000),
  address text check (address is null or char_length(address) <= 200),
  starts_at timestamptz,
  price text check (price is null or char_length(price) <= 60),
  contact text check (contact is null or char_length(contact) <= 120),
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists guide_items_hotel_idx on public.guide_items (hotel_id, kind);

-- ===================== FRASES PERSONALIZADAS =========================
create table if not exists public.phrases (
  id uuid primary key default gen_random_uuid(),
  hotel_id uuid not null references public.hotels(id) on delete cascade,
  category text not null default 'custom' check (char_length(category) <= 40),
  text_pt text not null check (char_length(btrim(text_pt)) between 1 and 400),
  text_en text not null check (char_length(btrim(text_en)) between 1 and 400),
  text_es text not null check (char_length(btrim(text_es)) between 1 and 400),
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists phrases_hotel_idx on public.phrases (hotel_id);

-- ========================= TREINAMENTO ===============================
create table if not exists public.training_modules (
  id uuid primary key default gen_random_uuid(),
  hotel_id uuid not null references public.hotels(id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 2 and 120),
  summary text check (summary is null or char_length(summary) <= 300),
  content text not null check (char_length(content) between 1 and 8000),
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists training_modules_hotel_idx on public.training_modules (hotel_id);

create table if not exists public.training_progress (
  id uuid primary key default gen_random_uuid(),
  hotel_id uuid not null references public.hotels(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  module_key text not null check (char_length(module_key) <= 80),
  score int check (score is null or score between 0 and 100),
  completed_at timestamptz not null default now(),
  unique (user_id, module_key)
);
create index if not exists training_progress_hotel_idx on public.training_progress (hotel_id);

-- ===================== ROTEIROS DA RECEPÇÃO ==========================
create table if not exists public.service_scripts (
  id uuid primary key default gen_random_uuid(),
  hotel_id uuid not null references public.hotels(id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 2 and 120),
  steps jsonb not null default '[]'::jsonb check (jsonb_typeof(steps) = 'array' and jsonb_array_length(steps) <= 30),
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists service_scripts_hotel_idx on public.service_scripts (hotel_id);

-- =====================================================================
-- Gatilhos de integridade e notificação
-- =====================================================================

-- Garante que hotel_id é sempre o do usuário (impede gravar em outro hotel)
create or replace function public.enforce_hotel_id()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_hotel uuid := public.current_hotel_id();
begin
  if auth.uid() is null then
    return new; -- migrações / service_role
  end if;
  if v_hotel is null then raise exception 'HF:no_hotel'; end if;
  if tg_op = 'INSERT' then
    new.hotel_id := v_hotel;
  elsif new.hotel_id is distinct from old.hotel_id then
    raise exception 'HF:forbidden';
  end if;
  return new;
end $$;

do $$
declare t text;
begin
  foreach t in array array['shifts', 'checklist_templates', 'checklist_runs', 'maintenance_tickets',
                           'ticket_comments', 'lost_items', 'guide_items', 'phrases',
                           'training_modules', 'training_progress', 'service_scripts']
  loop
    execute format('drop trigger if exists %I on public.%I', t || '_hotel', t);
    execute format('create trigger %I before insert or update on public.%I
                    for each row execute function public.enforce_hotel_id()', t || '_hotel', t);
  end loop;
end $$;

do $$
declare t text;
begin
  foreach t in array array['checklist_runs', 'maintenance_tickets', 'lost_items']
  loop
    execute format('drop trigger if exists %I on public.%I', t || '_touch', t);
    execute format('create trigger %I before update on public.%I
                    for each row execute function public.touch_updated_at()', t || '_touch', t);
  end loop;
end $$;

-- Governança: só gestores aprovam a inspeção; notifica quando concluído
create or replace function public.checklist_run_rules()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    new.created_by := coalesce(auth.uid(), new.created_by);
    new.status := 'in_progress';
    new.completed_at := null; new.inspected_by := null; new.inspected_at := null;
    return new;
  end if;

  if new.created_by is distinct from old.created_by then raise exception 'HF:forbidden'; end if;

  if new.status is distinct from old.status then
    if new.status = 'inspected' then
      if auth.uid() is not null and not public.is_manager() then raise exception 'HF:forbidden'; end if;
      new.inspected_by := auth.uid();
      new.inspected_at := now();
    elsif new.status = 'completed' then
      new.completed_at := now();
      new.inspected_by := null; new.inspected_at := null;
    else
      new.completed_at := null; new.inspected_by := null; new.inspected_at := null;
    end if;
  end if;
  return new;
end $$;

create or replace function public.checklist_run_notify()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.status is distinct from old.status then
    if new.status = 'completed' then
      perform public.notify_managers(new.hotel_id, 'checklist_completed',
        jsonb_build_object('actor', public.actor_name(), 'room', new.room), '/housekeeping/' || new.id);
    elsif new.status = 'inspected' then
      perform public.notify_user(new.created_by, 'checklist_inspected',
        jsonb_build_object('actor', public.actor_name(), 'room', new.room), '/housekeeping/' || new.id);
    end if;
  end if;
  return null;
end $$;

drop trigger if exists checklist_runs_rules on public.checklist_runs;
create trigger checklist_runs_rules before insert or update on public.checklist_runs
  for each row execute function public.checklist_run_rules();
drop trigger if exists checklist_runs_notify on public.checklist_runs;
create trigger checklist_runs_notify after update on public.checklist_runs
  for each row execute function public.checklist_run_notify();
