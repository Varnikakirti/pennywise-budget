-- Pennywise weekly spending email: least-privilege access for the Sunday job (run once in SQL Editor)
create extension if not exists pgcrypto with schema extensions;
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table if not exists private.app_tokens (name text primary key, token_hash text not null);
create table if not exists private.weekly_digest_log (
  user_id uuid not null references auth.users(id) on delete cascade,
  week_start date not null,
  sent_at timestamptz not null default now(),
  primary key (user_id, week_start)
);
insert into private.app_tokens (name, token_hash) values ('weekly_digest', '1d47c2baabc85d4b7570a388256749aa0361d41bdead2378bfdb697c7e438ba1')
on conflict (name) do update set token_hash = excluded.token_hash;

drop function if exists public.claim_weekly_digests(text, date);
create function public.claim_weekly_digests(p_token text, p_week_start date)
returns table (
  user_id uuid, email text, full_name text,
  income_paise bigint, expense_paise bigint, txn_count integer,
  top_category text, top_category_paise bigint,
  month_expense_paise bigint, default_budget_paise bigint, budgets jsonb, goals jsonb
)
language plpgsql security definer set search_path = public, extensions
as $$
#variable_conflict use_column
declare
  v_end date := p_week_start + 6;
  v_month_start date := date_trunc('month', p_week_start + 6)::date;
begin
  if not exists (
    select 1 from private.app_tokens t
    where t.name = 'weekly_digest' and t.token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex')
  ) then
    raise exception 'not authorised' using errcode = '42501';
  end if;

  return query
  with eligible as (
    select p.id, u.email::text as email, p.full_name, p.monthly_budget_paise
    from public.profiles p join auth.users u on u.id = p.id
    where p.notify_reports and u.email is not null and u.email_confirmed_at is not null
  ), claimed as (
    insert into private.weekly_digest_log (user_id, week_start)
    select e.id, p_week_start from eligible e
    on conflict do nothing
    returning weekly_digest_log.user_id as uid
  )
  select e.id, e.email, e.full_name,
    coalesce((select sum(t.amount_paise) from public.transactions t where t.user_id = e.id and t.type = 'income' and t.occurred_on between p_week_start and v_end), 0)::bigint,
    coalesce((select sum(t.amount_paise) from public.transactions t where t.user_id = e.id and t.type = 'expense' and t.occurred_on between p_week_start and v_end), 0)::bigint,
    (select count(*) from public.transactions t where t.user_id = e.id and t.occurred_on between p_week_start and v_end)::integer,
    tc.name, coalesce(tc.total, 0)::bigint,
    coalesce((select sum(t.amount_paise) from public.transactions t where t.user_id = e.id and t.type = 'expense' and t.occurred_on between v_month_start and v_end), 0)::bigint,
    e.monthly_budget_paise,
    coalesce((
      select jsonb_agg(jsonb_build_object(
        'name', coalesce(c.name, 'Overall'),
        'budget', b.amount_paise,
        'spent', coalesce((select sum(t.amount_paise) from public.transactions t
                 where t.user_id = e.id and t.type = 'expense' and t.occurred_on between v_month_start and v_end
                   and (b.category_id is null or t.category_id = b.category_id)), 0)
      ) order by (b.category_id is not null), c.name)
      from public.budgets b left join public.categories c on c.id = b.category_id
      where b.user_id = e.id and b.year = extract(year from v_end) and b.month = extract(month from v_end)
    ), '[]'::jsonb),
    coalesce((
      select jsonb_agg(jsonb_build_object(
        'title', g.title, 'saved', g.saved_amount_paise, 'target', g.target_amount_paise, 'target_date', g.target_date
      ) order by g.target_date nulls last, g.title)
      from public.savings_goals g where g.user_id = e.id
    ), '[]'::jsonb)
  from eligible e
  join claimed cl on cl.uid = e.id
  left join lateral (
    select coalesce(c.name, 'Uncategorised') as name, sum(t.amount_paise) as total
    from public.transactions t left join public.categories c on c.id = t.category_id
    where t.user_id = e.id and t.type = 'expense' and t.occurred_on between p_week_start and v_end
    group by 1 order by 2 desc limit 1
  ) tc on true;
end $$;

create or replace function public.release_weekly_digest(p_token text, p_week_start date, p_user uuid)
returns void language plpgsql security definer set search_path = public, extensions as $$
begin
  if not exists (select 1 from private.app_tokens t where t.name = 'weekly_digest'
                 and t.token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex')) then
    raise exception 'not authorised' using errcode = '42501';
  end if;
  delete from private.weekly_digest_log where user_id = p_user and week_start = p_week_start;
end $$;

revoke execute on function public.claim_weekly_digests(text, date) from public, authenticated;
revoke execute on function public.release_weekly_digest(text, date, uuid) from public, authenticated;
grant execute on function public.claim_weekly_digests(text, date) to anon;
grant execute on function public.release_weekly_digest(text, date, uuid) to anon;
