-- Write paths: direct table writes (what a tampered client could send to the
-- REST API) and the platform branch-administration RPCs.
begin;
\ir ../helpers/kraven_test_helpers.sql
select plan(39);
select tests.seed();

-- ---- direct writes ------------------------------------------------------------
select tests.authenticate_as(tests.uid('a2'));
select throws_ok(
  $$ insert into public.billing_counters (branch_id, code, name) values (tests.uid('aaaa'), 'X1', 'Hack') $$,
  '42501', null, 'cashier cannot create counters');
select throws_ok(
  $$ insert into public.branch_memberships (branch_id, user_id, role) values (tests.uid('aaaa'), tests.uid('a2'), 'OWNER_ADMIN') $$,
  '42501', null, 'cashier cannot self-promote by inserting a membership');
select throws_ok(
  $$ update public.branch_memberships set role = 'OWNER_ADMIN' where user_id = tests.uid('a2') $$,
  '42501', null, 'cashier cannot update own membership role');
select throws_ok(
  $$ insert into public.platform_access_grants (user_id, capability) values (tests.uid('a2'), 'BRANCH_PROVISION') $$,
  '42501', null, 'cashier cannot grant self platform authority');
select lives_ok(
  $$ update public.profiles set full_name = 'Asha' where user_id = tests.uid('a2') $$,
  'user can update own display name');
select throws_ok(
  $$ update public.profiles set status = 'ACTIVE' where user_id = tests.uid('a2') $$,
  '42501', null, 'user cannot change own profile status');
select is(
  tests.rows_affected($$ update public.profiles set full_name = 'x' where user_id = tests.uid('a1') $$),
  0, 'user cannot update someone else''s profile');

select tests.authenticate_as(tests.uid('a1'));
select lives_ok(
  $$ insert into public.billing_counters (branch_id, code, name) values (tests.uid('aaaa'), 'C2', 'Counter 2') $$,
  'owner A can add a counter to branch A');
select is(
  (select created_by from public.billing_counters where branch_id = tests.uid('aaaa') and code = 'C2'),
  tests.uid('a1'), 'created_by is set by the database, not the client');
select ok(
  exists (select 1 from public.activity_logs where action = 'billing_counters.insert' and actor_id = tests.uid('a1')),
  'counter creation is written to the activity log');
select throws_ok(
  $$ insert into public.billing_counters (branch_id, code, name) values (tests.uid('bbbb'), 'X1', 'Cross') $$,
  '42501', null, 'owner A cannot add a counter to branch B (branch_id tampering)');
select is(
  tests.rows_affected($$ update public.locations set name = 'pwned' where branch_id = tests.uid('bbbb') $$),
  0, 'owner A cannot rename branch B locations');
select throws_ok(
  $$ update public.billing_counters set branch_id = tests.uid('bbbb') where code = 'C1' $$,
  '42501', null, 'owner A cannot move a counter to another branch');
select throws_ok(
  $$ delete from public.branches where id = tests.uid('aaaa') $$,
  '42501', null, 'owner cannot delete a branch');
select throws_ok(
  $$ update public.activity_logs set action = 'x.y.z' $$,
  '42501', null, 'activity log cannot be edited by app users');

select tests.as_superuser();
select throws_ok(
  $$ delete from public.activity_logs $$,
  '42501', 'table public.activity_logs is append-only', 'activity log is append-only even for the database owner');
select throws_ok(
  $$ insert into public.user_permission_assignments (branch_id, user_id, permission_code, granted_by)
     values (tests.uid('aaaa'), tests.uid('a2'), 'APPROVE_RECEIPT', tests.uid('a1')) $$,
  '23503', null, 'non-assignable capability cannot be stored as a user permission, even by SQL');
select throws_ok(
  $$ insert into public.user_permission_assignments (branch_id, user_id, permission_code, granted_by, scope_counter_id)
     values (tests.uid('aaaa'), tests.uid('a2'), 'COUNTER_ASSIGNMENT', tests.uid('a1'), tests.uid('bc01')) $$,
  '23503', null, 'permission scope cannot point at another branch''s counter (composite FK)');

-- ---- create_branch ------------------------------------------------------------
select tests.authenticate_as(tests.uid('a1'), 'aal2');
select throws_ok(
  $$ select public.create_branch('{"code":"KRVX","name":"X","address_line1":"1 Rd","city":"Pune","state":"MH","pincode":"411001","counters":[{"code":"C1","name":"C1"}]}') $$,
  '42501', 'forbidden', 'a branch Owner cannot create branches');

select tests.authenticate_as(tests.uid('p0'), 'aal1');
select throws_ok(
  $$ select public.create_branch('{"code":"KRVX","name":"X","address_line1":"1 Rd","city":"Pune","state":"MH","pincode":"411001","counters":[{"code":"C1","name":"C1"}]}') $$,
  '42501', 'forbidden', 'platform owner without MFA cannot create branches');

select tests.authenticate_as(tests.uid('p0'), 'aal2');
select lives_ok(
  $$ select public.create_branch('{"code":"krvx","name":"Kraven Pune","address_line1":"1 FC Road","city":"Pune","state":"Maharashtra","state_code":"27","pincode":"411001","timezone":"Asia/Kolkata","invoice_prefix":"PUN","counters":[{"code":"C1","name":"Counter 1"},{"code":"C2","name":"Counter 2"}]}') $$,
  'platform owner with MFA creates a branch');
select is((select status::text from public.branches where code = 'KRVX'), 'DRAFT', 'new branch starts as DRAFT');
select is((select count(*)::int from public.billing_counters c join public.branches b on b.id = c.branch_id where b.code = 'KRVX'), 2, 'initial counters created');
select is((select count(*)::int from public.locations l join public.branches b on b.id = l.branch_id where b.code = 'KRVX'), 3, 'Godown, Shelf and Quarantine created');
select is((select count(*)::int from public.branch_memberships m join public.branches b on b.id = m.branch_id where b.code = 'KRVX'), 0, 'new branch has no members');
select throws_ok(
  $$ select public.create_branch('{"code":"KRVX","name":"Dup","address_line1":"1 Rd","city":"Pune","state":"MH","pincode":"411001","counters":[{"code":"C1","name":"C1"}]}') $$,
  '23505', 'branch_code_taken', 'duplicate branch code rejected');
select throws_ok(
  $$ select public.create_branch('{"code":"KRVY","name":"Y","address_line1":"1 Rd","city":"Pune","state":"MH","pincode":"411001","timezone":"Mars/Base","counters":[{"code":"C1","name":"C1"}]}') $$,
  '22023', 'invalid_timezone', 'invalid timezone rejected');
select throws_ok(
  $$ select public.create_branch('{"code":"KRVY","name":"Y","address_line1":"1 Rd","city":"Pune","state":"MH","pincode":"411001","counters":[]}') $$,
  '22023', 'counters_required', 'at least one counter required');
select throws_ok(
  $$ select public.create_branch('{"code":"KRVY","name":"Y","address_line1":"1 Rd","city":"Pune","state":"MH","pincode":"411001","gst_registered":true,"counters":[{"code":"C1","name":"C1"}]}') $$,
  '23514', null, 'GST-registered branch without GSTIN rejected (no invented GSTIN)');

-- ---- set_branch_status ----------------------------------------------------------
select throws_ok(
  $$ select public.set_branch_status(tests.uid('aaaa'), 'SUSPENDED', '') $$,
  '22023', 'reason_required', 'suspension requires a reason');
select lives_ok(
  $$ select public.set_branch_status(tests.uid('aaaa'), 'SUSPENDED', 'Audit in progress') $$,
  'platform suspends branch A');
select tests.authenticate_as(tests.uid('a2'));
select is_empty($$ select * from public.branches $$, 'cashier of a just-suspended branch is cut off on the next query');
select tests.authenticate_as(tests.uid('a1'));
select throws_ok(
  $$ select public.set_branch_status(tests.uid('aaaa'), 'ACTIVE', null) $$,
  '42501', 'forbidden', 'branch Owner cannot reactivate their own suspended branch');
select tests.authenticate_as(tests.uid('p0'), 'aal2');
select lives_ok($$ select public.set_branch_status(tests.uid('aaaa'), 'ACTIVE', null) $$, 'platform reactivates branch A');

-- ---- update_branch_settings -----------------------------------------------------
select tests.authenticate_as(tests.uid('a1'));
select lives_ok(
  $$ select public.update_branch_settings(tests.uid('aaaa'), '{"invoice_prefix":"ahm","return_window_days":10}') $$,
  'owner A updates branch A settings');
select is((select invoice_prefix from public.branch_settings where branch_id = tests.uid('aaaa')), 'AHM', 'settings saved');
select throws_ok(
  $$ select public.update_branch_settings(tests.uid('bbbb'), '{"invoice_prefix":"HACK"}') $$,
  'P0002', 'not_found', 'owner A cannot touch branch B settings (and learns nothing)');
select throws_ok(
  $$ select public.update_branch_settings(tests.uid('aaaa'), '{"fiscal_year_start_month":1}') $$,
  '42501', 'forbidden', 'only the platform can change the fiscal year start');
select tests.authenticate_as(tests.uid('a2'));
select throws_ok(
  $$ select public.update_branch_settings(tests.uid('aaaa'), '{"return_max_amount":999999}') $$,
  '42501', 'forbidden', 'cashier cannot raise their own return limit');

select * from finish();
rollback;
