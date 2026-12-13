-- LifeOS — parte 5 de 13. Execute as partes em ordem (01, 02, ...).
-- Supabase → SQL Editor → New query → cole TODO o conteúdo → Run → deve aparecer "Success".

-- Evolução patrimonial: uma fotografia por mês (calculada no servidor)
create table if not exists public.net_worth_snapshots (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  month date not null check (extract(day from month) = 1),
  cash numeric(16, 2) not null,
  investments numeric(16, 2) not null,
  debts numeric(16, 2) not null,
  net_worth numeric(16, 2) not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, month)
);
select lifeos_private.setup_owned_table('public.net_worth_snapshots');

-- Data local do usuário (fuso do perfil)
create or replace function lifeos_private.user_today(p_uid uuid) returns date
language sql stable security definer set search_path = '' as $$
  select (now() at time zone coalesce((select p.timezone from public.profiles p
    where p.id = p_uid and (p_uid = auth.uid() or auth.role() = 'service_role' or auth.uid() is null)), 'America/Bahia'))::date;
$$;

-- Gera os lançamentos das recorrências até p_until (sem duplicar)
create or replace function public.generate_recurrences(p_until date default null) returns integer
language plpgsql security invoker set search_path = '' as $$
declare
  r public.recurrences;
  d date;
  n integer;
  total integer := 0;
  lim date := coalesce(p_until, (lifeos_private.user_today(auth.uid()) + interval '45 days')::date);
  ins integer;
begin
  if auth.uid() is null then raise exception 'LO:not_authenticated' using errcode = 'P0001'; end if;
  if lim > lifeos_private.user_today(auth.uid()) + 400 then lim := lifeos_private.user_today(auth.uid()) + 400; end if;
  for r in select * from public.recurrences where user_id = auth.uid() and active loop
    n := 0;
    loop
      d := case r.frequency
        when 'weekly' then r.start_date + (n * 7 * r.interval_count)
        when 'monthly' then (r.start_date + make_interval(months => n * r.interval_count))::date
        else (r.start_date + make_interval(years => n * r.interval_count))::date end;
      exit when d > lim or (r.end_date is not null and d > r.end_date) or n > 2000;
      if r.generated_until is null or d > r.generated_until then
        insert into public.transactions (user_id, kind, amount, description, date, status, is_fixed, category_id, account_id, recurrence_id)
        values (r.user_id, r.kind, r.amount, r.description, d, 'pending', r.is_fixed, r.category_id, r.account_id, r.id)
        on conflict (recurrence_id, date) where recurrence_id is not null do nothing;
        get diagnostics ins = row_count;
        total := total + ins;
      end if;
      n := n + 1;
    end loop;
    update public.recurrences set generated_until = greatest(coalesce(generated_until, lim), lim) where id = r.id;
  end loop;
  return total;
end $$;

-- Saldo atual (contas incluídas no saldo)
create or replace function public.account_balances() returns table (account_id uuid, name text, type text, balance numeric)
language sql stable security invoker set search_path = '' as $$
  select a.id, a.name, a.type,
    a.initial_balance
    + coalesce((select sum(case
        when t.kind = 'income' and t.account_id = a.id then t.amount
        when t.kind = 'expense' and t.account_id = a.id then -t.amount
        when t.kind = 'transfer' and t.account_id = a.id then -t.amount
        when t.kind = 'transfer' and t.to_account_id = a.id then t.amount
        else 0 end)
      from public.transactions t
      where t.user_id = a.user_id and t.status = 'paid' and (t.account_id = a.id or t.to_account_id = a.id)), 0)
  from public.accounts a
  where a.user_id = auth.uid() and not a.archived
  order by a.name;
$$;

-- Registra (ou atualiza) a fotografia patrimonial do mês corrente
create or replace function public.snapshot_net_worth() returns public.net_worth_snapshots
language plpgsql security invoker set search_path = '' as $$
declare
  m date := date_trunc('month', lifeos_private.user_today(auth.uid()))::date;
  v_cash numeric;
  v_inv numeric;
  v_debts numeric;
  result public.net_worth_snapshots;
begin
  if auth.uid() is null then raise exception 'LO:not_authenticated' using errcode = 'P0001'; end if;
  select coalesce(sum(b.balance), 0) into v_cash from public.account_balances() b
    join public.accounts a on a.id = b.account_id where a.include_in_balance;
  select coalesce(sum(current_value), 0) into v_inv from public.assets where user_id = auth.uid();
  select coalesce(sum(balance), 0) into v_debts from public.debts where user_id = auth.uid() and status <> 'paid';
  insert into public.net_worth_snapshots (user_id, month, cash, investments, debts, net_worth)
  values (auth.uid(), m, v_cash, v_inv, v_debts, v_cash + v_inv - v_debts)
  on conflict (user_id, month) do update
    set cash = excluded.cash, investments = excluded.investments, debts = excluded.debts, net_worth = excluded.net_worth
  returning * into result;
  return result;
end $$;

revoke all on function public.generate_recurrences(date) from public, anon;
revoke all on function public.account_balances() from public, anon;
revoke all on function public.snapshot_net_worth() from public, anon;
grant execute on function public.generate_recurrences(date) to authenticated;
grant execute on function public.account_balances() to authenticated;
grant execute on function public.snapshot_net_worth() to authenticated;
revoke all on function lifeos_private.user_today(uuid) from public, anon;
grant execute on function lifeos_private.user_today(uuid) to authenticated, service_role;
-- LifeOS — produtividade: tarefas, compromissos, hábitos, planos de estudo e registro de tempo.

create table if not exists public.tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 200),
  notes text check (char_length(notes) <= 4000),
  area text not null default 'personal' check (area in ('personal', 'professional', 'financial', 'educational', 'health', 'other')),
  priority smallint not null default 2 check (priority between 1 and 3),
  status text not null default 'todo' check (status in ('todo', 'doing', 'done')),
  due_date date,
  due_time time,
  reminder_at timestamptz,
  done_at timestamptz,
  parent_id uuid,
  project_id uuid,
  stage_id uuid,
  goal_id uuid,
  recurrence text check (recurrence in ('daily', 'weekdays', 'weekly', 'monthly')),
  estimate_min integer check (estimate_min is null or estimate_min between 1 and 1440),
  position integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  check (parent_id is null or parent_id <> id),
  foreign key (parent_id, user_id) references public.tasks (id, user_id) on delete cascade,
  foreign key (project_id, user_id) references public.projects (id, user_id) on delete cascade,
  foreign key (stage_id, user_id) references public.project_stages (id, user_id) on delete set null (stage_id),
  foreign key (goal_id, user_id) references public.goals (id, user_id) on delete set null (goal_id)
);
select lifeos_private.setup_owned_table('public.tasks');
create index if not exists tasks_user_due_idx on public.tasks (user_id, status, due_date);
create index if not exists tasks_project_idx on public.tasks (project_id) where project_id is not null;
create index if not exists tasks_parent_idx on public.tasks (parent_id) where parent_id is not null;

-- Conclusão: registra a data e cria a próxima ocorrência das tarefas recorrentes
create or replace function lifeos_private.task_status_change() returns trigger
language plpgsql set search_path = '' as $$
declare
  next_due date;
begin
  if new.status = 'done' and (tg_op = 'INSERT' or old.status <> 'done') then
    new.done_at := coalesce(new.done_at, now());
  elsif new.status <> 'done' then
    new.done_at := null;
  end if;
  return new;
end $$;
drop trigger if exists task_status_change on public.tasks;
create trigger task_status_change before insert or update on public.tasks
  for each row execute function lifeos_private.task_status_change();
