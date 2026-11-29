-- HotelFlow — parte 7 de 8. Execute as partes em ordem (01, 02, ...).
-- Supabase → SQL Editor → New query → cole TODO o conteúdo → Run → deve aparecer "Success".

create or replace function public.decide_hours(p_entry uuid, p_approve boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare v_e public.time_entries;
begin
  if not public.is_manager() then raise exception 'HF:forbidden'; end if;
  select * into v_e from public.time_entries
   where id = p_entry and hotel_id = public.current_hotel_id() for update;
  if v_e.id is null then raise exception 'HF:not_found'; end if;
  if v_e.status <> 'pending' then raise exception 'HF:invalid_state'; end if;
  update public.time_entries
     set status = case when p_approve then 'approved' else 'rejected' end,
         decided_by = auth.uid(), decided_at = now()
   where id = p_entry;
  perform public.notify_user(v_e.user_id, case when p_approve then 'hours_approved' else 'hours_rejected' end,
    jsonb_build_object('actor', public.actor_name(), 'date', v_e.entry_date, 'minutes', v_e.minutes), '/schedule?tab=hours');
end $$;

create or replace function public.delete_hours(p_entry uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  delete from public.time_entries
   where id = p_entry and hotel_id = public.current_hotel_id()
     and ((user_id = auth.uid() and status = 'pending') or public.is_manager());
  if not found then raise exception 'HF:forbidden'; end if;
end $$;

-- Assinatura de push: o mesmo navegador pode trocar de usuário
create or replace function public.save_push_subscription(
  p_endpoint text, p_p256dh text, p_auth text, p_user_agent text default null
) returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'HF:not_authenticated'; end if;
  if p_endpoint is null or p_endpoint not like 'https://%' then raise exception 'HF:invalid_subscription'; end if;
  delete from public.push_subscriptions where endpoint = p_endpoint;
  insert into public.push_subscriptions (user_id, endpoint, p256dh, auth, user_agent)
  values (auth.uid(), p_endpoint, p_p256dh, p_auth, left(p_user_agent, 300));
end $$;

-- =====================================================================
-- Conteúdo inicial de cada hotel (modelo de checklist no idioma do admin)
-- =====================================================================
create or replace function public.seed_hotel_defaults(p_hotel uuid, p_locale text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_name text;
  v_items text[];
begin
  if exists (select 1 from public.checklist_templates where hotel_id = p_hotel) then return; end if;
  if p_locale = 'en' then
    v_name := 'Standard room cleaning';
    v_items := array['Open curtains and ventilate', 'Remove trash and used linen', 'Make the bed with fresh linen',
      'Dust furniture and surfaces', 'Clean and disinfect bathroom', 'Replace towels and amenities',
      'Check minibar and restock', 'Vacuum and mop the floor', 'Test lights, TV and A/C',
      'Check for guest belongings left behind', 'Report damages to maintenance', 'Final look and close the door'];
  elsif p_locale = 'es' then
    v_name := 'Limpieza estándar de habitación';
    v_items := array['Abrir cortinas y ventilar', 'Retirar basura y ropa de cama usada', 'Tender la cama con ropa limpia',
      'Quitar el polvo de muebles y superficies', 'Limpiar y desinfectar el baño', 'Reponer toallas y amenities',
      'Revisar y reponer el minibar', 'Aspirar y fregar el piso', 'Probar luces, TV y aire acondicionado',
      'Verificar objetos olvidados por el huésped', 'Informar daños a mantenimiento', 'Revisión final y cerrar la puerta'];
  else
    v_name := 'Arrumação padrão do quarto';
    v_items := array['Abrir cortinas e ventilar', 'Retirar lixo e enxoval usado', 'Arrumar a cama com enxoval limpo',
      'Tirar o pó de móveis e superfícies', 'Limpar e higienizar o banheiro', 'Repor toalhas e amenities',
      'Conferir e repor o frigobar', 'Aspirar e passar pano no piso', 'Testar luzes, TV e ar-condicionado',
      'Verificar objetos esquecidos pelo hóspede', 'Comunicar avarias à manutenção', 'Conferência final e fechar a porta'];
  end if;
  insert into public.checklist_templates (hotel_id, name, items)
  values (p_hotel, v_name, (select jsonb_agg(x) from unnest(v_items) as x));
end $$;

-- =====================================================================
-- Políticas RLS
-- =====================================================================
alter table public.shifts enable row level security;
alter table public.shift_swaps enable row level security;
alter table public.leave_requests enable row level security;
alter table public.time_entries enable row level security;
alter table public.checklist_templates enable row level security;
alter table public.checklist_runs enable row level security;
alter table public.maintenance_tickets enable row level security;
alter table public.ticket_comments enable row level security;
alter table public.lost_items enable row level security;
alter table public.guide_items enable row level security;
alter table public.phrases enable row level security;
alter table public.training_modules enable row level security;
alter table public.training_progress enable row level security;
alter table public.service_scripts enable row level security;

-- Leitura: qualquer membro ativo do mesmo hotel
do $$
declare t text;
begin
  foreach t in array array['shifts', 'checklist_templates', 'checklist_runs', 'maintenance_tickets',
                           'ticket_comments', 'lost_items', 'guide_items', 'phrases',
                           'training_modules', 'service_scripts']
  loop
    execute format('drop policy if exists %I on public.%I', t || '_select', t);
    execute format('create policy %I on public.%I for select to authenticated
                    using (hotel_id = (select public.current_hotel_id()))', t || '_select', t);
  end loop;
end $$;

-- Escrita somente por gestores (conteúdo administrado)
do $$
declare t text;
begin
  foreach t in array array['checklist_templates', 'guide_items', 'phrases', 'training_modules', 'service_scripts']
  loop
    execute format('drop policy if exists %I on public.%I', t || '_write', t);
    execute format('create policy %I on public.%I for all to authenticated
                    using (hotel_id = (select public.current_hotel_id()) and (select public.is_manager()))
                    with check (hotel_id = (select public.current_hotel_id()) and (select public.is_manager()))',
                   t || '_write', t);
  end loop;
end $$;

-- Escala: gestores criam/alteram; o colaborador precisa ser do mesmo hotel
drop policy if exists shifts_write on public.shifts;
create policy shifts_write on public.shifts for all to authenticated
  using (hotel_id = (select public.current_hotel_id()) and (select public.is_manager()))
  with check (hotel_id = (select public.current_hotel_id()) and (select public.is_manager())
              and public.is_colleague(user_id));

-- Trocas: envolvidos e gestores (escrita apenas via RPC)
drop policy if exists shift_swaps_select on public.shift_swaps;
create policy shift_swaps_select on public.shift_swaps for select to authenticated
  using (hotel_id = (select public.current_hotel_id())
         and (requester_id = (select auth.uid()) or target_id = (select auth.uid()) or (select public.is_manager())));

-- Folgas e banco de horas: o próprio colaborador e gestores (escrita via RPC)
drop policy if exists leave_requests_select on public.leave_requests;
create policy leave_requests_select on public.leave_requests for select to authenticated
  using (hotel_id = (select public.current_hotel_id())
         and (user_id = (select auth.uid()) or (select public.is_manager())));
drop policy if exists time_entries_select on public.time_entries;
create policy time_entries_select on public.time_entries for select to authenticated
  using (hotel_id = (select public.current_hotel_id())
         and (user_id = (select auth.uid()) or (select public.is_manager())));

-- Governança
drop policy if exists checklist_runs_insert on public.checklist_runs;
create policy checklist_runs_insert on public.checklist_runs for insert to authenticated
  with check (hotel_id = (select public.current_hotel_id()));
drop policy if exists checklist_runs_update on public.checklist_runs;
create policy checklist_runs_update on public.checklist_runs for update to authenticated
  using (hotel_id = (select public.current_hotel_id())
         and (created_by = (select auth.uid()) or (select public.is_manager())))
  with check (hotel_id = (select public.current_hotel_id()));
drop policy if exists checklist_runs_delete on public.checklist_runs;
create policy checklist_runs_delete on public.checklist_runs for delete to authenticated
  using (hotel_id = (select public.current_hotel_id())
         and ((select public.is_manager()) or (created_by = (select auth.uid()) and status = 'in_progress')));
