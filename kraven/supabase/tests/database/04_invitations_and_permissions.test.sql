-- Invitations, membership changes and per-user permissions, including
-- escalation attempts and immediate revocation.
begin;
\ir ../helpers/kraven_test_helpers.sql
select plan(41);
select tests.seed();

create temp table tok (k text primary key, token text);
grant all on tok to authenticated;

-- ---- who may invite whom -----------------------------------------------------
select tests.authenticate_as(tests.uid('a2'));
select throws_ok(
  $$ select * from public.create_invitation(tests.uid('aaaa'), 'new@kraven.test', 'CASHIER') $$,
  '42501', 'forbidden', 'cashier cannot invite');

select tests.authenticate_as(tests.uid('a1'));
select throws_ok(
  $$ select * from public.create_invitation(tests.uid('aaaa'), 'boss@kraven.test', 'OWNER_ADMIN') $$,
  '42501', 'forbidden', 'branch Owner cannot invite another Owner (platform only, D9)');
select throws_ok(
  $$ select * from public.create_invitation(tests.uid('bbbb'), 'spy@kraven.test', 'CASHIER') $$,
  'P0002', 'not_found', 'owner A cannot invite into branch B');
select throws_ok(
  $$ select * from public.create_invitation(tests.uid('aaaa'), 'cashier.a@kraven.test', 'CASHIER') $$,
  '23505', 'already_member', 'cannot invite an existing active member');
select throws_ok(
  $$ select * from public.create_invitation(tests.uid('aaaa'), 'not-an-email', 'CASHIER') $$,
  '22023', 'invalid_email', 'invalid email rejected');

insert into tok select 'new', token from public.create_invitation(tests.uid('aaaa'), 'New.Cashier@Kraven.test', 'CASHIER');
select ok((select token ~ '^[0-9a-f]{64}$' from tok where k = 'new'), 'owner A invites a cashier; 256-bit hex token returned once');
select is(
  (select count(*)::int from public.branch_invitations where email = 'new.cashier@kraven.test' and accepted_at is null and revoked_at is null),
  1, 'pending invitation visible to owner (email normalised)');
insert into tok select 'new2', token from public.create_invitation(tests.uid('aaaa'), 'new.cashier@kraven.test', 'INVENTORY_CAPTAIN');
select is(
  (select count(*)::int from public.branch_invitations where email = 'new.cashier@kraven.test' and revoked_at is not null),
  1, 're-inviting the same person revokes the older invitation');

-- ---- accepting ------------------------------------------------------------------
select tests.as_superuser();
insert into auth.users (id, email, email_confirmed_at) values
  (tests.uid('n1'), 'new.cashier@kraven.test', now()),
  (tests.uid('n2'), 'someone.else@kraven.test', now()),
  (tests.uid('n3'), 'unverified@kraven.test', null);

select tests.authenticate_as(tests.uid('n2'));
select throws_ok(
  $$ select public.accept_invitation((select token from tok where k = 'new2')) $$,
  '42501', 'invitation_email_mismatch', 'a different user cannot use someone else''s invitation link');
select throws_ok(
  $$ select public.accept_invitation('deadbeef') $$,
  'P0002', 'invitation_invalid', 'malformed token rejected');
select throws_ok(
  $$ select public.accept_invitation(repeat('a', 64)) $$,
  'P0002', 'invitation_invalid', 'guessed token rejected');

select tests.authenticate_as(tests.uid('n1'));
select throws_ok(
  $$ select public.accept_invitation((select token from tok where k = 'new')) $$,
  'P0002', 'invitation_invalid', 'superseded (revoked) invitation cannot be used');
select is(
  public.accept_invitation((select token from tok where k = 'new2')),
  tests.uid('aaaa'), 'invitee accepts and joins branch A');
select is(
  (select role::text from public.branch_memberships where user_id = tests.uid('n1')),
  'INVENTORY_CAPTAIN', 'membership has the invited role');
select results_eq($$ select code from public.branches $$, array['KRVA'], 'new member now sees branch A');
select throws_ok(
  $$ select public.accept_invitation((select token from tok where k = 'new2')) $$,
  'P0002', 'invitation_invalid', 'invitation token is single-use');

-- unverified email and expiry
select tests.authenticate_as(tests.uid('a1'));
insert into tok select 'unv', token from public.create_invitation(tests.uid('aaaa'), 'unverified@kraven.test', 'CASHIER');
select tests.authenticate_as(tests.uid('n3'));
select throws_ok(
  $$ select public.accept_invitation((select token from tok where k = 'unv')) $$,
  '42501', 'email_not_verified', 'unverified email cannot accept');
select tests.as_superuser();
update public.branch_invitations set expires_at = now() - interval '1 minute' where email = 'unverified@kraven.test' and revoked_at is null;
update auth.users set email_confirmed_at = now() where id = tests.uid('n3');
select tests.authenticate_as(tests.uid('n3'));
select throws_ok(
  $$ select public.accept_invitation((select token from tok where k = 'unv')) $$,
  'P0002', 'invitation_invalid', 'expired invitation rejected');

-- ---- platform invites the Owner of a DRAFT branch ---------------------------------
select tests.authenticate_as(tests.uid('p0'), 'aal2');
insert into tok select 'owner_d', token from public.create_invitation(tests.uid('dddd'), 'owner.d@kraven.test', 'OWNER_ADMIN');
select tests.as_superuser();
insert into auth.users (id, email, email_confirmed_at) values (tests.uid('o4'), 'owner.d@kraven.test', now());
select tests.authenticate_as(tests.uid('o4'));
select lives_ok($$ select public.accept_invitation((select token from tok where k = 'owner_d')) $$, 'owner of draft branch accepts');
select is_empty($$ select * from public.branches $$, 'draft branch is not operable until the platform activates it');
select tests.authenticate_as(tests.uid('p0'), 'aal2');
select lives_ok($$ select public.set_branch_status(tests.uid('dddd'), 'ACTIVE', null) $$, 'platform activates branch D');
select tests.authenticate_as(tests.uid('o4'));
select results_eq($$ select code from public.branches $$, array['KRVD'], 'owner D now sees branch D only');

-- ---- membership status & role ------------------------------------------------------
select tests.authenticate_as(tests.uid('a1'));
select throws_ok(
  $$ select public.set_membership_status(tests.uid('ma1'), 'SUSPENDED', 'test') $$,
  '42501', null, 'owner cannot change own membership');
select throws_ok(
  $$ select public.set_membership_status(tests.uid('mb2'), 'SUSPENDED', 'hostile') $$,
  'P0002', 'not_found', 'owner A cannot suspend branch B staff');
select throws_ok(
  $$ select public.set_membership_status(tests.uid('ma2'), 'SUSPENDED', '') $$,
  '22023', 'reason_required', 'suspension needs a reason');
select lives_ok(
  $$ select public.set_membership_status(tests.uid('ma2'), 'SUSPENDED', 'Cash variance under review') $$,
  'owner A suspends cashier A');
select tests.authenticate_as(tests.uid('a2'));
select is_empty($$ select * from public.branches $$, 'suspended cashier loses access on the very next query (old JWT still valid)');

select tests.authenticate_as(tests.uid('a1'));
select throws_ok(
  $$ select public.set_member_role(tests.uid('ma3'), 'OWNER_ADMIN') $$,
  '42501', 'owner_role_via_invitation_only', 'cannot promote to Owner via role change');
select lives_ok($$ select public.set_member_role(tests.uid('ma5'), 'INVENTORY_CAPTAIN') $$, 'owner switches cashier to captain');

-- ---- per-user permissions ----------------------------------------------------------
select throws_ok(
  $$ select public.grant_permission(tests.uid('aaaa'), tests.uid('a3'), 'APPROVE_RECEIPT') $$,
  '42501', 'permission_not_assignable', 'approval authority cannot be delegated');
select throws_ok(
  $$ select public.grant_permission(tests.uid('aaaa'), tests.uid('a3'), 'COST_VIEW') $$,
  '42501', 'permission_not_assignable', 'financial visibility cannot be delegated');
select throws_ok(
  $$ select public.grant_permission(tests.uid('aaaa'), tests.uid('a1'), 'RECEIVING_RECORD') $$,
  '42501', 'cannot_grant_self', 'cannot grant self');
select throws_ok(
  $$ select public.grant_permission(tests.uid('aaaa'), tests.uid('b2'), 'RECEIVING_RECORD') $$,
  'P0002', 'target_not_member', 'cannot grant to a user outside the branch');
select lives_ok(
  $$ select public.grant_permission(tests.uid('aaaa'), tests.uid('a3'), 'RECEIVING_RECORD', null, now() + interval '7 days', 'Weekend cover') $$,
  'owner grants RECEIVING_RECORD to captain with expiry');

select tests.authenticate_as(tests.uid('a3'));
select ok(authz.can(tests.uid('aaaa'), 'RECEIVING_RECORD'), 'captain now has RECEIVING_RECORD');
select ok(not authz.can(tests.uid('aaaa'), 'APPROVE_RECEIPT'), 'captain still cannot approve receipts');
select ok(not authz.can(tests.uid('bbbb'), 'RECEIVING_RECORD'), 'permission does not leak to another branch');
select ok(not (public.my_context() -> 'memberships' -> 0 -> 'capabilities') ? 'COST_VIEW', 'captain context has no COST_VIEW');

select tests.authenticate_as(tests.uid('a5'));
select ok(authz.can(tests.uid('aaaa'), 'RECEIVING_RECORD'), 'a5 holds RECEIVING_RECORD before revocation');
select tests.authenticate_as(tests.uid('a1'));
select lives_ok($$ select public.revoke_permission(tests.uid('pa5'), 'No longer needed') $$, 'owner revokes it');
select tests.authenticate_as(tests.uid('a5'));
select ok(not authz.can(tests.uid('aaaa'), 'RECEIVING_RECORD'), 'revoked permission stops working immediately');

select * from finish();
rollback;
