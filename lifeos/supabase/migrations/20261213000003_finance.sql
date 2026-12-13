-- LifeOS — finanças: recorrências, lista de desejos, lançamentos, dívidas, patrimônio.

create table if not exists public.recurrences (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null check (kind in ('income', 'expense')),
  description text not null check (char_length(btrim(description)) between 1 and 200),
  amount numeric(14, 2) not null check (amount > 0 and amount < 1e12),
  category_id uuid,
  account_id uuid,
  frequency text not null default 'monthly' check (frequency in ('weekly', 'monthly', 'yearly')),
  interval_count smallint not null default 1 check (interval_count between 1 and 24),
  start_date date not null,
  end_date date,
  is_fixed boolean not null default true,
  active boolean not null default true,
  generated_until date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  check (end_date is null or end_date >= start_date),
  foreign key (category_id, user_id) references public.categories (id, user_id) on delete set null (category_id),
  foreign key (account_id, user_id) references public.accounts (id, user_id) on delete set null (account_id)
);
select lifeos_private.setup_owned_table('public.recurrences');

-- Compras planejadas
create table if not exists public.wishlist_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 140),
  category text check (char_length(category) <= 60),
  priority smallint not null default 2 check (priority between 1 and 3),
  target_price numeric(14, 2) check (target_price is null or target_price >= 0),
  status text not null default 'wanted' check (status in ('wanted', 'planned', 'bought', 'dropped')),
  url text check (url is null or (url ~* '^https?://' and char_length(url) <= 1000)),
  notes text check (char_length(notes) <= 2000),
  goal_id uuid,
  bought_on date,
  bought_price numeric(14, 2) check (bought_price is null or bought_price >= 0),
  store text check (char_length(store) <= 100),
  warranty_until date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (goal_id, user_id) references public.goals (id, user_id) on delete set null (goal_id)
);
select lifeos_private.setup_owned_table('public.wishlist_items');

create table if not exists public.price_records (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  item_id uuid not null,
  store text not null check (char_length(btrim(store)) between 1 and 100),
  price numeric(14, 2) not null check (price >= 0),
  installments smallint not null default 1 check (installments between 1 and 72),
  installment_value numeric(14, 2) check (installment_value is null or installment_value >= 0),
  shipping numeric(14, 2) not null default 0 check (shipping >= 0),
  url text check (url is null or (url ~* '^https?://' and char_length(url) <= 1000)),
  recorded_on date not null default current_date,
  notes text check (char_length(notes) <= 500),
  created_at timestamptz not null default now(),
  foreign key (item_id, user_id) references public.wishlist_items (id, user_id) on delete cascade
);
select lifeos_private.setup_owned_table('public.price_records');
create index if not exists price_records_item_idx on public.price_records (item_id, recorded_on);

-- Lançamentos (receitas, despesas e transferências)
create table if not exists public.transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null check (kind in ('income', 'expense', 'transfer')),
  amount numeric(14, 2) not null check (amount > 0 and amount < 1e12),
  description text not null check (char_length(btrim(description)) between 1 and 200),
  date date not null,
  status text not null default 'paid' check (status in ('paid', 'pending')),
  paid_at date,
  is_fixed boolean not null default false,
  category_id uuid,
  account_id uuid,
  to_account_id uuid,
  recurrence_id uuid,
  installment_group uuid,
  installment_number smallint check (installment_number is null or installment_number between 1 and 480),
  installment_total smallint check (installment_total is null or installment_total between 1 and 480),
  project_id uuid,
  goal_id uuid,
  wishlist_id uuid,
  notes text check (char_length(notes) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  check (kind <> 'transfer' or (account_id is not null and to_account_id is not null and account_id <> to_account_id)),
  check ((installment_number is null) = (installment_total is null) and (installment_number is null or installment_number <= installment_total)),
  foreign key (category_id, user_id) references public.categories (id, user_id) on delete set null (category_id),
  foreign key (account_id, user_id) references public.accounts (id, user_id) on delete set null (account_id),
  foreign key (to_account_id, user_id) references public.accounts (id, user_id) on delete set null (to_account_id),
  foreign key (recurrence_id, user_id) references public.recurrences (id, user_id) on delete set null (recurrence_id),
  foreign key (project_id, user_id) references public.projects (id, user_id) on delete set null (project_id),
  foreign key (goal_id, user_id) references public.goals (id, user_id) on delete set null (goal_id),
  foreign key (wishlist_id, user_id) references public.wishlist_items (id, user_id) on delete set null (wishlist_id)
);
select lifeos_private.setup_owned_table('public.transactions');
create index if not exists transactions_user_date_idx on public.transactions (user_id, date desc);
create index if not exists transactions_project_idx on public.transactions (project_id) where project_id is not null;
create unique index if not exists transactions_recurrence_date_uq on public.transactions (recurrence_id, date)
  where recurrence_id is not null;

-- Pagamento registra a data automaticamente
create or replace function lifeos_private.transaction_paid_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.status = 'paid' and new.paid_at is null then new.paid_at := least(current_date, new.date); end if;
  if new.status = 'pending' then new.paid_at := null; end if;
  if new.kind = 'transfer' then new.category_id := null; end if;
  return new;
end $$;
drop trigger if exists transaction_paid_at on public.transactions;
create trigger transaction_paid_at before insert or update on public.transactions
  for each row execute function lifeos_private.transaction_paid_at();

-- Dívidas
create table if not exists public.debts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 120),
  creditor text check (char_length(creditor) <= 120),
  original_amount numeric(14, 2) check (original_amount is null or original_amount >= 0),
  balance numeric(14, 2) not null check (balance >= 0),
  monthly_rate numeric(6, 3) not null default 0 check (monthly_rate between 0 and 100),
  min_payment numeric(14, 2) check (min_payment is null or min_payment >= 0),
  due_day smallint check (due_day between 1 and 31),
  status text not null default 'active' check (status in ('active', 'paid', 'negotiating')),
  notes text check (char_length(notes) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
select lifeos_private.setup_owned_table('public.debts');

-- Investimentos e bens (patrimônio)
create table if not exists public.assets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 120),
  type text not null default 'outro' check (type in (
    'tesouro', 'cdb', 'lci_lca', 'renda_fixa', 'fundo_imobiliario', 'etf', 'acao', 'cripto',
    'poupanca', 'previdencia', 'imovel', 'veiculo', 'outro')),
  institution text check (char_length(institution) <= 120),
  invested numeric(14, 2) not null default 0 check (invested >= 0),
  current_value numeric(14, 2) not null default 0 check (current_value >= 0),
  liquidity text check (char_length(liquidity) <= 60),
  maturity_date date,
  value_date date not null default current_date,
  notes text check (char_length(notes) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
select lifeos_private.setup_owned_table('public.assets');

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
