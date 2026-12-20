-- Public store requests: anonymous submission, privacy, abuse limits and
-- platform-only review.
begin;
\ir ../helpers/kraven_test_helpers.sql
select plan(24);
select tests.seed();

create temp table req (k text primary key, id uuid);
grant all on req to authenticated;

-- ---- anonymous submission ------------------------------------------------------
select tests.as_anon();
select lives_ok(
  $$ select public.submit_store_request('{"business_name":"Sharma Kirana","contact_name":"Ravi Sharma","email":"Ravi@Example.test","phone":"9876543210","city":"Kheda","state_code":"24","business_type":"RETAIL","message":"Near bus stand"}') $$,
  'a signed-out visitor can submit a store request');
select lives_ok(
  $$ select public.submit_store_request('{"business_name":"Sharma Kirana again","contact_name":"Ravi","email":"ravi@example.test","phone":"9876543210","city":"Kheda","state_code":"24","business_type":"RETAIL"}') $$,
  'a repeat while pending is accepted silently (reveals nothing)');
select throws_ok(
  $$ select public.submit_store_request('{"business_name":"X","contact_name":"Ravi","email":"x@example.test","phone":"9876543210","city":"Kheda","state_code":"24","business_type":"RETAIL"}') $$,
  '22023', 'invalid_request', 'too-short business name rejected');
select throws_ok(
  $$ select public.submit_store_request('{"business_name":"Shop","contact_name":"Ravi","email":"y@example.test","phone":"12","city":"Kheda","state_code":"24","business_type":"RETAIL"}') $$,
  '22023', 'invalid_request', 'invalid phone rejected');
select throws_ok(
  $$ select public.submit_store_request('{"business_name":"Shop","contact_name":"Ravi","email":"z@example.test","phone":"9876543210","city":"Kheda","state_code":"24","business_type":"CASINO"}') $$,
  '22023', 'invalid_request', 'unknown business type rejected');
select throws_ok(
  $$ select public.submit_store_request('{"business_name":"Shop","contact_name":"Ravi","email":"g@example.test","phone":"9876543210","city":"Kheda","state_code":"24","business_type":"RETAIL","gstin":"NOTAGSTIN"}') $$,
  '22023', 'invalid_request', 'malformed GSTIN rejected');
select throws_ok($$ select * from public.store_requests $$, '42501', null, 'anon cannot read requests');
select throws_ok(
  $$ insert into public.store_requests (business_name, contact_name, email, phone, city, state_code, business_type) values ('Direct','Direct','d@example.test','9876543210','Pune','27','RETAIL') $$,
  '42501', null, 'anon cannot insert directly, bypassing the RPC');

select tests.as_superuser();
select is((select count(*)::int from public.store_requests), 1, 'exactly one request stored (duplicate ignored)');
insert into req select 'r1', id from public.store_requests;

-- ---- who can see requests ---------------------------------------------------------
select tests.authenticate_as(tests.uid('a1'), 'aal2');
select is_empty($$ select * from public.store_requests $$, 'a branch Owner cannot see store requests');
select tests.authenticate_as(tests.uid('p0'), 'aal1');
select is_empty($$ select * from public.store_requests $$, 'platform owner without MFA cannot see requests');
select tests.authenticate_as(tests.uid('p0'), 'aal2');
select is((select count(*)::int from public.store_requests), 1, 'platform owner with MFA sees requests');

-- ---- reject / approve authority -------------------------------------------------
select tests.authenticate_as(tests.uid('a1'), 'aal2');
select throws_ok(
  $$ select public.reject_store_request((select id from req where k = 'r1'), 'Not suitable') $$,
  '42501', 'forbidden', 'a branch Owner cannot reject requests');
select throws_ok(
  $$ select public.create_branch_from_request((select id from req where k = 'r1'), '{"code":"KHD1","name":"Sharma Kirana","address_line1":"Bus stand","city":"Kheda","state":"Gujarat","state_code":"24","pincode":"387411","counters":[{"code":"C1","name":"Counter 1"}]}') $$,
  '42501', 'forbidden', 'a branch Owner cannot approve requests');

select tests.authenticate_as(tests.uid('p0'), 'aal2');
select throws_ok(
  $$ select public.reject_store_request((select id from req where k = 'r1'), '') $$,
  '22023', 'reason_required', 'rejection needs a reason');
select throws_ok(
  $$ select public.create_branch_from_request((select id from req where k = 'r1'), '{"code":"KHD1","name":"Sharma Kirana","address_line1":"Bus stand","city":"Kheda","state":"Gujarat","state_code":"24","pincode":"387411","counters":[]}') $$,
  '22023', 'counters_required', 'approval uses every create_branch rule');
select is((select status::text from public.store_requests where id = (select id from req where k = 'r1')), 'PENDING',
  'a failed approval leaves the request pending (atomic)');
select lives_ok(
  $$ select public.create_branch_from_request((select id from req where k = 'r1'), '{"code":"KHD1","name":"Sharma Kirana","address_line1":"Bus stand","city":"Kheda","state":"Gujarat","state_code":"24","pincode":"387411","counters":[{"code":"C1","name":"Counter 1"}]}') $$,
  'platform approves by creating the branch');
select is(
  (select r.status::text || '/' || b.status::text from public.store_requests r join public.branches b on b.id = r.branch_id
    where r.id = (select id from req where k = 'r1')),
  'APPROVED/DRAFT', 'request approved and linked to a new DRAFT branch');
select throws_ok(
  $$ select public.reject_store_request((select id from req where k = 'r1'), 'Changed mind') $$,
  '22023', 'request_not_pending', 'an approved request cannot be rejected');

-- ---- reject path, then the same email may apply again -----------------------------
select tests.as_anon();
select lives_ok(
  $$ select public.submit_store_request('{"business_name":"Patel Stores","contact_name":"Mina Patel","email":"mina@example.test","phone":"+919876543210","city":"Surat","state_code":"24","business_type":"WHOLESALE"}') $$,
  'second visitor submits');
select tests.as_superuser();
insert into req select 'r2', id from public.store_requests where email = 'mina@example.test';
select tests.authenticate_as(tests.uid('p0'), 'aal2');
select lives_ok(
  $$ select public.reject_store_request((select id from req where k = 'r2'), 'Area already served') $$,
  'platform rejects with a reason');
select tests.as_anon();
select lives_ok(
  $$ select public.submit_store_request('{"business_name":"Patel Stores","contact_name":"Mina Patel","email":"mina@example.test","phone":"+919876543210","city":"Surat","state_code":"24","business_type":"WHOLESALE"}') $$,
  'after a rejection the same email may apply again');

-- ---- flood cap ------------------------------------------------------------------
select tests.as_superuser();
insert into public.store_requests (business_name, contact_name, email, phone, city, state_code, business_type)
select 'Flood ' || g, 'Flood', 'flood' || g || '@example.test', '9876543210', 'Pune', '27', 'RETAIL'
from generate_series(1, 30) g;
select tests.as_anon();
select throws_ok(
  $$ select public.submit_store_request('{"business_name":"Late Shop","contact_name":"Late","email":"late@example.test","phone":"9876543210","city":"Pune","state_code":"27","business_type":"RETAIL"}') $$,
  '54000', 'rate_limited', 'more than 30 requests an hour are refused');

select * from finish();
rollback;
