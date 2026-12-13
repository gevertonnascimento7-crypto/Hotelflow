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

-- Gera as notificações internas de um usuário (sem duplicar: dedupe_key único)
create or replace function lifeos_private.build_notifications(p_uid uuid) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  tz text;
  prefs jsonb;
  today date;
  local_now timestamp;
  dow int;
  total int := 0;
  c int;
  pending_habits int;
  plan_names text;
  job record;
  cards int;
begin
  select coalesce(p.timezone, 'America/Bahia'), coalesce(p.settings -> 'notifications', '{}'::jsonb)
    into tz, prefs from public.profiles p where p.id = p_uid;
  if not found then return 0; end if;
  if coalesce((prefs ->> 'all_enabled')::boolean, true) = false then return 0; end if;
  local_now := now() at time zone tz;
  today := local_now::date;
  dow := extract(dow from today)::int;

  -- Contas a vencer e atrasadas
  if coalesce((prefs -> 'bills' ->> 'enabled')::boolean, true) then
    insert into public.notifications (user_id, kind, title, body, link, due_at, dedupe_key)
    select p_uid, 'bill',
      case when t.date < today then 'Conta atrasada' when t.date = today then 'Conta vence hoje' else 'Conta a vencer' end,
      left(t.description, 120) || ' · ' || lifeos_private.brl(t.amount) || ' · ' || to_char(t.date, 'DD/MM/YYYY'),
      '/financas/contas', (t.date::timestamp at time zone tz),
      'bill:' || t.id || ':' || t.date || ':' || case when t.date < today then 'late' when t.date = today then 'today' else 'soon' end
    from public.transactions t
    where t.user_id = p_uid and t.kind = 'expense' and t.status = 'pending'
      and t.date between today - 60 and today + least(greatest(coalesce((prefs -> 'bills' ->> 'days_before')::int, 3), 0), 30)
    on conflict (user_id, dedupe_key) do nothing;
    get diagnostics c = row_count; total := total + c;
  end if;

  -- Tarefas do dia e atrasadas
  if coalesce((prefs -> 'tasks' ->> 'enabled')::boolean, true) then
    insert into public.notifications (user_id, kind, title, body, link, due_at, dedupe_key)
    select p_uid, 'task', case when t.due_date < today then 'Tarefa atrasada' else 'Tarefa para hoje' end,
      left(t.title, 160), '/meu-dia', (t.due_date::timestamp at time zone tz), 'task:' || t.id || ':' || t.due_date
    from public.tasks t
    where t.user_id = p_uid and t.status <> 'done' and t.parent_id is null and t.due_date between today - 30 and today
    on conflict (user_id, dedupe_key) do nothing;
    get diagnostics c = row_count; total := total + c;
  end if;

  -- Compromissos de hoje (inclui recorrentes)
  if coalesce((prefs -> 'events' ->> 'enabled')::boolean, true) then
    insert into public.notifications (user_id, kind, title, body, link, due_at, dedupe_key)
    select p_uid, 'event', 'Compromisso hoje',
      left(e.title, 120) || case when e.all_day then ' · dia todo' else ' · ' || to_char(e.start_at at time zone tz, 'HH24:MI') end,
      '/agenda', ((today + (e.start_at at time zone tz)::time) at time zone tz), 'event:' || e.id || ':' || today
    from public.events e
    where e.user_id = p_uid
      and (e.start_at at time zone tz)::date <= today
      and (e.recurrence_until is null or e.recurrence_until >= today)
      and (
        ((e.start_at at time zone tz)::date = today)
        or e.recurrence = 'daily'
        or (e.recurrence = 'weekly' and extract(dow from (e.start_at at time zone tz)) = dow)
        or (e.recurrence = 'monthly' and extract(day from (e.start_at at time zone tz)) = extract(day from today))
        or (e.recurrence = 'yearly' and to_char(e.start_at at time zone tz, 'MM-DD') = to_char(today, 'MM-DD')))
    on conflict (user_id, dedupe_key) do nothing;
    get diagnostics c = row_count; total := total + c;
  end if;

  -- Hábitos pendentes (após o horário configurado)
  if coalesce((prefs -> 'habits' ->> 'enabled')::boolean, true)
     and local_now::time >= coalesce((prefs -> 'habits' ->> 'time')::time, '20:00') then
    select count(*) into pending_habits from public.habits h
    where h.user_id = p_uid and not h.archived and dow = any (h.days)
      and coalesce((select l.count from public.habit_logs l where l.habit_id = h.id and l.date = today), 0) < h.target_count;
    if pending_habits > 0 then
      insert into public.notifications (user_id, kind, title, body, link, dedupe_key)
      values (p_uid, 'habit', 'Hábitos de hoje',
        pending_habits || case when pending_habits = 1 then ' hábito pendente. Um pequeno passo já conta.' else ' hábitos pendentes. Um pequeno passo já conta.' end,
        '/habitos', 'habits:' || today)
      on conflict (user_id, dedupe_key) do nothing;
      get diagnostics c = row_count; total := total + c;
    end if;
  end if;

  -- Treino programado para hoje
  if coalesce((prefs -> 'workouts' ->> 'enabled')::boolean, true) then
    select string_agg(w.name, ', ' order by w.position) into plan_names from public.workout_plans w
    where w.user_id = p_uid and w.active and dow = any (w.days);
    if plan_names is not null and not exists (
      select 1 from public.workout_sessions s where s.user_id = p_uid and s.date = today) then
      insert into public.notifications (user_id, kind, title, body, link, dedupe_key)
      values (p_uid, 'workout', 'Treino de hoje', left(plan_names, 400), '/saude/treinos', 'workout:' || today)
      on conflict (user_id, dedupe_key) do nothing;
      get diagnostics c = row_count; total := total + c;
    end if;
  end if;

  -- Expediente de trabalho
  if coalesce((prefs -> 'work' ->> 'enabled')::boolean, true) then
    for job in select * from public.jobs j where j.user_id = p_uid and j.is_current and j.start_time is not null loop
      if (job.schedule_type = '12x36' and job.cycle_start is not null and mod(today - job.cycle_start, 2) = 0)
         or (job.schedule_type <> '12x36' and dow = any (job.work_days)) then
        if not exists (select 1 from public.work_logs w where w.job_id = job.id and w.date = today and w.kind <> 'work') then
          insert into public.notifications (user_id, kind, title, body, link, dedupe_key)
          values (p_uid, 'work', 'Expediente hoje',
            left(job.company, 100) || ' · ' || to_char(job.start_time, 'HH24:MI') || coalesce('–' || to_char(job.end_time, 'HH24:MI'), ''),
            '/carreira/ponto', 'work:' || job.id || ':' || today)
          on conflict (user_id, dedupe_key) do nothing;
          get diagnostics c = row_count; total := total + c;
        end if;
      end if;
    end loop;
  end if;

  -- Prazos de metas
  if coalesce((prefs -> 'goals' ->> 'enabled')::boolean, true) then
    insert into public.notifications (user_id, kind, title, body, link, dedupe_key)
    select p_uid, 'goal', case when g.deadline < today then 'Prazo de meta vencido' else 'Prazo de meta próximo' end,
      left(g.title, 120) || ' · ' || to_char(g.deadline, 'DD/MM/YYYY'), '/metas',
      'goal:' || g.id || ':' || g.deadline || ':' || case when g.deadline < today then 'late' else 'soon' end
    from public.goals g
    where g.user_id = p_uid and g.status = 'active' and g.deadline is not null
      and g.deadline between today - 7 and today + least(greatest(coalesce((prefs -> 'goals' ->> 'days_before')::int, 7), 0), 60)
    on conflict (user_id, dedupe_key) do nothing;
    get diagnostics c = row_count; total := total + c;
  end if;

  -- Prazos de projetos
  if coalesce((prefs -> 'projects' ->> 'enabled')::boolean, true) then
    insert into public.notifications (user_id, kind, title, body, link, dedupe_key)
    select p_uid, 'project', case when p.deadline < today then 'Projeto atrasado' else 'Prazo de projeto próximo' end,
      left(p.name, 120) || ' · ' || to_char(p.deadline, 'DD/MM/YYYY'), '/projetos/' || p.id,
      'project:' || p.id || ':' || p.deadline || ':' || case when p.deadline < today then 'late' else 'soon' end
    from public.projects p
    where p.user_id = p_uid and p.status in ('planning', 'active') and p.deadline is not null
      and p.deadline between today - 30 and today + least(greatest(coalesce((prefs -> 'projects' ->> 'days_before')::int, 3), 0), 60)
    on conflict (user_id, dedupe_key) do nothing;
    get diagnostics c = row_count; total := total + c;
  end if;

  -- Estudos: revisões de flashcards
  if coalesce((prefs -> 'study' ->> 'enabled')::boolean, true) then
    select count(*) into cards from public.flashcards f where f.user_id = p_uid and f.due_date <= today;
    if cards > 0 then
      insert into public.notifications (user_id, kind, title, body, link, dedupe_key)
      values (p_uid, 'study', 'Revisão de flashcards', cards || ' cartão(ões) para revisar hoje.', '/aprender/flashcards', 'cards:' || today)
      on conflict (user_id, dedupe_key) do nothing;
      get diagnostics c = row_count; total := total + c;
    end if;
  end if;

  delete from public.notifications n where n.user_id = p_uid and n.created_at < now() - interval '90 days';
  return total;
end $$;
revoke all on function lifeos_private.build_notifications(uuid) from public, anon, authenticated;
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
