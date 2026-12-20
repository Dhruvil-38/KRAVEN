-- =============================================================================
-- KRAVEN 0004: branch administration, invitation and access RPCs
--
-- Conventions for every RPC:
--   * SECURITY DEFINER, empty search_path, schema-qualified names.
--   * The caller is always auth.uid(). Actor columns are never taken from input.
--   * Errors: 42501 = not authenticated / forbidden; P0002 = not found (also
--     used when the caller may not know the record exists); 22023 = invalid
--     input; 23505 = duplicate.
--   * Every state change writes activity_logs in the same transaction.
-- =============================================================================

create or replace function private.require_uid()
returns uuid
language plpgsql stable
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;
  return v_uid;
end;
$$;

-- Raise forbidden to members who lack the capability, and not_found to
-- everybody else, so a probe cannot tell whether a branch exists.
create or replace function private.deny(p_branch uuid)
returns void
language plpgsql stable
set search_path = ''
as $$
begin
  if authz.is_member(p_branch) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  raise exception 'not_found' using errcode = 'P0002';
end;
$$;

create or replace function private.clean(p_value text)
returns text
language sql immutable
set search_path = ''
as $$
  select nullif(btrim(p_value), '');
$$;

-- -----------------------------------------------------------------------------
-- create_branch: platform BRANCH_PROVISION only. The branch starts as DRAFT,
-- with no members, so nobody can operate it until an Owner is invited and
-- the branch is activated.
-- -----------------------------------------------------------------------------
create or replace function public.create_branch(p jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid      uuid := private.require_uid();
  v_id       uuid;
  v_code     text := upper(private.clean(p ->> 'code'));
  v_tz       text := coalesce(private.clean(p ->> 'timezone'), 'Asia/Kolkata');
  v_counters jsonb := coalesce(p -> 'counters', '[]'::jsonb);
  v_counter  jsonb;
begin
  if not authz.has_platform_capability('BRANCH_PROVISION') then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if jsonb_typeof(p) is distinct from 'object' then
    raise exception 'invalid_payload' using errcode = '22023';
  end if;
  if not exists (select 1 from pg_catalog.pg_timezone_names where name = v_tz) then
    raise exception 'invalid_timezone' using errcode = '22023';
  end if;
  if jsonb_typeof(v_counters) <> 'array'
     or jsonb_array_length(v_counters) not between 1 and 50 then
    raise exception 'counters_required' using errcode = '22023';
  end if;
  if exists (select 1 from public.branches where code = v_code) then
    raise exception 'branch_code_taken' using errcode = '23505';
  end if;

  insert into public.branches (
    code, name, legal_name, address_line1, address_line2, city, state, state_code,
    pincode, phone, email, timezone, status, created_by
  ) values (
    v_code,
    private.clean(p ->> 'name'),
    private.clean(p ->> 'legal_name'),
    private.clean(p ->> 'address_line1'),
    private.clean(p ->> 'address_line2'),
    private.clean(p ->> 'city'),
    private.clean(p ->> 'state'),
    private.clean(p ->> 'state_code'),
    private.clean(p ->> 'pincode'),
    private.clean(p ->> 'phone'),
    private.clean(p ->> 'email'),
    v_tz,
    'DRAFT',
    v_uid
  ) returning id into v_id;

  insert into public.branch_settings (
    branch_id, invoice_prefix, gst_registered, gstin, prices_include_tax, invoice_format, updated_by
  ) values (
    v_id,
    upper(coalesce(private.clean(p ->> 'invoice_prefix'), v_code)),
    coalesce((p ->> 'gst_registered')::boolean, false),
    upper(private.clean(p ->> 'gstin')),
    coalesce((p ->> 'prices_include_tax')::boolean, true),
    coalesce(private.clean(p ->> 'invoice_format'), 'A4'),
    v_uid
  );

  for v_counter in select value from jsonb_array_elements(v_counters) loop
    insert into public.billing_counters (branch_id, code, name, created_by)
    values (v_id, upper(private.clean(v_counter ->> 'code')), private.clean(v_counter ->> 'name'), v_uid);
  end loop;

  insert into public.locations (branch_id, type, name, is_sellable, created_by) values
    (v_id, 'GODOWN',     'Godown',     true,  v_uid),
    (v_id, 'SHELF',      'Shelf',      true,  v_uid),
    (v_id, 'QUARANTINE', 'Quarantine', false, v_uid);

  perform private.log_activity(v_id, 'branch.create', 'branch', v_id,
    jsonb_build_object('code', v_code, 'counters', jsonb_array_length(v_counters)));
  return v_id;
end;
$$;

-- -----------------------------------------------------------------------------
-- update_branch: platform only. The branch code is immutable once created.
-- -----------------------------------------------------------------------------
create or replace function public.update_branch(p_branch_id uuid, p jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.require_uid();
  v_old public.branches;
  v_tz  text := coalesce(private.clean(p ->> 'timezone'), 'Asia/Kolkata');
begin
  if not authz.has_platform_capability('BRANCH_PROVISION') then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select * into v_old from public.branches where id = p_branch_id for update;
  if not found then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if not exists (select 1 from pg_catalog.pg_timezone_names where name = v_tz) then
    raise exception 'invalid_timezone' using errcode = '22023';
  end if;

  update public.branches set
    name          = private.clean(p ->> 'name'),
    legal_name    = private.clean(p ->> 'legal_name'),
    address_line1 = private.clean(p ->> 'address_line1'),
    address_line2 = private.clean(p ->> 'address_line2'),
    city          = private.clean(p ->> 'city'),
    state         = private.clean(p ->> 'state'),
    state_code    = private.clean(p ->> 'state_code'),
    pincode       = private.clean(p ->> 'pincode'),
    phone         = private.clean(p ->> 'phone'),
    email         = private.clean(p ->> 'email'),
    timezone      = v_tz
  where id = p_branch_id;

  perform private.log_activity(p_branch_id, 'branch.update', 'branch', p_branch_id,
    jsonb_build_object('before', to_jsonb(v_old)));
end;
$$;

-- -----------------------------------------------------------------------------
-- set_branch_status: platform only. Never deletes anything.
-- -----------------------------------------------------------------------------
create or replace function public.set_branch_status(
  p_branch_id uuid, p_status public.branch_status, p_reason text
) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid    uuid := private.require_uid();
  v_old    public.branch_status;
  v_reason text := private.clean(p_reason);
begin
  if not authz.has_platform_capability('BRANCH_PROVISION') then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select status into v_old from public.branches where id = p_branch_id for update;
  if not found then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if v_old = p_status then
    return;
  end if;
  if v_old = 'ARCHIVED' then
    raise exception 'branch_archived' using errcode = '22023';
  end if;
  if p_status = 'DRAFT' then
    raise exception 'invalid_transition' using errcode = '22023';
  end if;
  if p_status in ('SUSPENDED', 'ARCHIVED') and (v_reason is null or length(v_reason) < 3) then
    raise exception 'reason_required' using errcode = '22023';
  end if;

  update public.branches
     set status = p_status, status_reason = v_reason,
         status_changed_at = now(), status_changed_by = v_uid
   where id = p_branch_id;

  perform private.log_activity(p_branch_id, 'branch.status', 'branch', p_branch_id,
    jsonb_build_object('from', v_old, 'to', p_status, 'reason', v_reason));
end;
$$;

-- -----------------------------------------------------------------------------
-- update_branch_settings: platform, or an Owner with BRANCH_MANAGE.
-- Only the platform may change the fiscal-year start month.
-- -----------------------------------------------------------------------------
create or replace function public.update_branch_settings(p_branch_id uuid, p jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid      uuid := private.require_uid();
  v_platform boolean := authz.has_platform_capability('BRANCH_PROVISION');
  v_old      public.branch_settings;
begin
  if not (v_platform or authz.can(p_branch_id, 'BRANCH_MANAGE')) then
    perform private.deny(p_branch_id);
  end if;
  select * into v_old from public.branch_settings where branch_id = p_branch_id for update;
  if not found then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if p ? 'fiscal_year_start_month'
     and (p ->> 'fiscal_year_start_month')::smallint is distinct from v_old.fiscal_year_start_month
     and not v_platform then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  update public.branch_settings set
    invoice_prefix          = case when p ? 'invoice_prefix' then upper(private.clean(p ->> 'invoice_prefix')) else invoice_prefix end,
    fiscal_year_start_month = case when p ? 'fiscal_year_start_month' then (p ->> 'fiscal_year_start_month')::smallint else fiscal_year_start_month end,
    gst_registered          = case when p ? 'gst_registered' then (p ->> 'gst_registered')::boolean else gst_registered end,
    gstin                   = case when p ? 'gstin' then upper(private.clean(p ->> 'gstin')) else gstin end,
    prices_include_tax      = case when p ? 'prices_include_tax' then (p ->> 'prices_include_tax')::boolean else prices_include_tax end,
    invoice_format          = case when p ? 'invoice_format' then p ->> 'invoice_format' else invoice_format end,
    rounding_mode           = case when p ? 'rounding_mode' then p ->> 'rounding_mode' else rounding_mode end,
    invoice_footer_note     = case when p ? 'invoice_footer_note' then private.clean(p ->> 'invoice_footer_note') else invoice_footer_note end,
    return_max_amount       = case when p ? 'return_max_amount' then (p ->> 'return_max_amount')::numeric else return_max_amount end,
    return_max_qty          = case when p ? 'return_max_qty' then (p ->> 'return_max_qty')::numeric else return_max_qty end,
    return_window_days      = case when p ? 'return_window_days' then (p ->> 'return_window_days')::integer else return_window_days end,
    whatsapp_mode           = case when p ? 'whatsapp_mode' then p ->> 'whatsapp_mode' else whatsapp_mode end,
    updated_by              = v_uid
  where branch_id = p_branch_id;

  perform private.log_activity(p_branch_id, 'branch_settings.update', 'branch_settings', p_branch_id,
    jsonb_build_object('before', to_jsonb(v_old), 'changes', p));
end;
$$;

-- -----------------------------------------------------------------------------
-- Invitations
--   OWNER_ADMIN invitations: platform only (decision D9).
--   CASHIER / INVENTORY_CAPTAIN: platform, or an Owner with STAFF_MANAGE.
-- The raw token is returned once to the server, which emails it. Only its
-- SHA-256 hash is stored.
-- -----------------------------------------------------------------------------
create or replace function private.can_invite(p_branch uuid, p_role public.app_role)
returns boolean
language sql stable
set search_path = ''
as $$
  select authz.has_platform_capability('BRANCH_PROVISION')
      or (p_role <> 'OWNER_ADMIN' and authz.can(p_branch, 'STAFF_MANAGE'));
$$;

create or replace function public.create_invitation(
  p_branch_id uuid, p_email text, p_role public.app_role
) returns table (invitation_id uuid, token text, expires_at timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid    uuid := private.require_uid();
  v_email  text := lower(private.clean(p_email));
  v_status public.branch_status;
  v_token  text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
  v_id     uuid;
  v_exp    timestamptz := now() + interval '72 hours';
begin
  if not private.can_invite(p_branch_id, p_role) then
    perform private.deny(p_branch_id);
  end if;
  select status into v_status from public.branches where id = p_branch_id;
  if not found then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if v_status in ('SUSPENDED', 'ARCHIVED') then
    raise exception 'branch_not_open' using errcode = '22023';
  end if;
  if v_email is null or v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'invalid_email' using errcode = '22023';
  end if;
  if exists (
    select 1 from public.branch_memberships m
    join auth.users u on u.id = m.user_id
    where m.branch_id = p_branch_id and lower(u.email) = v_email and m.status = 'ACTIVE'
  ) then
    raise exception 'already_member' using errcode = '23505';
  end if;

  -- A new invitation replaces any pending one for the same person and branch.
  update public.branch_invitations i
     set revoked_at = now(), revoked_by = v_uid
   where i.branch_id = p_branch_id and i.email = v_email
     and i.accepted_at is null and i.revoked_at is null;

  insert into public.branch_invitations (branch_id, email, role, token_hash, expires_at, invited_by)
  values (p_branch_id, v_email, p_role, sha256(convert_to(v_token, 'UTF8')), v_exp, v_uid)
  returning id into v_id;

  perform private.log_activity(p_branch_id, 'invitation.create', 'branch_invitation', v_id,
    jsonb_build_object('email', v_email, 'role', p_role));

  return query select v_id, v_token, v_exp;
end;
$$;

create or replace function public.revoke_invitation(p_invitation_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.require_uid();
  v_inv public.branch_invitations;
begin
  select * into v_inv from public.branch_invitations where id = p_invitation_id for update;
  if not found then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if not private.can_invite(v_inv.branch_id, v_inv.role) then
    perform private.deny(v_inv.branch_id);
  end if;
  if v_inv.accepted_at is not null or v_inv.revoked_at is not null then
    raise exception 'invitation_closed' using errcode = '22023';
  end if;
  update public.branch_invitations set revoked_at = now(), revoked_by = v_uid where id = p_invitation_id;
  perform private.log_activity(v_inv.branch_id, 'invitation.revoke', 'branch_invitation', p_invitation_id, '{}'::jsonb);
end;
$$;

-- The signed-in user's verified email must match the invitation email.
create or replace function public.accept_invitation(p_token text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid       uuid := private.require_uid();
  v_inv       public.branch_invitations;
  v_email     text;
  v_confirmed timestamptz;
begin
  if p_token is null or p_token !~ '^[0-9a-f]{64}$' then
    raise exception 'invitation_invalid' using errcode = 'P0002';
  end if;

  select * into v_inv from public.branch_invitations
   where token_hash = sha256(convert_to(p_token, 'UTF8'))
   for update;
  if not found
     or v_inv.accepted_at is not null
     or v_inv.revoked_at is not null
     or v_inv.expires_at <= now() then
    raise exception 'invitation_invalid' using errcode = 'P0002';
  end if;

  select lower(u.email), u.email_confirmed_at into v_email, v_confirmed
    from auth.users u where u.id = v_uid;
  if v_email is distinct from lower(v_inv.email::text) then
    raise exception 'invitation_email_mismatch' using errcode = '42501';
  end if;
  if v_confirmed is null then
    raise exception 'email_not_verified' using errcode = '42501';
  end if;
  if not exists (select 1 from public.profiles where user_id = v_uid and status = 'ACTIVE') then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  insert into public.branch_memberships (branch_id, user_id, role, status, invited_by)
  values (v_inv.branch_id, v_uid, v_inv.role, 'ACTIVE', v_inv.invited_by)
  on conflict (branch_id, user_id) do update
    set role = excluded.role, status = 'ACTIVE', invited_by = excluded.invited_by,
        status_reason = null, status_changed_at = now(), status_changed_by = v_uid;

  update public.branch_invitations
     set accepted_at = now(), accepted_by = v_uid
   where id = v_inv.id;

  perform private.log_activity(v_inv.branch_id, 'invitation.accept', 'branch_invitation', v_inv.id,
    jsonb_build_object('role', v_inv.role));
  return v_inv.branch_id;
end;
$$;

-- -----------------------------------------------------------------------------
-- Membership management
-- -----------------------------------------------------------------------------
create or replace function public.set_membership_status(
  p_membership_id uuid, p_status public.membership_status, p_reason text
) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid    uuid := private.require_uid();
  v_m      public.branch_memberships;
  v_reason text := private.clean(p_reason);
begin
  select * into v_m from public.branch_memberships where id = p_membership_id for update;
  if not found then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if not private.can_invite(v_m.branch_id, v_m.role) then
    perform private.deny(v_m.branch_id);
  end if;
  if v_m.user_id = v_uid then
    raise exception 'cannot_change_own_membership' using errcode = '42501';
  end if;
  if v_m.status = 'REVOKED' then
    raise exception 'membership_revoked' using errcode = '22023';
  end if;
  if v_m.status = p_status then
    return;
  end if;
  if p_status in ('SUSPENDED', 'REVOKED') and (v_reason is null or length(v_reason) < 3) then
    raise exception 'reason_required' using errcode = '22023';
  end if;

  update public.branch_memberships
     set status = p_status, status_reason = v_reason,
         status_changed_at = now(), status_changed_by = v_uid
   where id = p_membership_id;

  if p_status = 'REVOKED' then
    update public.user_permission_assignments
       set revoked_at = now(), revoked_by = v_uid, revoke_reason = 'membership revoked'
     where branch_id = v_m.branch_id and user_id = v_m.user_id and revoked_at is null;
    update public.counter_assignments
       set revoked_at = now(), revoked_by = v_uid
     where branch_id = v_m.branch_id and user_id = v_m.user_id and revoked_at is null;
  end if;

  perform private.log_activity(v_m.branch_id, 'membership.status', 'branch_membership', p_membership_id,
    jsonb_build_object('user_id', v_m.user_id, 'from', v_m.status, 'to', p_status, 'reason', v_reason));
end;
$$;

-- Switch between CASHIER and INVENTORY_CAPTAIN. Nobody can promote to, or
-- demote from, OWNER_ADMIN this way: Owner access goes through a platform invitation.
create or replace function public.set_member_role(p_membership_id uuid, p_role public.app_role)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.require_uid();
  v_m   public.branch_memberships;
begin
  select * into v_m from public.branch_memberships where id = p_membership_id for update;
  if not found then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if not (authz.can(v_m.branch_id, 'STAFF_MANAGE') or authz.has_platform_capability('BRANCH_PROVISION')) then
    perform private.deny(v_m.branch_id);
  end if;
  if v_m.role = 'OWNER_ADMIN' or p_role = 'OWNER_ADMIN' then
    raise exception 'owner_role_via_invitation_only' using errcode = '42501';
  end if;
  if v_m.user_id = v_uid then
    raise exception 'cannot_change_own_membership' using errcode = '42501';
  end if;
  if v_m.status <> 'ACTIVE' then
    raise exception 'membership_not_active' using errcode = '22023';
  end if;
  if v_m.role = p_role then
    return;
  end if;
  update public.branch_memberships set role = p_role where id = p_membership_id;
  perform private.log_activity(v_m.branch_id, 'membership.role', 'branch_membership', p_membership_id,
    jsonb_build_object('user_id', v_m.user_id, 'from', v_m.role, 'to', p_role));
end;
$$;

-- -----------------------------------------------------------------------------
-- Per-user permission assignments
-- -----------------------------------------------------------------------------
create or replace function public.grant_permission(
  p_branch_id        uuid,
  p_user_id          uuid,
  p_permission_code  text,
  p_scope_counter_id uuid default null,
  p_expires_at       timestamptz default null,
  p_reason           text default null
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.require_uid();
  v_id  uuid;
begin
  if not (authz.can(p_branch_id, 'STAFF_MANAGE') or authz.has_platform_capability('BRANCH_PROVISION')) then
    perform private.deny(p_branch_id);
  end if;
  if p_user_id = v_uid then
    raise exception 'cannot_grant_self' using errcode = '42501';
  end if;
  if not exists (select 1 from public.permissions where code = p_permission_code and assignable) then
    raise exception 'permission_not_assignable' using errcode = '42501';
  end if;
  if not exists (
    select 1 from public.branch_memberships
    where branch_id = p_branch_id and user_id = p_user_id and status = 'ACTIVE'
  ) then
    raise exception 'target_not_member' using errcode = 'P0002';
  end if;
  if p_expires_at is not null and p_expires_at <= now() then
    raise exception 'invalid_expiry' using errcode = '22023';
  end if;

  select id into v_id from public.user_permission_assignments
   where branch_id = p_branch_id and user_id = p_user_id and permission_code = p_permission_code
     and scope_counter_id is not distinct from p_scope_counter_id and scope_ref_id is null
     and revoked_at is null and (expires_at is null or expires_at > now())
   limit 1;
  if v_id is not null then
    return v_id;
  end if;

  insert into public.user_permission_assignments (
    branch_id, user_id, permission_code, scope_counter_id, expires_at, reason, granted_by
  ) values (
    p_branch_id, p_user_id, p_permission_code, p_scope_counter_id, p_expires_at, private.clean(p_reason), v_uid
  ) returning id into v_id;

  perform private.log_activity(p_branch_id, 'permission.grant', 'user_permission_assignment', v_id,
    jsonb_build_object('user_id', p_user_id, 'code', p_permission_code,
                       'scope_counter_id', p_scope_counter_id, 'expires_at', p_expires_at));
  return v_id;
end;
$$;

create or replace function public.revoke_permission(p_assignment_id uuid, p_reason text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.require_uid();
  v_a   public.user_permission_assignments;
begin
  select * into v_a from public.user_permission_assignments where id = p_assignment_id for update;
  if not found then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if not (authz.can(v_a.branch_id, 'STAFF_MANAGE') or authz.has_platform_capability('BRANCH_PROVISION')) then
    perform private.deny(v_a.branch_id);
  end if;
  if v_a.revoked_at is not null then
    return;
  end if;
  update public.user_permission_assignments
     set revoked_at = now(), revoked_by = v_uid, revoke_reason = private.clean(p_reason)
   where id = p_assignment_id;
  perform private.log_activity(v_a.branch_id, 'permission.revoke', 'user_permission_assignment', p_assignment_id,
    jsonb_build_object('user_id', v_a.user_id, 'code', v_a.permission_code));
end;
$$;

-- -----------------------------------------------------------------------------
-- my_context: everything the app needs to build navigation for the caller.
-- It reports only on the caller. The UI uses it for convenience; it grants
-- nothing.
-- -----------------------------------------------------------------------------
create or replace function public.my_context()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.require_uid();
begin
  return jsonb_build_object(
    'user_id', v_uid,
    'full_name', (select full_name from public.profiles where user_id = v_uid),
    'profile_status', (select status from public.profiles where user_id = v_uid),
    'aal', coalesce(auth.jwt() ->> 'aal', 'aal1'),
    'platform_grants', coalesce((
      select jsonb_agg(g.capability order by g.capability)
      from public.platform_access_grants g
      where g.user_id = v_uid and g.revoked_at is null
    ), '[]'::jsonb),
    'memberships', coalesce((
      select jsonb_agg(jsonb_build_object(
        'membership_id', m.id,
        'branch_id', b.id,
        'branch_code', b.code,
        'branch_name', b.name,
        'branch_status', b.status,
        'role', m.role,
        'status', m.status,
        'capabilities', case
          when m.status = 'ACTIVE' and b.status = 'ACTIVE' then coalesce((
            select jsonb_agg(distinct c.code order by c.code)
            from (
              select rp.permission_code as code
              from public.role_permissions rp where rp.role = m.role
              union
              select a.permission_code
              from public.user_permission_assignments a
              where a.branch_id = m.branch_id and a.user_id = m.user_id
                and a.scope_counter_id is null and a.scope_ref_id is null
                and a.revoked_at is null and (a.expires_at is null or a.expires_at > now())
            ) c
          ), '[]'::jsonb)
          else '[]'::jsonb
        end
      ) order by b.name)
      from public.branch_memberships m
      join public.branches b on b.id = m.branch_id
      where m.user_id = v_uid and m.status <> 'REVOKED'
    ), '[]'::jsonb)
  );
end;
$$;

-- -----------------------------------------------------------------------------
-- Public store list for the marketing website (anonymous). It returns only
-- public storefront fields for ACTIVE branches.
-- -----------------------------------------------------------------------------
create or replace function public.list_public_stores()
returns table (
  code text, name text, address_line1 text, address_line2 text,
  city text, state text, pincode text, phone text
)
language sql
stable
security definer
set search_path = ''
as $$
  select b.code, b.name, b.address_line1, b.address_line2, b.city, b.state, b.pincode, b.phone
  from public.branches b
  where b.status = 'ACTIVE'
  order by b.city, b.name;
$$;

-- -----------------------------------------------------------------------------
-- Grants: deny by default, then exactly these.
-- -----------------------------------------------------------------------------
revoke all on all functions in schema private from public, anon, authenticated;
revoke all on all functions in schema public  from public, anon, authenticated;

grant execute on function
  public.create_branch(jsonb),
  public.update_branch(uuid, jsonb),
  public.set_branch_status(uuid, public.branch_status, text),
  public.update_branch_settings(uuid, jsonb),
  public.create_invitation(uuid, text, public.app_role),
  public.revoke_invitation(uuid),
  public.accept_invitation(text),
  public.set_membership_status(uuid, public.membership_status, text),
  public.set_member_role(uuid, public.app_role),
  public.grant_permission(uuid, uuid, text, uuid, timestamptz, text),
  public.revoke_permission(uuid, text),
  public.my_context()
to authenticated;

grant execute on function public.list_public_stores() to anon, authenticated;
