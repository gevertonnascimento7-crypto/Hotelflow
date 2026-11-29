-- HotelFlow — parte 5 de 8. Execute as partes em ordem (01, 02, ...).
-- Supabase → SQL Editor → New query → cole TODO o conteúdo → Run → deve aparecer "Success".

-- Manutenção: regras e notificações em tempo real
create or replace function public.ticket_rules()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    new.created_by := coalesce(auth.uid(), new.created_by);
    new.status := 'open';
    new.resolved_at := null;
  else
    if new.created_by is distinct from old.created_by or new.code is distinct from old.code then
      raise exception 'HF:forbidden';
    end if;
    if new.status is distinct from old.status then
      new.resolved_at := case when new.status = 'resolved' then now() else null end;
    end if;
  end if;
  if new.assigned_to is not null and auth.uid() is not null and not public.is_colleague(new.assigned_to) then
    raise exception 'HF:invalid_member';
  end if;
  return new;
end $$;

create or replace function public.ticket_notify()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_data jsonb := jsonb_build_object('actor', public.actor_name(), 'title', new.title,
                                     'code', new.code, 'location', new.location,
                                     'priority', new.priority, 'status', new.status);
  v_link text := '/maintenance/' || new.id;
begin
  if tg_op = 'INSERT' then
    perform public.notify_managers(new.hotel_id, 'ticket_created', v_data, v_link, 'maintenance');
    if new.assigned_to is not null then
      perform public.notify_user(new.assigned_to, 'ticket_assigned', v_data, v_link);
    end if;
    return null;
  end if;

  if new.status is distinct from old.status then
    perform public.notify_user(new.created_by, 'ticket_status', v_data, v_link);
    if new.assigned_to is distinct from new.created_by then
      perform public.notify_user(new.assigned_to, 'ticket_status', v_data, v_link);
    end if;
  end if;
  if new.assigned_to is distinct from old.assigned_to and new.assigned_to is not null then
    perform public.notify_user(new.assigned_to, 'ticket_assigned', v_data, v_link);
  end if;
  return null;
end $$;

drop trigger if exists maintenance_tickets_rules on public.maintenance_tickets;
create trigger maintenance_tickets_rules before insert or update on public.maintenance_tickets
  for each row execute function public.ticket_rules();
drop trigger if exists maintenance_tickets_notify on public.maintenance_tickets;
create trigger maintenance_tickets_notify after insert or update on public.maintenance_tickets
  for each row execute function public.ticket_notify();

create or replace function public.ticket_comment_rules()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_ticket public.maintenance_tickets;
begin
  new.author_id := coalesce(auth.uid(), new.author_id);
  select * into v_ticket from public.maintenance_tickets where id = new.ticket_id;
  if v_ticket.id is null or v_ticket.hotel_id is distinct from new.hotel_id then
    raise exception 'HF:not_found';
  end if;
  return new;
end $$;

create or replace function public.ticket_comment_notify()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_ticket public.maintenance_tickets;
  v_data jsonb;
begin
  select * into v_ticket from public.maintenance_tickets where id = new.ticket_id;
  v_data := jsonb_build_object('actor', public.actor_name(), 'title', v_ticket.title, 'code', v_ticket.code);
  perform public.notify_user(v_ticket.created_by, 'ticket_comment', v_data, '/maintenance/' || v_ticket.id);
  if v_ticket.assigned_to is distinct from v_ticket.created_by then
    perform public.notify_user(v_ticket.assigned_to, 'ticket_comment', v_data, '/maintenance/' || v_ticket.id);
  end if;
  return null;
end $$;

drop trigger if exists ticket_comments_rules on public.ticket_comments;
create trigger ticket_comments_rules before insert on public.ticket_comments
  for each row execute function public.ticket_comment_rules();
drop trigger if exists ticket_comments_notify on public.ticket_comments;
create trigger ticket_comments_notify after insert on public.ticket_comments
  for each row execute function public.ticket_comment_notify();

-- Achados e perdidos: autor fixo e registro de quem encerrou
create or replace function public.lost_item_rules()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    new.created_by := coalesce(auth.uid(), new.created_by);
    new.status := 'stored';
    new.closed_by := null; new.closed_at := null;
  else
    if new.created_by is distinct from old.created_by then raise exception 'HF:forbidden'; end if;
    if new.status is distinct from old.status then
      if new.status = 'stored' then
        new.closed_by := null; new.closed_at := null;
      else
        new.closed_by := auth.uid(); new.closed_at := now();
      end if;
    end if;
  end if;
  return new;
end $$;

drop trigger if exists lost_items_rules on public.lost_items;
create trigger lost_items_rules before insert or update on public.lost_items
  for each row execute function public.lost_item_rules();

-- Autor automático para conteúdos gerenciados
create or replace function public.set_created_by()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    new.created_by := coalesce(auth.uid(), new.created_by);
  elsif new.created_by is distinct from old.created_by then
    new.created_by := old.created_by;
  end if;
  return new;
end $$;

do $$
declare t text;
begin
  foreach t in array array['shifts', 'guide_items', 'phrases', 'training_modules', 'service_scripts']
  loop
    execute format('drop trigger if exists %I on public.%I', t || '_author', t);
    execute format('create trigger %I before insert or update on public.%I
                    for each row execute function public.set_created_by()', t || '_author', t);
  end loop;
end $$;

-- Progresso de treinamento sempre do próprio usuário
create or replace function public.training_progress_rules()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is not null then
    new.user_id := auth.uid();
  end if;
  new.completed_at := now();
  return new;
end $$;

drop trigger if exists training_progress_rules on public.training_progress;
create trigger training_progress_rules before insert or update on public.training_progress
  for each row execute function public.training_progress_rules();

-- =====================================================================
-- RPCs: trocas, folgas e banco de horas (fluxos com aprovação)
-- =====================================================================
create or replace function public.request_swap(
  p_my_shift uuid, p_target uuid, p_target_shift uuid default null, p_reason text default null
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_hotel uuid := public.current_hotel_id();
  v_shift public.shifts;
  v_tshift public.shifts;
  v_id uuid;
begin
  if v_hotel is null then raise exception 'HF:no_hotel'; end if;
  select * into v_shift from public.shifts where id = p_my_shift and hotel_id = v_hotel;
  if v_shift.id is null or v_shift.user_id <> v_uid then raise exception 'HF:not_your_shift'; end if;
  if v_shift.kind <> 'work' then raise exception 'HF:invalid_shift'; end if;
  if v_shift.shift_date < current_date then raise exception 'HF:past_shift'; end if;
  if p_target = v_uid or not public.is_colleague(p_target) then raise exception 'HF:invalid_member'; end if;

  if p_target_shift is not null then
    select * into v_tshift from public.shifts where id = p_target_shift and hotel_id = v_hotel;
    if v_tshift.id is null or v_tshift.user_id <> p_target or v_tshift.kind <> 'work' then
      raise exception 'HF:invalid_shift';
    end if;
  end if;

  if exists (select 1 from public.shift_swaps
              where requester_shift_id = p_my_shift and status in ('pending_peer', 'pending_approval')) then
    raise exception 'HF:duplicate_request';
  end if;

  insert into public.shift_swaps (hotel_id, requester_id, requester_shift_id, target_id, target_shift_id, reason)
  values (v_hotel, v_uid, p_my_shift, p_target, p_target_shift, nullif(left(btrim(coalesce(p_reason, '')), 300), ''))
  returning id into v_id;

  perform public.notify_user(p_target, 'swap_requested',
    jsonb_build_object('actor', public.actor_name(), 'date', v_shift.shift_date), '/swaps');
  return v_id;
end $$;
