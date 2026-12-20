-- =============================================================================
-- KRAVEN 0006: copy the login email into profiles for staff lists
--
-- auth.users is never exposed to the API. Owners still need to see their
-- staff's email, so a read-only copy lives in profiles. It is visible only
-- under the existing profiles RLS (self, platform, the branch's staff
-- managers), and only this trigger maintains it: users have no UPDATE grant
-- on the column.
-- =============================================================================
alter table public.profiles add column email extensions.citext;

update public.profiles p set email = u.email from auth.users u where u.id = p.user_id;

create or replace function private.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (user_id, full_name, email)
  values (new.id, left(coalesce(new.raw_user_meta_data ->> 'full_name', ''), 120), new.email)
  on conflict (user_id) do update set email = excluded.email;
  return new;
end;
$$;

create or replace function private.sync_auth_user_email()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.profiles set email = new.email where user_id = new.id;
  return new;
end;
$$;

create trigger on_auth_user_email_changed after update of email on auth.users
  for each row when (old.email is distinct from new.email)
  execute function private.sync_auth_user_email();

revoke all on function private.sync_auth_user_email() from public, anon, authenticated;
