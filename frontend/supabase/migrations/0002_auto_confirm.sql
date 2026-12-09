-- Pennywise: skip email confirmation (run once in Supabase SQL Editor)
-- 1) Confirm every account that is still waiting for verification
update auth.users set email_confirmed_at = now() where email_confirmed_at is null;

-- 2) Confirm new sign-ups automatically
create or replace function public.pw_auto_confirm() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.email_confirmed_at := coalesce(new.email_confirmed_at, now());
  return new;
end $$;
revoke execute on function public.pw_auto_confirm() from public, anon, authenticated;
drop trigger if exists pw_auto_confirm on auth.users;
create trigger pw_auto_confirm before insert on auth.users for each row execute function public.pw_auto_confirm();
