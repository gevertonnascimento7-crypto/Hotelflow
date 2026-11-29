-- HotelFlow — parte 2 de 8. Execute as partes em ordem (01, 02, ...).
-- Supabase → SQL Editor → New query → cole TODO o conteúdo → Run → deve aparecer "Success".

-- Notificar gestores (admin/supervisor) e, opcionalmente, um setor
create or replace function public.notify_managers(
  p_hotel uuid, p_type text, p_data jsonb, p_link text, p_department text default null
) returns void language plpgsql security definer set search_path = '' as $$
begin
  insert into public.notifications (hotel_id, user_id, actor_id, type, data, link)
  select p.hotel_id, p.id, auth.uid(), p_type, coalesce(p_data, '{}'::jsonb), p_link
  from public.profiles p
  where p.hotel_id = p_hotel and p.active
    and (p.role in ('admin', 'supervisor') or (p_department is not null and p.department = p_department))
    and p.id is distinct from auth.uid();
end $$;

-- ---------- RPCs de equipe --------------------------------------------
create or replace function public.create_hotel(p_name text, p_city text default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_hotel uuid;
  v_locale text;
begin
  if v_uid is null then raise exception 'HF:not_authenticated'; end if;
  if exists (select 1 from public.profiles where id = v_uid and hotel_id is not null and active) then
    raise exception 'HF:already_member';
  end if;
  if p_name is null or char_length(btrim(p_name)) < 2 then raise exception 'HF:invalid_name'; end if;

  insert into public.hotels (name, city, created_by)
  values (left(btrim(p_name), 120), nullif(left(btrim(coalesce(p_city, '')), 120), ''), v_uid)
  returning id into v_hotel;

  update public.profiles
     set hotel_id = v_hotel, role = 'admin', department = 'management', active = true
   where id = v_uid
  returning locale into v_locale;

  perform public.seed_hotel_defaults(v_hotel, coalesce(v_locale, 'pt-BR'));
  return v_hotel;
end $$;

create or replace function public.join_hotel(p_code text, p_department text default 'general')
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_hotel uuid;
  v_dept text := coalesce(p_department, 'general');
begin
  if v_uid is null then return 'not_authenticated'; end if;
  if exists (select 1 from public.profiles where id = v_uid and hotel_id is not null and active) then
    return 'already_member';
  end if;
  if (select count(*) from public.join_attempts
       where user_id = v_uid and attempted_at > now() - interval '15 minutes') >= 8 then
    return 'too_many_attempts';
  end if;
  if v_dept not in ('reception', 'housekeeping', 'maintenance', 'food_beverage', 'management', 'general') then
    v_dept := 'general';
  end if;

  select id into v_hotel from public.hotels
   where invite_code = upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'));
  if v_hotel is null then
    insert into public.join_attempts (user_id) values (v_uid);
    return 'invalid_code';
  end if;

  update public.profiles
     set hotel_id = v_hotel, role = 'staff', department = v_dept, active = true
   where id = v_uid;

  insert into public.notifications (hotel_id, user_id, actor_id, type, data, link)
  select p.hotel_id, p.id, v_uid, 'member_joined', jsonb_build_object('actor', public.actor_name()), '/admin'
    from public.profiles p
   where p.hotel_id = v_hotel and p.role = 'admin' and p.active and p.id <> v_uid;
  return 'ok';
end $$;

create or replace function public.get_invite_code()
returns text language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'HF:forbidden'; end if;
  return (select invite_code from public.hotels where id = public.current_hotel_id());
end $$;

create or replace function public.regenerate_invite_code()
returns text language plpgsql security definer set search_path = '' as $$
declare v_code text;
begin
  if not public.is_admin() then raise exception 'HF:forbidden'; end if;
  update public.hotels set invite_code = public.generate_invite_code()
   where id = public.current_hotel_id()
  returning invite_code into v_code;
  return v_code;
end $$;

create or replace function public.update_member(
  p_user uuid, p_role text, p_department text, p_active boolean default true
) returns void language plpgsql security definer set search_path = '' as $$
declare
  v_hotel uuid := public.current_hotel_id();
  v_old_role text;
begin
  if not public.is_admin() then raise exception 'HF:forbidden'; end if;
  if p_role not in ('admin', 'supervisor', 'staff') then raise exception 'HF:invalid_role'; end if;
  if p_department not in ('reception', 'housekeeping', 'maintenance', 'food_beverage', 'management', 'general') then
    raise exception 'HF:invalid_department';
  end if;
  select role into v_old_role from public.profiles where id = p_user and hotel_id = v_hotel;
  if v_old_role is null then raise exception 'HF:not_found'; end if;

  -- Nunca deixar o hotel sem administrador ativo
  if (v_old_role = 'admin' and (p_role <> 'admin' or not p_active))
     and (select count(*) from public.profiles
           where hotel_id = v_hotel and role = 'admin' and active and id <> p_user) = 0 then
    raise exception 'HF:last_admin';
  end if;

  update public.profiles
     set role = p_role, department = p_department, active = coalesce(p_active, true)
   where id = p_user and hotel_id = v_hotel;
end $$;

create or replace function public.remove_member(p_user uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_hotel uuid := public.current_hotel_id();
begin
  if not public.is_admin() then raise exception 'HF:forbidden'; end if;
  if not exists (select 1 from public.profiles where id = p_user and hotel_id = v_hotel) then
    raise exception 'HF:not_found';
  end if;
  if (select role from public.profiles where id = p_user) = 'admin'
     and (select count(*) from public.profiles
           where hotel_id = v_hotel and role = 'admin' and active and id <> p_user) = 0 then
    raise exception 'HF:last_admin';
  end if;
  update public.profiles set hotel_id = null, role = 'staff', department = 'general'
   where id = p_user and hotel_id = v_hotel;
end $$;

create or replace function public.mark_notifications_read(p_ids uuid[] default null)
returns void language sql security definer set search_path = '' as $$
  update public.notifications set read_at = now()
   where user_id = auth.uid() and read_at is null
     and (p_ids is null or id = any (p_ids));
$$;

-- ---------- RLS: hotéis, perfis, notificações ------------------------
alter table public.hotels enable row level security;
alter table public.profiles enable row level security;
alter table public.notifications enable row level security;
alter table public.push_subscriptions enable row level security;
alter table public.app_secrets enable row level security;
alter table public.join_attempts enable row level security;

drop policy if exists hotels_select on public.hotels;
create policy hotels_select on public.hotels for select to authenticated
  using (id = (select public.current_hotel_id()));
drop policy if exists hotels_update on public.hotels;
create policy hotels_update on public.hotels for update to authenticated
  using (id = (select public.current_hotel_id()) and (select public.is_admin()))
  with check (id = (select public.current_hotel_id()) and (select public.is_admin()));

drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles for select to authenticated
  using (
    id = (select auth.uid())
    or (hotel_id is not null and hotel_id = (select public.current_hotel_id()))
  );
drop policy if exists profiles_update_self on public.profiles;
create policy profiles_update_self on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

drop policy if exists notifications_select on public.notifications;
create policy notifications_select on public.notifications for select to authenticated
  using (user_id = (select auth.uid()));
drop policy if exists notifications_update on public.notifications;
create policy notifications_update on public.notifications for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists notifications_delete on public.notifications;
create policy notifications_delete on public.notifications for delete to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists push_select on public.push_subscriptions;
create policy push_select on public.push_subscriptions for select to authenticated
  using (user_id = (select auth.uid()));
drop policy if exists push_insert on public.push_subscriptions;
create policy push_insert on public.push_subscriptions for insert to authenticated
  with check (user_id = (select auth.uid()));
drop policy if exists push_delete on public.push_subscriptions;
create policy push_delete on public.push_subscriptions for delete to authenticated
  using (user_id = (select auth.uid()));
