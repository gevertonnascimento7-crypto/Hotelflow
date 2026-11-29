-- HotelFlow — parte 8 de 8. Execute as partes em ordem (01, 02, ...).
-- Supabase → SQL Editor → New query → cole TODO o conteúdo → Run → deve aparecer "Success".

-- Manutenção: todos abrem chamados; atualizam o autor, o responsável,
-- a equipe de manutenção e os gestores
drop policy if exists maintenance_tickets_insert on public.maintenance_tickets;
create policy maintenance_tickets_insert on public.maintenance_tickets for insert to authenticated
  with check (hotel_id = (select public.current_hotel_id()));
drop policy if exists maintenance_tickets_update on public.maintenance_tickets;
create policy maintenance_tickets_update on public.maintenance_tickets for update to authenticated
  using (hotel_id = (select public.current_hotel_id())
         and (created_by = (select auth.uid()) or assigned_to = (select auth.uid())
              or (select public.current_department()) = 'maintenance' or (select public.is_manager())))
  with check (hotel_id = (select public.current_hotel_id()));
drop policy if exists maintenance_tickets_delete on public.maintenance_tickets;
create policy maintenance_tickets_delete on public.maintenance_tickets for delete to authenticated
  using (hotel_id = (select public.current_hotel_id()) and (select public.is_manager()));

drop policy if exists ticket_comments_insert on public.ticket_comments;
create policy ticket_comments_insert on public.ticket_comments for insert to authenticated
  with check (hotel_id = (select public.current_hotel_id()));
drop policy if exists ticket_comments_delete on public.ticket_comments;
create policy ticket_comments_delete on public.ticket_comments for delete to authenticated
  using (hotel_id = (select public.current_hotel_id())
         and (author_id = (select auth.uid()) or (select public.is_manager())));

-- Achados e perdidos
drop policy if exists lost_items_insert on public.lost_items;
create policy lost_items_insert on public.lost_items for insert to authenticated
  with check (hotel_id = (select public.current_hotel_id()));
drop policy if exists lost_items_update on public.lost_items;
create policy lost_items_update on public.lost_items for update to authenticated
  using (hotel_id = (select public.current_hotel_id()))
  with check (hotel_id = (select public.current_hotel_id()));
drop policy if exists lost_items_delete on public.lost_items;
create policy lost_items_delete on public.lost_items for delete to authenticated
  using (hotel_id = (select public.current_hotel_id()) and (select public.is_manager()));

-- Treinamento: cada um registra o próprio progresso; gestores veem a equipe
drop policy if exists training_progress_select on public.training_progress;
create policy training_progress_select on public.training_progress for select to authenticated
  using (hotel_id = (select public.current_hotel_id())
         and (user_id = (select auth.uid()) or (select public.is_manager())));
drop policy if exists training_progress_insert on public.training_progress;
create policy training_progress_insert on public.training_progress for insert to authenticated
  with check (hotel_id = (select public.current_hotel_id()) and user_id = (select auth.uid()));
drop policy if exists training_progress_update on public.training_progress;
create policy training_progress_update on public.training_progress for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- =====================================================================
-- Privilégios
-- =====================================================================
revoke all on public.shifts, public.shift_swaps, public.leave_requests, public.time_entries,
  public.checklist_templates, public.checklist_runs, public.maintenance_tickets, public.ticket_comments,
  public.lost_items, public.guide_items, public.phrases, public.training_modules,
  public.training_progress, public.service_scripts from anon;

revoke insert, update, delete on public.shift_swaps, public.leave_requests, public.time_entries from authenticated;
grant select on public.shift_swaps, public.leave_requests, public.time_entries to authenticated;
grant select, insert, update, delete on public.shifts, public.checklist_templates, public.checklist_runs,
  public.maintenance_tickets, public.ticket_comments, public.lost_items, public.guide_items, public.phrases,
  public.training_modules, public.training_progress, public.service_scripts to authenticated;
-- =====================================================================
-- HotelFlow — 003: fotos (Storage), tempo real e privilégios de funções
-- =====================================================================

-- ---------- Storage: bucket privado, uma pasta por hotel --------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('hotel-files', 'hotel-files', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "hotelflow files select" on storage.objects;
create policy "hotelflow files select" on storage.objects for select to authenticated
  using (bucket_id = 'hotel-files'
         and (storage.foldername(name))[1] = (select public.current_hotel_id())::text);

drop policy if exists "hotelflow files insert" on storage.objects;
create policy "hotelflow files insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'hotel-files'
              and (storage.foldername(name))[1] = (select public.current_hotel_id())::text);

drop policy if exists "hotelflow files delete" on storage.objects;
create policy "hotelflow files delete" on storage.objects for delete to authenticated
  using (bucket_id = 'hotel-files'
         and (storage.foldername(name))[1] = (select public.current_hotel_id())::text
         and ((select public.is_manager()) or owner_id = (select auth.uid())::text));

-- ---------- Realtime -------------------------------------------------
do $$
declare t text;
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    create publication supabase_realtime;
  end if;
  foreach t in array array['maintenance_tickets', 'ticket_comments', 'notifications', 'checklist_runs']
  loop
    if not exists (select 1 from pg_publication_tables
                    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

-- ---------- Privilégios de funções ------------------------------------
-- Nada é executável por visitantes anônimos. Usuários autenticados só
-- acessam as funções de contexto (usadas pelas políticas) e as RPCs.
revoke execute on all functions in schema public from public, anon, authenticated;

grant execute on function
  public.current_hotel_id(),
  public.current_member_role(),
  public.current_department(),
  public.is_manager(),
  public.is_admin(),
  public.is_colleague(uuid),
  public.create_hotel(text, text),
  public.join_hotel(text, text),
  public.get_invite_code(),
  public.regenerate_invite_code(),
  public.update_member(uuid, text, text, boolean),
  public.remove_member(uuid),
  public.mark_notifications_read(uuid[]),
  public.request_swap(uuid, uuid, uuid, text),
  public.respond_swap(uuid, boolean),
  public.decide_swap(uuid, boolean, text),
  public.cancel_swap(uuid),
  public.request_leave(date, date, text, text),
  public.decide_leave(uuid, boolean),
  public.cancel_leave(uuid),
  public.log_hours(uuid, date, int, text),
  public.decide_hours(uuid, boolean),
  public.delete_hours(uuid),
  public.save_push_subscription(text, text, text, text)
to authenticated;

grant execute on all functions in schema public to service_role;

-- Novas tabelas criadas no futuro não ficam abertas para anônimos
alter default privileges in schema public revoke all on tables from anon;
alter default privileges in schema public revoke execute on functions from anon;
