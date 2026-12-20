-- =============================================================================
-- Shared pgTAP helpers and synthetic fixtures. Include from a test with:
--   \ir ../helpers/kraven_test_helpers.sql
-- All data is synthetic. Each test runs inside a transaction that is rolled
-- back, so nothing persists.
-- =============================================================================

create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

create schema if not exists tests;
grant usage on schema tests to anon, authenticated;

-- Act as a signed-in user. aal2 = MFA-verified session.
create or replace function tests.authenticate_as(p_user uuid, p_aal text default 'aal1')
returns void language plpgsql as $$
begin
  perform set_config('role', 'none', true);
  perform set_config('request.jwt.claims',
    json_build_object('sub', p_user, 'role', 'authenticated', 'aal', p_aal)::text, true);
  perform set_config('role', 'authenticated', true);
end;
$$;

create or replace function tests.as_anon()
returns void language plpgsql as $$
begin
  perform set_config('role', 'none', true);
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  perform set_config('role', 'anon', true);
end;
$$;

create or replace function tests.as_superuser()
returns void language plpgsql as $$
begin
  perform set_config('role', 'none', true);
  perform set_config('request.jwt.claims', '', true);
end;
$$;
grant execute on function tests.authenticate_as(uuid, text), tests.as_anon(), tests.as_superuser()
  to anon, authenticated;

-- -----------------------------------------------------------------------------
-- Fixture identifiers (readable, deterministic).
-- -----------------------------------------------------------------------------
create or replace function tests.uid(p_key text) returns uuid
language sql immutable as $$
  select md5('kraven-test:' || p_key)::uuid
$$;
grant execute on function tests.uid(text) to anon, authenticated;

-- Users:   p0 platform owner | a1 owner A | a2 cashier A | a3 captain A
--          a4 suspended cashier A | a5 cashier A with RECEIVING_RECORD
--          b1 owner B | b2 cashier B | c1 outsider (no membership)
--          c2 cashier of suspended branch C | d1 disabled profile, cashier A
-- Branches: aaaa (ACTIVE) | bbbb (ACTIVE) | cccc (SUSPENDED) | dddd (DRAFT)
create or replace function tests.seed()
returns void language plpgsql as $$
declare
  r record;
begin
  for r in select * from (values
    ('p0', 'platform@kraven.test'), ('a1', 'owner.a@kraven.test'), ('a2', 'cashier.a@kraven.test'),
    ('a3', 'captain.a@kraven.test'), ('a4', 'suspended.a@kraven.test'), ('a5', 'receiver.a@kraven.test'),
    ('b1', 'owner.b@kraven.test'), ('b2', 'cashier.b@kraven.test'), ('c1', 'outsider@kraven.test'),
    ('c2', 'cashier.c@kraven.test'), ('d1', 'disabled.a@kraven.test')
  ) v(k, email) loop
    insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data)
    values (tests.uid(r.k), r.email, now(), jsonb_build_object('full_name', 'Test ' || r.k));
  end loop;
  update public.profiles set status = 'DISABLED' where user_id = tests.uid('d1');

  insert into public.platform_access_grants (user_id, capability, note) values
    (tests.uid('p0'), 'BRANCH_PROVISION', 'test'),
    (tests.uid('p0'), 'CENTRAL_REPORTS', 'test');

  insert into public.branches (id, code, name, address_line1, city, state, pincode, status) values
    (tests.uid('aaaa'), 'KRVA', 'Branch A', '1 Main Rd', 'Ahmedabad', 'Gujarat', '380001', 'ACTIVE'),
    (tests.uid('bbbb'), 'KRVB', 'Branch B', '2 Main Rd', 'Surat',     'Gujarat', '395001', 'ACTIVE'),
    (tests.uid('cccc'), 'KRVC', 'Branch C', '3 Main Rd', 'Vadodara',  'Gujarat', '390001', 'SUSPENDED'),
    (tests.uid('dddd'), 'KRVD', 'Branch D', '4 Main Rd', 'Rajkot',    'Gujarat', '360001', 'DRAFT');
  insert into public.branch_settings (branch_id, invoice_prefix)
    select id, code from public.branches where id in (tests.uid('aaaa'), tests.uid('bbbb'), tests.uid('cccc'), tests.uid('dddd'));

  insert into public.billing_counters (id, branch_id, code, name) values
    (tests.uid('ac01'), tests.uid('aaaa'), 'C1', 'Counter 1'),
    (tests.uid('bc01'), tests.uid('bbbb'), 'C1', 'Counter 1');
  insert into public.locations (branch_id, type, name, is_sellable) values
    (tests.uid('aaaa'), 'GODOWN', 'Godown', true), (tests.uid('aaaa'), 'SHELF', 'Shelf', true),
    (tests.uid('bbbb'), 'GODOWN', 'Godown', true), (tests.uid('bbbb'), 'SHELF', 'Shelf', true);

  insert into public.branch_memberships (id, branch_id, user_id, role, status) values
    (tests.uid('ma1'), tests.uid('aaaa'), tests.uid('a1'), 'OWNER_ADMIN', 'ACTIVE'),
    (tests.uid('ma2'), tests.uid('aaaa'), tests.uid('a2'), 'CASHIER', 'ACTIVE'),
    (tests.uid('ma3'), tests.uid('aaaa'), tests.uid('a3'), 'INVENTORY_CAPTAIN', 'ACTIVE'),
    (tests.uid('ma4'), tests.uid('aaaa'), tests.uid('a4'), 'CASHIER', 'SUSPENDED'),
    (tests.uid('ma5'), tests.uid('aaaa'), tests.uid('a5'), 'CASHIER', 'ACTIVE'),
    (tests.uid('md1'), tests.uid('aaaa'), tests.uid('d1'), 'CASHIER', 'ACTIVE'),
    (tests.uid('mb1'), tests.uid('bbbb'), tests.uid('b1'), 'OWNER_ADMIN', 'ACTIVE'),
    (tests.uid('mb2'), tests.uid('bbbb'), tests.uid('b2'), 'CASHIER', 'ACTIVE'),
    (tests.uid('mc2'), tests.uid('cccc'), tests.uid('c2'), 'CASHIER', 'ACTIVE');

  insert into public.user_permission_assignments (id, branch_id, user_id, permission_code, granted_by) values
    (tests.uid('pa5'), tests.uid('aaaa'), tests.uid('a5'), 'RECEIVING_RECORD', tests.uid('a1'));
end;
$$;

-- Runs a statement as the current role and returns how many rows it touched
-- (RLS silently filters UPDATE/DELETE, so 0 means "blocked").
create or replace function tests.rows_affected(p_sql text) returns int
language plpgsql as $$
declare v int;
begin
  execute p_sql;
  get diagnostics v = row_count;
  return v;
end;
$$;
grant execute on function tests.rows_affected(text) to anon, authenticated;
