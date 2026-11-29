-- HotelFlow — parte 6 de 8. Execute as partes em ordem (01, 02, ...).
-- Supabase → SQL Editor → New query → cole TODO o conteúdo → Run → deve aparecer "Success".

create or replace function public.respond_swap(p_swap uuid, p_accept boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_swap public.shift_swaps;
  v_date date;
begin
  select * into v_swap from public.shift_swaps where id = p_swap and hotel_id = public.current_hotel_id();
  if v_swap.id is null then raise exception 'HF:not_found'; end if;
  if v_swap.target_id <> auth.uid() then raise exception 'HF:forbidden'; end if;
  if v_swap.status <> 'pending_peer' then raise exception 'HF:invalid_state'; end if;

  update public.shift_swaps
     set status = case when p_accept then 'pending_approval' else 'declined' end,
         peer_responded_at = now()
   where id = p_swap;

  select shift_date into v_date from public.shifts where id = v_swap.requester_shift_id;
  perform public.notify_user(v_swap.requester_id,
    case when p_accept then 'swap_accepted' else 'swap_declined' end,
    jsonb_build_object('actor', public.actor_name(), 'date', v_date), '/swaps');
  if p_accept then
    perform public.notify_managers(v_swap.hotel_id, 'swap_pending_approval',
      jsonb_build_object('actor', public.actor_name(), 'date', v_date), '/swaps');
  end if;
end $$;

create or replace function public.decide_swap(p_swap uuid, p_approve boolean, p_note text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_swap public.shift_swaps;
  v_req public.shifts;
  v_tgt public.shifts;
  v_data jsonb;
begin
  if not public.is_manager() then raise exception 'HF:forbidden'; end if;
  select * into v_swap from public.shift_swaps
   where id = p_swap and hotel_id = public.current_hotel_id() for update;
  if v_swap.id is null then raise exception 'HF:not_found'; end if;
  if v_swap.status <> 'pending_approval' then raise exception 'HF:invalid_state'; end if;

  select * into v_req from public.shifts where id = v_swap.requester_shift_id for update;
  if p_approve then
    if v_req.user_id <> v_swap.requester_id then raise exception 'HF:shift_changed'; end if;
    if v_swap.target_shift_id is not null then
      select * into v_tgt from public.shifts where id = v_swap.target_shift_id for update;
      if v_tgt.user_id <> v_swap.target_id then raise exception 'HF:shift_changed'; end if;
      update public.shifts set user_id = v_swap.requester_id where id = v_tgt.id;
    end if;
    update public.shifts set user_id = v_swap.target_id where id = v_req.id;
  end if;

  update public.shift_swaps
     set status = case when p_approve then 'approved' else 'rejected' end,
         decided_by = auth.uid(), decided_at = now(),
         decision_note = nullif(left(btrim(coalesce(p_note, '')), 300), '')
   where id = p_swap;

  v_data := jsonb_build_object('actor', public.actor_name(), 'date', v_req.shift_date);
  perform public.notify_user(v_swap.requester_id, case when p_approve then 'swap_approved' else 'swap_rejected' end, v_data, '/swaps');
  perform public.notify_user(v_swap.target_id, case when p_approve then 'swap_approved' else 'swap_rejected' end, v_data, '/swaps');
end $$;

create or replace function public.cancel_swap(p_swap uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.shift_swaps set status = 'cancelled'
   where id = p_swap and requester_id = auth.uid()
     and status in ('pending_peer', 'pending_approval');
  if not found then raise exception 'HF:invalid_state'; end if;
end $$;

create or replace function public.request_leave(
  p_start date, p_end date, p_kind text default 'day_off', p_reason text default null
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_hotel uuid := public.current_hotel_id();
  v_id uuid;
begin
  if v_hotel is null then raise exception 'HF:no_hotel'; end if;
  if p_kind not in ('day_off', 'vacation', 'hour_bank') then raise exception 'HF:invalid_kind'; end if;
  if p_end < p_start or p_end - p_start > 60 then raise exception 'HF:invalid_dates'; end if;
  insert into public.leave_requests (hotel_id, user_id, start_date, end_date, kind, reason)
  values (v_hotel, auth.uid(), p_start, p_end, p_kind, nullif(left(btrim(coalesce(p_reason, '')), 300), ''))
  returning id into v_id;
  perform public.notify_managers(v_hotel, 'leave_requested',
    jsonb_build_object('actor', public.actor_name(), 'date', p_start, 'end', p_end, 'kind', p_kind), '/schedule?tab=leave');
  return v_id;
end $$;

create or replace function public.decide_leave(p_leave uuid, p_approve boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_req public.leave_requests;
  d date;
begin
  if not public.is_manager() then raise exception 'HF:forbidden'; end if;
  select * into v_req from public.leave_requests
   where id = p_leave and hotel_id = public.current_hotel_id() for update;
  if v_req.id is null then raise exception 'HF:not_found'; end if;
  if v_req.status <> 'pending' then raise exception 'HF:invalid_state'; end if;

  update public.leave_requests
     set status = case when p_approve then 'approved' else 'rejected' end,
         decided_by = auth.uid(), decided_at = now()
   where id = p_leave;

  if p_approve then
    -- Lança a folga na escala, substituindo turnos de trabalho do período
    delete from public.shifts
     where user_id = v_req.user_id and hotel_id = v_req.hotel_id
       and shift_date between v_req.start_date and v_req.end_date
       and not exists (select 1 from public.shift_swaps s
                        where (s.requester_shift_id = shifts.id or s.target_shift_id = shifts.id)
                          and s.status in ('pending_peer', 'pending_approval'));
    d := v_req.start_date;
    while d <= v_req.end_date loop
      insert into public.shifts (hotel_id, user_id, shift_date, kind, notes, created_by)
      values (v_req.hotel_id, v_req.user_id, d,
              case when v_req.kind = 'vacation' then 'vacation' else 'off' end,
              v_req.reason, auth.uid());
      d := d + 1;
    end loop;
  end if;

  perform public.notify_user(v_req.user_id, case when p_approve then 'leave_approved' else 'leave_rejected' end,
    jsonb_build_object('actor', public.actor_name(), 'date', v_req.start_date, 'end', v_req.end_date), '/schedule?tab=leave');
end $$;

create or replace function public.cancel_leave(p_leave uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.leave_requests set status = 'cancelled'
   where id = p_leave and user_id = auth.uid() and status = 'pending';
  if not found then raise exception 'HF:invalid_state'; end if;
end $$;

create or replace function public.log_hours(
  p_user uuid, p_date date, p_minutes int, p_reason text default null
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_hotel uuid := public.current_hotel_id();
  v_target uuid := coalesce(p_user, v_uid);
  v_manager boolean := public.is_manager();
  v_id uuid;
begin
  if v_hotel is null then raise exception 'HF:no_hotel'; end if;
  if v_target <> v_uid and not v_manager then raise exception 'HF:forbidden'; end if;
  if v_target <> v_uid and not public.is_colleague(v_target) then raise exception 'HF:invalid_member'; end if;
  if p_minutes is null or p_minutes = 0 or abs(p_minutes) > 1440 then raise exception 'HF:invalid_minutes'; end if;

  insert into public.time_entries (hotel_id, user_id, entry_date, minutes, reason, status, created_by, decided_by, decided_at)
  values (v_hotel, v_target, p_date, p_minutes, nullif(left(btrim(coalesce(p_reason, '')), 300), ''),
          case when v_manager then 'approved' else 'pending' end, v_uid,
          case when v_manager then v_uid end, case when v_manager then now() end)
  returning id into v_id;

  if not v_manager then
    perform public.notify_managers(v_hotel, 'hours_logged',
      jsonb_build_object('actor', public.actor_name(), 'date', p_date, 'minutes', p_minutes), '/schedule?tab=hours');
  else
    perform public.notify_user(v_target, 'hours_approved',
      jsonb_build_object('actor', public.actor_name(), 'date', p_date, 'minutes', p_minutes), '/schedule?tab=hours');
  end if;
  return v_id;
end $$;
