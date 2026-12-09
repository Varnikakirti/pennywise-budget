-- Pennywise: run once in a NEW Supabase project (SQL Editor -> New query -> paste -> Run)
create type public.txn_type as enum ('income','expense');
create type public.payment_method as enum ('cash','upi','debit_card','credit_card','bank_transfer','other');
create type public.recur_frequency as enum ('weekly','monthly','yearly');

-- PROFILES
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '' check (char_length(full_name) <= 100),
  avatar_url text,
  preferred_currency text not null default 'INR' check (char_length(preferred_currency) = 3),
  monthly_income_paise bigint check (monthly_income_paise is null or monthly_income_paise >= 0),
  monthly_budget_paise bigint check (monthly_budget_paise is null or monthly_budget_paise >= 0),
  onboarded boolean not null default false,
  notify_budget boolean not null default true,
  notify_recurring boolean not null default true,
  notify_goals boolean not null default true,
  notify_reports boolean not null default true,
  created_at timestamptz not null default now()
);
grant select, insert, update on public.profiles to authenticated;
grant all on public.profiles to service_role;
alter table public.profiles enable row level security;
create policy "Own profile read" on public.profiles for select to authenticated using (id = auth.uid());
create policy "Own profile insert" on public.profiles for insert to authenticated with check (id = auth.uid());
create policy "Own profile update" on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

-- CATEGORIES
create table public.categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 40),
  type public.txn_type not null,
  created_at timestamptz not null default now()
);
create unique index categories_user_type_name_idx on public.categories (user_id, type, lower(name));
grant select, insert, update, delete on public.categories to authenticated;
grant all on public.categories to service_role;
alter table public.categories enable row level security;
create policy "Own categories" on public.categories for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- RECURRING
create table public.recurring_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 80),
  type public.txn_type not null,
  amount_paise bigint not null check (amount_paise > 0),
  category_id uuid references public.categories(id) on delete set null,
  frequency public.recur_frequency not null,
  start_date date not null,
  next_due_date date not null,
  reminder boolean not null default true,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create index recurring_user_due_idx on public.recurring_transactions (user_id, next_due_date);
create index recurring_category_idx on public.recurring_transactions (category_id);
grant select, insert, update, delete on public.recurring_transactions to authenticated;
grant all on public.recurring_transactions to service_role;
alter table public.recurring_transactions enable row level security;
create policy "Own recurring" on public.recurring_transactions for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid() and (category_id is null or exists (select 1 from public.categories c where c.id = category_id and c.user_id = auth.uid())));

-- TRANSACTIONS
create table public.transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  type public.txn_type not null,
  amount_paise bigint not null check (amount_paise > 0),
  category_id uuid references public.categories(id) on delete set null,
  payment_method public.payment_method,
  occurred_on date not null,
  description text check (description is null or char_length(description) <= 200),
  note text check (note is null or char_length(note) <= 1000),
  recurring_id uuid references public.recurring_transactions(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index transactions_user_date_idx on public.transactions (user_id, occurred_on desc, created_at desc);
create index transactions_category_idx on public.transactions (category_id);
create unique index transactions_recurring_once_idx on public.transactions (recurring_id, occurred_on) where recurring_id is not null;
grant select, insert, update, delete on public.transactions to authenticated;
grant all on public.transactions to service_role;
alter table public.transactions enable row level security;
create policy "Own transactions" on public.transactions for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid() and (category_id is null or exists (select 1 from public.categories c where c.id = category_id and c.user_id = auth.uid())));

create function public.touch_updated_at() returns trigger language plpgsql set search_path = public as $$
begin new.updated_at := now(); return new; end $$;
create trigger transactions_touch before update on public.transactions for each row execute function public.touch_updated_at();

-- BUDGETS
create table public.budgets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  category_id uuid references public.categories(id) on delete cascade,
  amount_paise bigint not null check (amount_paise > 0),
  month smallint not null check (month between 1 and 12),
  year smallint not null check (year between 2000 and 2200),
  created_at timestamptz not null default now()
);
create unique index budgets_unique_idx on public.budgets (user_id, year, month, coalesce(category_id, '00000000-0000-0000-0000-000000000000'::uuid));
create index budgets_category_idx on public.budgets (category_id);
grant select, insert, update, delete on public.budgets to authenticated;
grant all on public.budgets to service_role;
alter table public.budgets enable row level security;
create policy "Own budgets" on public.budgets for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid() and (category_id is null or exists (select 1 from public.categories c where c.id = category_id and c.user_id = auth.uid())));

-- SAVINGS GOALS
create table public.savings_goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 80),
  description text check (description is null or char_length(description) <= 500),
  target_amount_paise bigint not null check (target_amount_paise > 0),
  saved_amount_paise bigint not null default 0 check (saved_amount_paise >= 0),
  target_date date,
  created_at timestamptz not null default now()
);
create index savings_goals_user_idx on public.savings_goals (user_id);
grant select, insert, update, delete on public.savings_goals to authenticated;
grant all on public.savings_goals to service_role;
alter table public.savings_goals enable row level security;
create policy "Own goals" on public.savings_goals for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

create table public.goal_contributions (
  id uuid primary key default gen_random_uuid(),
  goal_id uuid not null references public.savings_goals(id) on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  amount_paise bigint not null check (amount_paise > 0),
  contributed_on date not null default current_date,
  note text check (note is null or char_length(note) <= 300),
  created_at timestamptz not null default now()
);
create index goal_contributions_goal_idx on public.goal_contributions (goal_id);
create index goal_contributions_user_idx on public.goal_contributions (user_id);
grant select, insert, update, delete on public.goal_contributions to authenticated;
grant all on public.goal_contributions to service_role;
alter table public.goal_contributions enable row level security;
create policy "Own contributions" on public.goal_contributions for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid() and exists (select 1 from public.savings_goals g where g.id = goal_id and g.user_id = auth.uid()));

create function public.sync_goal_saved() returns trigger language plpgsql set search_path = public as $$
declare gid uuid;
begin
  gid := coalesce(new.goal_id, old.goal_id);
  update public.savings_goals g
    set saved_amount_paise = coalesce((select sum(c.amount_paise) from public.goal_contributions c where c.goal_id = gid), 0)
    where g.id = gid;
  return null;
end $$;
create trigger goal_contributions_sync after insert or update or delete on public.goal_contributions
  for each row execute function public.sync_goal_saved();

-- NOTIFICATIONS
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  kind text not null default 'info',
  dedupe_key text,
  title text not null check (char_length(title) <= 120),
  message text not null check (char_length(message) <= 500),
  read boolean not null default false,
  created_at timestamptz not null default now()
);
create unique index notifications_dedupe_idx on public.notifications (user_id, dedupe_key);
create index notifications_user_created_idx on public.notifications (user_id, created_at desc);
grant select, insert, update, delete on public.notifications to authenticated;
grant all on public.notifications to service_role;
alter table public.notifications enable row level security;
create policy "Own notifications" on public.notifications for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- RECURRING GENERATION (runs as the signed-in user; RLS applies)
create function public.process_recurring_transactions(p_today date) returns integer
language plpgsql security invoker set search_path = public as $$
declare r record; n integer := 0; due date; guard integer; today date; rc integer;
begin
  today := least(p_today, current_date + 1);
  for r in select * from public.recurring_transactions
           where user_id = auth.uid() and active and next_due_date <= today for update loop
    due := r.next_due_date; guard := 0;
    while due <= today and guard < 120 loop
      insert into public.transactions (user_id, type, amount_paise, category_id, payment_method, occurred_on, description, recurring_id)
      values (r.user_id, r.type, r.amount_paise, r.category_id, 'other', due, r.name, r.id)
      on conflict (recurring_id, occurred_on) where recurring_id is not null do nothing;
      get diagnostics rc = row_count;
      n := n + rc;
      due := case r.frequency
        when 'weekly' then due + 7
        when 'monthly' then (due + interval '1 month')::date
        else (due + interval '1 year')::date end;
      guard := guard + 1;
    end loop;
    update public.recurring_transactions set next_due_date = due where id = r.id;
  end loop;
  return n;
end $$;
revoke execute on function public.process_recurring_transactions(date) from public, anon;
grant execute on function public.process_recurring_transactions(date) to authenticated;

-- SIGN-UP: create profile + default categories
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, left(coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name', ''), 100))
  on conflict (id) do nothing;
  insert into public.categories (user_id, name, type)
  select new.id, v.name, v.type::public.txn_type from (values
    ('Food and Dining','expense'),('Shopping','expense'),('Transportation','expense'),('Education','expense'),
    ('Entertainment','expense'),('Health','expense'),('Bills','expense'),('Rent','expense'),('Travel','expense'),
    ('Subscriptions','expense'),('Personal Care','expense'),('Other','expense'),
    ('Salary','income'),('Allowance','income'),('Freelancing','income'),('Scholarship','income'),
    ('Gifts','income'),('Investments','income'),('Other','income')
  ) as v(name, type)
  on conflict do nothing;
  return new;
end $$;
revoke execute on function public.handle_new_user() from public, anon, authenticated;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

-- AVATAR STORAGE (private bucket "avatars", one folder per user)
create policy "Avatar read own" on storage.objects for select to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "Avatar insert own" on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "Avatar update own" on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "Avatar delete own" on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
-- Private avatars bucket
insert into storage.buckets (id, name, public) values ('avatars', 'avatars', false) on conflict (id) do nothing;
