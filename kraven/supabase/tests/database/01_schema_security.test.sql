-- Schema-wide security invariants. These hold for EVERY table and function,
-- including tables added in later migrations, so the test protects future work.
begin;
\ir ../helpers/kraven_test_helpers.sql
select plan(14);

select is(
  (select count(*)::int from pg_tables where schemaname = 'public' and not rowsecurity),
  0,
  'every table in public has RLS enabled'
);

select is(
  (select count(*)::int from information_schema.role_table_grants
    where grantee = 'anon' and table_schema = 'public'),
  0,
  'anon has no table privileges in public'
);

select is(
  (select count(*)::int from information_schema.role_column_grants
    where grantee = 'anon' and table_schema = 'public'),
  0,
  'anon has no column privileges in public'
);

select is(
  (select count(*)::int from information_schema.role_table_grants
    where grantee = 'authenticated' and table_schema = 'public'
      and privilege_type in ('DELETE', 'TRUNCATE', 'REFERENCES', 'TRIGGER')),
  0,
  'authenticated cannot DELETE/TRUNCATE any public table (history is never deleted)'
);

select is(
  (select array_agg(distinct table_name::text order by table_name::text)
     from information_schema.role_table_grants
    where grantee = 'authenticated' and table_schema = 'public'
      and privilege_type in ('INSERT', 'UPDATE')),
  null::text[],
  'authenticated has no table-wide INSERT/UPDATE grants (only narrow column grants)'
);

select ok(
  not has_table_privilege('authenticated', 'public.platform_access_grants', 'INSERT')
  and not has_table_privilege('authenticated', 'public.platform_access_grants', 'UPDATE')
  and not has_any_column_privilege('authenticated', 'public.platform_access_grants', 'INSERT')
  and not has_any_column_privilege('authenticated', 'public.platform_access_grants', 'UPDATE'),
  'platform_access_grants cannot be written by application users'
);

select ok(
  not has_any_column_privilege('authenticated', 'public.branch_memberships', 'INSERT')
  and not has_any_column_privilege('authenticated', 'public.branch_memberships', 'UPDATE'),
  'memberships cannot be written directly (role escalation guard)'
);

select ok(
  not has_column_privilege('authenticated', 'public.branch_invitations', 'token_hash', 'SELECT'),
  'invitation token hashes are never selectable'
);

select is(
  (select array_agg(p.proname::text order by p.proname)
     from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname in ('public', 'authz', 'private')
      and has_function_privilege('anon', p.oid, 'EXECUTE')),
  array['invitation_preview', 'list_public_stores', 'submit_store_request'],
  'anon can execute only invitation_preview, list_public_stores and submit_store_request'
);

select is(
  (select count(*)::int
     from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname in ('public', 'authz', 'private')
      and p.prosecdef
      and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')),
  0,
  'every SECURITY DEFINER function pins its search_path'
);

select is(
  (select count(*)::int
     from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'private' and has_function_privilege('authenticated', p.oid, 'EXECUTE')),
  0,
  'authenticated cannot execute private helper functions'
);

select ok(
  not has_schema_privilege('anon', 'authz', 'USAGE') and not has_schema_privilege('anon', 'private', 'USAGE')
  and not has_schema_privilege('authenticated', 'private', 'USAGE'),
  'internal schemas are not reachable by API roles'
);

select ok(
  not has_function_privilege('authenticated', 'public.admin_sign_out_user(uuid)', 'EXECUTE')
  and not has_function_privilege('anon', 'public.admin_sign_out_user(uuid)', 'EXECUTE')
  and has_function_privilege('service_role', 'public.admin_sign_out_user(uuid)', 'EXECUTE'),
  'session revocation is callable only by the server (service_role)'
);

select ok(
  not has_column_privilege('authenticated', 'public.profiles', 'email', 'UPDATE'),
  'profile email is maintained only by the auth trigger'
);

select * from finish();
rollback;
