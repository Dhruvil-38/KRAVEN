-- =============================================================================
-- KRAVEN 0003: authorization helpers, RLS policies and explicit grants
--
-- Every check reads trusted tables: memberships, assignments, grants. Nothing
-- comes from user_metadata, request bodies or client-supplied role or branch
-- claims. Suspending a user, a membership or a branch therefore takes effect
-- on the very next query, even while an old JWT is still valid.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- authz helpers. SECURITY DEFINER so they can read the membership tables
-- without recursive RLS; STABLE; empty search_path; fully schema-qualified.
-- -----------------------------------------------------------------------------

-- Caller has an ACTIVE membership in an ACTIVE branch, with an ACTIVE profile.
create or replace function authz.is_member(p_branch uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.branch_memberships m
    join public.branches b on b.id = m.branch_id and b.status = 'ACTIVE'
    join public.profiles p on p.user_id = m.user_id and p.status = 'ACTIVE'
    where m.branch_id = p_branch
      and m.user_id = (select auth.uid())
      and m.status = 'ACTIVE'
  );
$$;

create or replace function authz.has_role(p_branch uuid, p_roles public.app_role[])
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.branch_memberships m
    join public.branches b on b.id = m.branch_id and b.status = 'ACTIVE'
    join public.profiles p on p.user_id = m.user_id and p.status = 'ACTIVE'
    where m.branch_id = p_branch
      and m.user_id = (select auth.uid())
      and m.status = 'ACTIVE'
      and m.role = any (p_roles)
  );
$$;

-- Capability check: role baseline OR an unscoped, unexpired, unrevoked
-- per-user assignment. Counter- or task-scoped assignments are NOT counted
-- here; RPCs that accept them call authz.can_scoped with the exact target.
create or replace function authz.can(p_branch uuid, p_capability text)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.branch_memberships m
    join public.branches b on b.id = m.branch_id and b.status = 'ACTIVE'
    join public.profiles p on p.user_id = m.user_id and p.status = 'ACTIVE'
    where m.branch_id = p_branch
      and m.user_id = (select auth.uid())
      and m.status = 'ACTIVE'
      and (
        exists (
          select 1 from public.role_permissions rp
          where rp.role = m.role and rp.permission_code = p_capability
        )
        or exists (
          select 1 from public.user_permission_assignments a
          where a.branch_id = m.branch_id
            and a.user_id = m.user_id
            and a.permission_code = p_capability
            and a.scope_counter_id is null
            and a.scope_ref_id is null
            and a.revoked_at is null
            and (a.expires_at is null or a.expires_at > now())
        )
      )
  );
$$;

create or replace function authz.can_scoped(
  p_branch uuid, p_capability text, p_counter uuid, p_ref uuid
) returns boolean
language sql stable security definer
set search_path = ''
as $$
  select authz.can(p_branch, p_capability)
      or exists (
        select 1
        from public.user_permission_assignments a
        join public.branch_memberships m
          on m.branch_id = a.branch_id and m.user_id = a.user_id and m.status = 'ACTIVE'
        join public.branches b on b.id = a.branch_id and b.status = 'ACTIVE'
        join public.profiles p on p.user_id = a.user_id and p.status = 'ACTIVE'
        where a.branch_id = p_branch
          and a.user_id = (select auth.uid())
          and a.permission_code = p_capability
          and a.revoked_at is null
          and (a.expires_at is null or a.expires_at > now())
          and (a.scope_counter_id is null or a.scope_counter_id = p_counter)
          and (a.scope_ref_id is null or a.scope_ref_id = p_ref)
      );
$$;

-- Platform authority requires an active grant AND an MFA-verified (aal2)
-- session. A stolen password alone is not enough.
create or replace function authz.has_platform_capability(p_capability public.platform_capability)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select coalesce((select auth.jwt()) ->> 'aal', '') = 'aal2'
     and exists (
       select 1
       from public.platform_access_grants g
       join public.profiles p on p.user_id = g.user_id and p.status = 'ACTIVE'
       where g.user_id = (select auth.uid())
         and g.capability = p_capability
         and g.revoked_at is null
     );
$$;

create or replace function authz.is_platform()
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select authz.has_platform_capability('BRANCH_PROVISION')
      or authz.has_platform_capability('CENTRAL_REPORTS');
$$;

-- True when the target user belongs to a branch where the caller can manage
-- staff. Lets Owners see their own staff's profiles and nobody else's.
create or replace function authz.manages_user(p_target uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.branch_memberships t
    where t.user_id = p_target
      and authz.can(t.branch_id, 'STAFF_MANAGE')
  );
$$;

revoke all on all functions in schema authz from public, anon, authenticated;
grant execute on function
  authz.is_member(uuid),
  authz.has_role(uuid, public.app_role[]),
  authz.can(uuid, text),
  authz.can_scoped(uuid, text, uuid, uuid),
  authz.has_platform_capability(public.platform_capability),
  authz.is_platform(),
  authz.manages_user(uuid)
to authenticated;

-- -----------------------------------------------------------------------------
-- Row audit trigger for tables Owners may write directly.
-- -----------------------------------------------------------------------------
create or replace function private.audit_row_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row jsonb := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
begin
  perform private.log_activity(
    (v_row ->> 'branch_id')::uuid,
    lower(tg_table_name) || '.' || lower(tg_op),
    tg_table_name,
    (v_row ->> 'id')::uuid,
    jsonb_build_object(
      'old', case when tg_op <> 'INSERT' then to_jsonb(old) end,
      'new', case when tg_op <> 'DELETE' then to_jsonb(new) end
    )
  );
  return null;
end;
$$;

alter table public.billing_counters alter column created_by set default auth.uid();
alter table public.locations        alter column created_by set default auth.uid();

create trigger billing_counters_audit after insert or update on public.billing_counters
  for each row execute function private.audit_row_change();
create trigger locations_audit after insert or update on public.locations
  for each row execute function private.audit_row_change();

-- -----------------------------------------------------------------------------
-- Enable RLS everywhere (deny by default), then explicit policies.
-- -----------------------------------------------------------------------------
alter table public.profiles                    enable row level security;
alter table public.branches                    enable row level security;
alter table public.branch_settings             enable row level security;
alter table public.billing_counters            enable row level security;
alter table public.locations                   enable row level security;
alter table public.branch_memberships          enable row level security;
alter table public.platform_access_grants      enable row level security;
alter table public.permissions                 enable row level security;
alter table public.role_permissions            enable row level security;
alter table public.user_permission_assignments enable row level security;
alter table public.branch_invitations          enable row level security;
alter table public.counter_assignments         enable row level security;
alter table public.system_settings             enable row level security;
alter table public.activity_logs               enable row level security;

-- Belt and braces: wipe whatever privileges exist, then grant precisely.
revoke all on all tables    in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;

-- profiles --------------------------------------------------------------------
create policy profiles_select on public.profiles for select to authenticated
  using (
    user_id = (select auth.uid())
    or (select authz.is_platform())
    or authz.manages_user(user_id)
  );
create policy profiles_update_self on public.profiles for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
grant select on public.profiles to authenticated;
grant update (full_name, phone) on public.profiles to authenticated;

-- branches (writes only through platform RPCs) --------------------------------
create policy branches_select on public.branches for select to authenticated
  using (authz.is_member(id) or (select authz.is_platform()));
grant select on public.branches to authenticated;

-- branch_settings (writes only through RPC) -----------------------------------
create policy branch_settings_select on public.branch_settings for select to authenticated
  using (authz.is_member(branch_id) or (select authz.is_platform()));
grant select on public.branch_settings to authenticated;

-- billing_counters ------------------------------------------------------------
create policy billing_counters_select on public.billing_counters for select to authenticated
  using (authz.is_member(branch_id) or (select authz.is_platform()));
create policy billing_counters_insert on public.billing_counters for insert to authenticated
  with check (
    authz.can(branch_id, 'BRANCH_MANAGE')
    or (select authz.has_platform_capability('BRANCH_PROVISION'))
  );
create policy billing_counters_update on public.billing_counters for update to authenticated
  using (
    authz.can(branch_id, 'BRANCH_MANAGE')
    or (select authz.has_platform_capability('BRANCH_PROVISION'))
  )
  with check (
    authz.can(branch_id, 'BRANCH_MANAGE')
    or (select authz.has_platform_capability('BRANCH_PROVISION'))
  );
grant select on public.billing_counters to authenticated;
grant insert (branch_id, code, name) on public.billing_counters to authenticated;
grant update (name, status) on public.billing_counters to authenticated;

-- locations -------------------------------------------------------------------
create policy locations_select on public.locations for select to authenticated
  using (authz.is_member(branch_id) or (select authz.is_platform()));
create policy locations_insert on public.locations for insert to authenticated
  with check (
    authz.can(branch_id, 'BRANCH_MANAGE')
    or (select authz.has_platform_capability('BRANCH_PROVISION'))
  );
create policy locations_update on public.locations for update to authenticated
  using (
    authz.can(branch_id, 'BRANCH_MANAGE')
    or (select authz.has_platform_capability('BRANCH_PROVISION'))
  )
  with check (
    authz.can(branch_id, 'BRANCH_MANAGE')
    or (select authz.has_platform_capability('BRANCH_PROVISION'))
  );
grant select on public.locations to authenticated;
grant insert (branch_id, type, name, is_sellable) on public.locations to authenticated;
grant update (name, is_sellable, status) on public.locations to authenticated;

-- branch_memberships (writes only through RPC) --------------------------------
create policy branch_memberships_select on public.branch_memberships for select to authenticated
  using (
    user_id = (select auth.uid())
    or authz.can(branch_id, 'STAFF_MANAGE')
    or (select authz.is_platform())
  );
grant select on public.branch_memberships to authenticated;

-- platform_access_grants: a user may see only their own grants. No writes. -----
create policy platform_access_grants_select_own on public.platform_access_grants for select to authenticated
  using (user_id = (select auth.uid()));
grant select on public.platform_access_grants to authenticated;

-- Reference catalogues (not business data) ------------------------------------
create policy permissions_select on public.permissions for select to authenticated using (true);
create policy role_permissions_select on public.role_permissions for select to authenticated using (true);
grant select on public.permissions, public.role_permissions to authenticated;

-- user_permission_assignments (writes only through RPC) -----------------------
create policy upa_select on public.user_permission_assignments for select to authenticated
  using (
    user_id = (select auth.uid())
    or authz.can(branch_id, 'STAFF_MANAGE')
    or (select authz.is_platform())
  );
grant select on public.user_permission_assignments to authenticated;

-- branch_invitations: token_hash is never selectable ---------------------------
create policy branch_invitations_select on public.branch_invitations for select to authenticated
  using (authz.can(branch_id, 'STAFF_MANAGE') or (select authz.is_platform()));
grant select (id, branch_id, email, role, expires_at, invited_by, created_at,
              accepted_by, accepted_at, revoked_at, revoked_by)
  on public.branch_invitations to authenticated;

-- counter_assignments ---------------------------------------------------------
create policy counter_assignments_select on public.counter_assignments for select to authenticated
  using (
    (user_id = (select auth.uid()) and authz.is_member(branch_id))
    or authz.can(branch_id, 'STAFF_MANAGE')
    or authz.can(branch_id, 'COUNTER_ASSIGNMENT')
  );
grant select on public.counter_assignments to authenticated;

-- system_settings -------------------------------------------------------------
create policy system_settings_select on public.system_settings for select to authenticated
  using ((select authz.is_platform()));
grant select on public.system_settings to authenticated;

-- activity_logs (inserts only via private.log_activity) ------------------------
create policy activity_logs_select on public.activity_logs for select to authenticated
  using (
    (branch_id is not null and authz.can(branch_id, 'ACTIVITY_VIEW'))
    or (select authz.is_platform())
  );
grant select on public.activity_logs to authenticated;
