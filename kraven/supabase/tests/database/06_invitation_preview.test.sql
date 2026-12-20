-- Invitation preview: only a valid, open link reveals its own invitation.
begin;
\ir ../helpers/kraven_test_helpers.sql
select plan(6);
select tests.seed();

create temp table tok (token text);
grant all on tok to authenticated, anon;

select tests.authenticate_as(tests.uid('a1'), 'aal2');
insert into tok select token from public.create_invitation(tests.uid('aaaa'), 'newbie@kraven.test', 'CASHIER');

select tests.as_anon();
select is((select email from public.invitation_preview((select token from tok))), 'newbie@kraven.test',
  'the link holder sees who the invitation is for');
select is((select role::text from public.invitation_preview((select token from tok))), 'CASHIER', 'and the role');
select is_empty($$ select * from public.invitation_preview(repeat('a', 64)) $$, 'an unknown token reveals nothing');
select is_empty($$ select * from public.invitation_preview('not-a-token') $$, 'a malformed token reveals nothing');

select tests.as_superuser();
update public.branch_invitations set revoked_at = now() where email = 'newbie@kraven.test';
select tests.as_anon();
select is_empty($$ select * from public.invitation_preview((select token from tok)) $$, 'a revoked invitation reveals nothing');
select throws_ok($$ select * from public.branch_invitations $$, '42501', null, 'anon still cannot read invitations');

select * from finish();
rollback;
