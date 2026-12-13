-- LifeOS — parte 11 de 13. Execute as partes em ordem (01, 02, ...).
-- Supabase → SQL Editor → New query → cole TODO o conteúdo → Run → deve aparecer "Success".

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
