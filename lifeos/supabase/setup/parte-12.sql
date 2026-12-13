-- LifeOS — parte 12 de 13. Execute as partes em ordem (01, 02, ...).
-- Supabase → SQL Editor → New query → cole TODO o conteúdo → Run → deve aparecer "Success".

grant execute on function lifeos_private.build_notifications(uuid) to service_role;

create or replace function public.refresh_notifications() returns integer
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'LO:not_authenticated' using errcode = 'P0001'; end if;
  return lifeos_private.build_notifications(auth.uid());
end $$;
revoke all on function public.refresh_notifications() from public, anon;
grant execute on function public.refresh_notifications() to authenticated;

-- Usado somente pela rota de cron no servidor (chave service_role)
create or replace function public.refresh_all_notifications() returns integer
language plpgsql security definer set search_path = '' as $$
declare
  u uuid;
  total int := 0;
begin
  for u in select p.id from public.profiles p loop
    total := total + lifeos_private.build_notifications(u);
  end loop;
  return total;
end $$;
revoke all on function public.refresh_all_notifications() from public, anon, authenticated;
grant execute on function public.refresh_all_notifications() to service_role;

-- ---------------------------------------------------------------------
-- Pesquisa global (respeita RLS: security invoker)
-- ---------------------------------------------------------------------
create or replace function public.global_search(p_query text)
returns table (kind text, id uuid, title text, snippet text, link text, rank real)
language plpgsql stable security invoker set search_path = '' as $$
declare
  q text := left(btrim(coalesce(p_query, '')), 100);
  pat text;
  ts tsquery;
begin
  if char_length(q) < 2 then return; end if;
  pat := '%' || replace(replace(replace(q, '\', '\\'), '%', '\%'), '_', '\_') || '%';
  ts := websearch_to_tsquery('pg_catalog.portuguese', q);
  return query
  (select 'note'::text, n.id, coalesce(nullif(n.title, ''), 'Sem título'),
          left(regexp_replace(n.content, '\s+', ' ', 'g'), 140), '/cerebro/' || n.id,
          (ts_rank(n.search, ts) + case when n.title ilike pat then 1 else 0 end)::real
     from public.notes n
    where n.user_id = auth.uid() and (n.search @@ ts or n.title ilike pat or n.content ilike pat)
    order by 6 desc limit 15)
  union all
  (select 'task', t.id, t.title, coalesce(to_char(t.due_date, 'DD/MM/YYYY'), ''), '/tarefas?task=' || t.id, 0.5::real
     from public.tasks t where t.user_id = auth.uid() and (t.title ilike pat or t.notes ilike pat) limit 10)
  union all
  (select 'transaction', x.id, x.description, lifeos_private.brl(x.amount) || ' · ' || to_char(x.date, 'DD/MM/YYYY'),
          '/financas/lancamentos?id=' || x.id, 0.4::real
     from public.transactions x where x.user_id = auth.uid() and (x.description ilike pat or x.notes ilike pat)
     order by x.date desc limit 10)
  union all
  (select 'project', p.id, p.name, left(coalesce(p.description, ''), 140), '/projetos/' || p.id, 0.8::real
     from public.projects p where p.user_id = auth.uid() and (p.name ilike pat or p.description ilike pat) limit 10)
  union all
  (select 'goal', g.id, g.title, left(coalesce(g.objective, ''), 140), '/metas?goal=' || g.id, 0.7::real
     from public.goals g where g.user_id = auth.uid() and (g.title ilike pat or g.objective ilike pat) limit 10)
  union all
  (select 'prompt', pr.id, pr.title, left(pr.content, 140), '/projetos/prompts?id=' || pr.id, 0.6::real
     from public.prompts pr where pr.user_id = auth.uid() and (pr.title ilike pat or pr.content ilike pat) limit 10)
  union all
  (select 'opportunity', o.id, o.title, left(coalesce(o.description, ''), 140), '/oportunidades?id=' || o.id, 0.5::real
     from public.opportunities o where o.user_id = auth.uid() and (o.title ilike pat or o.description ilike pat) limit 10)
  union all
  (select 'wishlist', w.id, w.name, coalesce(w.store, ''), '/compras?id=' || w.id, 0.4::real
     from public.wishlist_items w where w.user_id = auth.uid() and (w.name ilike pat or w.notes ilike pat) limit 10)
  union all
  (select 'study', s.id, s.subject, left(coalesce(s.goal, ''), 140), '/aprender/estudos?id=' || s.id, 0.5::real
     from public.study_plans s where s.user_id = auth.uid() and (s.subject ilike pat or s.goal ilike pat) limit 10);
end $$;
revoke all on function public.global_search(text) from public, anon;
grant execute on function public.global_search(text) to authenticated;

-- ---------------------------------------------------------------------
-- Exclusão definitiva da conta (todas as tabelas usam ON DELETE CASCADE)
-- Os arquivos do Storage são apagados pelo app antes de chamar esta função.
-- ---------------------------------------------------------------------
create or replace function public.delete_my_account(p_confirm text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'LO:not_authenticated' using errcode = 'P0001'; end if;
  if p_confirm is distinct from 'EXCLUIR' then raise exception 'LO:confirm_required' using errcode = 'P0001'; end if;
  delete from auth.users where id = auth.uid();
end $$;
revoke all on function public.delete_my_account(text) from public, anon;
grant execute on function public.delete_my_account(text) to authenticated;

-- ---------------------------------------------------------------------
-- Storage privado: cada usuário só acessa a própria pasta (<user_id>/...)
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('lifeos-files', 'lifeos-files', false, 10485760, array[
  'image/jpeg', 'image/png', 'image/webp', 'image/gif', 'application/pdf', 'text/plain', 'text/markdown', 'text/csv',
  'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "lifeos files select" on storage.objects;
create policy "lifeos files select" on storage.objects for select to authenticated
  using (bucket_id = 'lifeos-files' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists "lifeos files insert" on storage.objects;
create policy "lifeos files insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'lifeos-files' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists "lifeos files update" on storage.objects;
create policy "lifeos files update" on storage.objects for update to authenticated
  using (bucket_id = 'lifeos-files' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'lifeos-files' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists "lifeos files delete" on storage.objects;
create policy "lifeos files delete" on storage.objects for delete to authenticated
  using (bucket_id = 'lifeos-files' and (storage.foldername(name))[1] = (select auth.uid())::text);
