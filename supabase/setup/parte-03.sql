-- HotelFlow — parte 3 de 8. Execute as partes em ordem (01, 02, ...).
-- Supabase → SQL Editor → New query → cole TODO o conteúdo → Run → deve aparecer "Success".

-- Privilégios por coluna: o usuário só altera o que é seu e seguro.
revoke all on public.hotels, public.profiles, public.notifications,
  public.push_subscriptions, public.app_secrets, public.join_attempts from anon, authenticated;
grant select (id, name, city, created_at) on public.hotels to authenticated;
grant update (name, city) on public.hotels to authenticated;
grant select on public.profiles to authenticated;
grant update (full_name, locale, theme) on public.profiles to authenticated;
grant select, delete on public.notifications to authenticated;
grant update (read_at) on public.notifications to authenticated;
grant select, insert, delete on public.push_subscriptions to authenticated;
grant all on public.app_secrets, public.join_attempts to service_role;
-- =====================================================================
-- HotelFlow — 002: módulos (escala, trocas, folgas, banco de horas,
-- governança, manutenção, achados e perdidos, guia, frases,
-- treinamento, roteiros)
-- =====================================================================

-- =========================== ESCALA ==================================
create table if not exists public.shifts (
  id uuid primary key default gen_random_uuid(),
  hotel_id uuid not null references public.hotels(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  shift_date date not null,
  start_time time,
  end_time time,
  kind text not null default 'work' check (kind in ('work', 'off', 'vacation')),
  notes text check (notes is null or char_length(notes) <= 300),
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  constraint shifts_work_has_times check (kind <> 'work' or (start_time is not null and end_time is not null))
);
create index if not exists shifts_hotel_date_idx on public.shifts (hotel_id, shift_date);
create index if not exists shifts_user_date_idx on public.shifts (user_id, shift_date);

-- ======================= TROCA DE TURNOS =============================
create table if not exists public.shift_swaps (
  id uuid primary key default gen_random_uuid(),
  hotel_id uuid not null references public.hotels(id) on delete cascade,
  requester_id uuid not null references public.profiles(id) on delete cascade,
  requester_shift_id uuid not null references public.shifts(id) on delete cascade,
  target_id uuid not null references public.profiles(id) on delete cascade,
  target_shift_id uuid references public.shifts(id) on delete cascade,
  reason text check (reason is null or char_length(reason) <= 300),
  status text not null default 'pending_peer'
    check (status in ('pending_peer', 'pending_approval', 'approved', 'rejected', 'declined', 'cancelled')),
  peer_responded_at timestamptz,
  decided_by uuid references public.profiles(id) on delete set null,
  decided_at timestamptz,
  decision_note text check (decision_note is null or char_length(decision_note) <= 300),
  created_at timestamptz not null default now(),
  constraint swap_not_self check (requester_id <> target_id)
);
create index if not exists shift_swaps_hotel_idx on public.shift_swaps (hotel_id, status);

-- ============================ FOLGAS =================================
create table if not exists public.leave_requests (
  id uuid primary key default gen_random_uuid(),
  hotel_id uuid not null references public.hotels(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  start_date date not null,
  end_date date not null,
  kind text not null default 'day_off' check (kind in ('day_off', 'vacation', 'hour_bank')),
  reason text check (reason is null or char_length(reason) <= 300),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'cancelled')),
  decided_by uuid references public.profiles(id) on delete set null,
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  constraint leave_dates check (end_date >= start_date and end_date - start_date <= 60)
);
create index if not exists leave_requests_hotel_idx on public.leave_requests (hotel_id, status);

-- ========================= BANCO DE HORAS ============================
create table if not exists public.time_entries (
  id uuid primary key default gen_random_uuid(),
  hotel_id uuid not null references public.hotels(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  entry_date date not null,
  minutes int not null check (minutes <> 0 and minutes between -1440 and 1440),
  reason text check (reason is null or char_length(reason) <= 300),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  created_by uuid references public.profiles(id) on delete set null,
  decided_by uuid references public.profiles(id) on delete set null,
  decided_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists time_entries_user_idx on public.time_entries (user_id, entry_date desc);
create index if not exists time_entries_hotel_idx on public.time_entries (hotel_id, status);

-- ========================== GOVERNANÇA ===============================
create table if not exists public.checklist_templates (
  id uuid primary key default gen_random_uuid(),
  hotel_id uuid not null references public.hotels(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 2 and 80),
  items jsonb not null default '[]'::jsonb check (jsonb_typeof(items) = 'array' and jsonb_array_length(items) <= 60),
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create index if not exists checklist_templates_hotel_idx on public.checklist_templates (hotel_id);

create table if not exists public.checklist_runs (
  id uuid primary key default gen_random_uuid(),
  hotel_id uuid not null references public.hotels(id) on delete cascade,
  template_id uuid references public.checklist_templates(id) on delete set null,
  template_name text not null check (char_length(template_name) <= 80),
  room text not null check (char_length(btrim(room)) between 1 and 20),
  items jsonb not null default '[]'::jsonb check (jsonb_typeof(items) = 'array' and jsonb_array_length(items) <= 60),
  notes text check (notes is null or char_length(notes) <= 1000),
  status text not null default 'in_progress' check (status in ('in_progress', 'completed', 'inspected')),
  created_by uuid not null references public.profiles(id) on delete cascade,
  completed_at timestamptz,
  inspected_by uuid references public.profiles(id) on delete set null,
  inspected_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists checklist_runs_hotel_idx on public.checklist_runs (hotel_id, created_at desc);

-- ========================== MANUTENÇÃO ===============================
create table if not exists public.maintenance_tickets (
  id uuid primary key default gen_random_uuid(),
  code bigint generated always as identity,
  hotel_id uuid not null references public.hotels(id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 3 and 120),
  description text check (description is null or char_length(description) <= 2000),
  location text not null check (char_length(btrim(location)) between 1 and 80),
  category text not null default 'other'
    check (category in ('electrical', 'plumbing', 'hvac', 'furniture', 'electronics', 'cleaning', 'other')),
  priority text not null default 'normal' check (priority in ('low', 'normal', 'high', 'urgent')),
  status text not null default 'open' check (status in ('open', 'in_progress', 'resolved', 'cancelled')),
  photo_path text check (photo_path is null or char_length(photo_path) <= 300),
  created_by uuid not null references public.profiles(id) on delete cascade,
  assigned_to uuid references public.profiles(id) on delete set null,
  resolved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists maintenance_tickets_hotel_idx on public.maintenance_tickets (hotel_id, status, created_at desc);

create table if not exists public.ticket_comments (
  id uuid primary key default gen_random_uuid(),
  hotel_id uuid not null references public.hotels(id) on delete cascade,
  ticket_id uuid not null references public.maintenance_tickets(id) on delete cascade,
  author_id uuid not null references public.profiles(id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 1000),
  created_at timestamptz not null default now()
);
create index if not exists ticket_comments_ticket_idx on public.ticket_comments (ticket_id, created_at);
