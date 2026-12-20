-- Row-level isolation: who can SEE what, queried the way the Supabase REST API
-- would (as role anon/authenticated with a JWT). Covers signed-out, wrong role,
-- wrong branch, suspended user, suspended branch, disabled profile, and
-- platform authority with and without MFA.
begin;
\ir ../helpers/kraven_test_helpers.sql
select plan(37);
select tests.seed();

-- ---- signed out -------------------------------------------------------------
select tests.as_anon();
select throws_ok($$ select * from public.branches $$, '42501', null, 'anon: branches table denied');
select throws_ok($$ select * from public.branch_memberships $$, '42501', null, 'anon: memberships denied');
select throws_ok($$ select * from public.profiles $$, '42501', null, 'anon: profiles denied');
select throws_ok($$ select public.my_context() $$, '42501', null, 'anon: my_context denied');
select is((select count(*)::int from public.list_public_stores()), 2, 'anon: public store list shows only ACTIVE branches');

-- ---- cashier A --------------------------------------------------------------
select tests.authenticate_as(tests.uid('a2'));
select results_eq($$ select code from public.branches $$, array['KRVA'], 'cashier A sees only branch A');
select is_empty($$ select * from public.branches where id = tests.uid('bbbb') $$, 'cashier A: guessing branch B id returns nothing');
select is_empty($$ select * from public.billing_counters where branch_id = tests.uid('bbbb') $$, 'cashier A: no branch B counters');
select results_eq($$ select user_id from public.branch_memberships $$, array[tests.uid('a2')], 'cashier A sees only own membership');
select results_eq($$ select user_id from public.profiles $$, array[tests.uid('a2')], 'cashier A sees only own profile');
select is_empty($$ select * from public.activity_logs $$, 'cashier A cannot read activity log');
select is_empty($$ select id from public.branch_invitations $$, 'cashier A cannot see invitations');
select is_empty($$ select * from public.platform_access_grants $$, 'cashier A has no platform grants');

-- ---- captain A --------------------------------------------------------------
select tests.authenticate_as(tests.uid('a3'));
select results_eq($$ select code from public.branches $$, array['KRVA'], 'captain A sees only branch A');
select is((select count(*)::int from public.locations), 2, 'captain A sees branch A locations');

-- ---- owner A ----------------------------------------------------------------
select tests.authenticate_as(tests.uid('a1'));
select results_eq($$ select code from public.branches $$, array['KRVA'], 'owner A sees only branch A (no cross-branch scope)');
select is((select count(*)::int from public.branch_memberships), 6, 'owner A sees all 6 memberships of branch A only');
select ok(not exists (select 1 from public.profiles where user_id = tests.uid('b1')), 'owner A cannot see owner B profile');
select ok(exists (select 1 from public.profiles where user_id = tests.uid('a2')), 'owner A sees own staff profile');
select is((select email::text from public.profiles where user_id = tests.uid('a2')), 'cashier.a@kraven.test', 'owner A sees staff email via profiles (auth.users stays hidden)');
select throws_ok($$ select * from auth.users $$, '42501', null, 'auth.users is not readable by app users');
select throws_ok($$ update public.profiles set email = 'x@y.z' where user_id = tests.uid('a1') $$, '42501', null, 'profile email cannot be edited by the user');
select is_empty($$ select * from public.user_permission_assignments where branch_id = tests.uid('bbbb') $$, 'owner A sees no branch B permissions');

-- ---- owner B ----------------------------------------------------------------
select tests.authenticate_as(tests.uid('b1'));
select results_eq($$ select code from public.branches $$, array['KRVB'], 'owner B sees only branch B');
select is_empty($$ select * from public.user_permission_assignments $$, 'owner B sees no branch A permission grants');

-- ---- suspended membership / suspended branch / disabled profile -------------
select tests.authenticate_as(tests.uid('a4'));
select is_empty($$ select * from public.branches $$, 'suspended cashier sees no branch');
select is_empty($$ select * from public.locations $$, 'suspended cashier sees no locations');
select tests.authenticate_as(tests.uid('c2'));
select is_empty($$ select * from public.branches $$, 'member of suspended branch sees nothing');
select is(
  (public.my_context() -> 'memberships' -> 0 ->> 'branch_status'), 'SUSPENDED',
  'my_context still tells the user their branch is suspended'
);
select is(
  (public.my_context() -> 'memberships' -> 0 -> 'capabilities'), '[]'::jsonb,
  'suspended branch grants no capabilities'
);
select tests.authenticate_as(tests.uid('d1'));
select is_empty($$ select * from public.branches $$, 'disabled profile sees nothing');

-- ---- outsider ---------------------------------------------------------------
select tests.authenticate_as(tests.uid('c1'));
select is_empty($$ select * from public.branches $$, 'authenticated outsider sees no branches');
select is_empty($$ select * from public.billing_counters $$, 'authenticated outsider sees no counters');

-- ---- platform owner: needs MFA (aal2) -----------------------------------------
select tests.authenticate_as(tests.uid('p0'), 'aal1');
select is_empty($$ select * from public.branches $$, 'platform owner WITHOUT MFA sees no branches');
select tests.authenticate_as(tests.uid('p0'), 'aal2');
select is((select count(*)::int from public.branches), 4, 'platform owner with MFA sees all branches');

-- ---- JWT / metadata tampering ----------------------------------------------
-- A forged claim such as "user_role" or app metadata is simply ignored.
select tests.as_superuser();
update auth.users set raw_user_meta_data = jsonb_build_object('role', 'OWNER_ADMIN', 'branch_id', tests.uid('bbbb'))
 where id = tests.uid('a2');
select set_config('role', 'none', true);
select set_config('request.jwt.claims',
  json_build_object('sub', tests.uid('a2'), 'role', 'authenticated', 'aal', 'aal2',
                    'user_role', 'OWNER_ADMIN', 'app_metadata', json_build_object('role', 'OWNER_ADMIN'))::text, true);
select set_config('role', 'authenticated', true);
select results_eq($$ select code from public.branches $$, array['KRVA'], 'forged JWT/metadata role claims grant nothing');
select is_empty($$ select * from public.activity_logs $$, 'forged claims do not unlock the activity log');

select * from finish();
rollback;
