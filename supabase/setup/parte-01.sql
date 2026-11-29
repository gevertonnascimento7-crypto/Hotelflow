-- HotelFlow — parte 1 de 8. Execute as partes em ordem (01, 02, ...).
-- Supabase → SQL Editor → New query → cole TODO o conteúdo → Run → deve aparecer "Success".

-- =====================================================================
-- HotelFlow — 001: núcleo (hotéis, perfis, permissões, notificações)
-- Idempotente: pode ser executado mais de uma vez com segurança.
-- =====================================================================

-- ---------- Utilitários ----------------------------------------------
create or replace function public.touch_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- Código de convite com ~49 bits de entropia (sem caracteres ambíguos)
create or replace function public.generate_invite_code()
returns text language plpgsql volatile set search_path = '' as $$
declare
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  raw bytea := decode(replace(gen_random_uuid()::text, '-', ''), 'hex');
  idx int[] := array[0,1,2,3,4,5,7,9,10,11];
  result text := '';
  i int;
begin
  foreach i in array idx loop
    result := result || substr(alphabet, (get_byte(raw, i) % 32) + 1, 1);
  end loop;
  return result;
end $$;

-- ---------- Hotéis ----------------------------------------------------
create table if not exists public.hotels (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 2 and 120),
  city text check (city is null or char_length(city) <= 120),
  invite_code text not null unique default public.generate_invite_code(),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

-- ---------- Perfis ----------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  hotel_id uuid references public.hotels(id) on delete set null,
  full_name text not null default '' check (char_length(full_name) <= 120),
  role text not null default 'staff' check (role in ('admin', 'supervisor', 'staff')),
  department text not null default 'general'
    check (department in ('reception', 'housekeeping', 'maintenance', 'food_beverage', 'management', 'general')),
  locale text not null default 'pt-BR' check (locale in ('pt-BR', 'en', 'es')),
  theme text not null default 'system' check (theme in ('system', 'light', 'dark')),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists profiles_hotel_idx on public.profiles (hotel_id);

drop trigger if exists profiles_touch on public.profiles;
create trigger profiles_touch before update on public.profiles
  for each row execute function public.touch_updated_at();

-- ---------- Funções de contexto (usadas pelas políticas RLS) ----------
create or replace function public.current_hotel_id()
returns uuid language sql stable security definer set search_path = '' as $$
  select p.hotel_id from public.profiles p where p.id = auth.uid() and p.active
$$;

create or replace function public.current_member_role()
returns text language sql stable security definer set search_path = '' as $$
  select p.role from public.profiles p
  where p.id = auth.uid() and p.active and p.hotel_id is not null
$$;

create or replace function public.current_department()
returns text language sql stable security definer set search_path = '' as $$
  select p.department from public.profiles p
  where p.id = auth.uid() and p.active and p.hotel_id is not null
$$;

create or replace function public.is_manager()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((
    select p.role in ('admin', 'supervisor') from public.profiles p
    where p.id = auth.uid() and p.active and p.hotel_id is not null
  ), false)
$$;

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((
    select p.role = 'admin' from public.profiles p
    where p.id = auth.uid() and p.active and p.hotel_id is not null
  ), false)
$$;

-- O usuário informado pertence (ativo) ao mesmo hotel de quem chama?
create or replace function public.is_colleague(p_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles p
    where p.id = p_user and p.active
      and p.hotel_id is not null
      and p.hotel_id = public.current_hotel_id()
  )
$$;

create or replace function public.actor_name()
returns text language sql stable security definer set search_path = '' as $$
  select coalesce(nullif(p.full_name, ''), '—') from public.profiles p where p.id = auth.uid()
$$;

-- ---------- Criação automática do perfil ------------------------------
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_locale text := new.raw_user_meta_data ->> 'locale';
  v_name text := nullif(btrim(coalesce(new.raw_user_meta_data ->> 'full_name', '')), '');
begin
  if v_locale is null or v_locale not in ('pt-BR', 'en', 'es') then
    v_locale := 'pt-BR';
  end if;
  insert into public.profiles (id, full_name, locale)
  values (new.id, left(coalesce(v_name, split_part(coalesce(new.email, ''), '@', 1)), 120), v_locale)
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Perfis para usuários criados antes desta migração
insert into public.profiles (id, full_name)
select u.id, left(split_part(coalesce(u.email, ''), '@', 1), 120)
from auth.users u
where not exists (select 1 from public.profiles p where p.id = u.id);

-- ---------- Notificações ----------------------------------------------
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  hotel_id uuid not null references public.hotels(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  actor_id uuid references public.profiles(id) on delete set null,
  type text not null check (char_length(type) <= 60),
  data jsonb not null default '{}'::jsonb,
  link text check (link is null or (char_length(link) <= 300 and left(link, 1) = '/')),
  read_at timestamptz,
  pushed_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists notifications_user_idx on public.notifications (user_id, created_at desc);
create index if not exists notifications_push_idx on public.notifications (actor_id, created_at) where pushed_at is null;

create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  endpoint text not null unique check (char_length(endpoint) <= 1000 and endpoint like 'https://%'),
  p256dh text not null check (char_length(p256dh) <= 200),
  auth text not null check (char_length(auth) <= 100),
  user_agent text check (char_length(user_agent) <= 300),
  created_at timestamptz not null default now()
);
create index if not exists push_subscriptions_user_idx on public.push_subscriptions (user_id);

-- Segredos do servidor (ex.: chaves VAPID). Sem políticas: só service_role acessa.
create table if not exists public.app_secrets (
  key text primary key,
  value text not null,
  created_at timestamptz not null default now()
);

-- Tentativas de entrada com código (proteção contra força bruta)
create table if not exists public.join_attempts (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  attempted_at timestamptz not null default now()
);
create index if not exists join_attempts_user_idx on public.join_attempts (user_id, attempted_at);

-- Notificar um usuário (nunca a si mesmo)
create or replace function public.notify_user(p_user uuid, p_type text, p_data jsonb, p_link text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_user is null or p_user = auth.uid() then
    return;
  end if;
  insert into public.notifications (hotel_id, user_id, actor_id, type, data, link)
  select p.hotel_id, p.id, auth.uid(), p_type, coalesce(p_data, '{}'::jsonb), p_link
  from public.profiles p
  where p.id = p_user and p.active and p.hotel_id is not null;
end $$;
