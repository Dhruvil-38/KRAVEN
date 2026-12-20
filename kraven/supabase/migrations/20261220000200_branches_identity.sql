-- =============================================================================
-- KRAVEN 0002: platform, branches, identity & RBAC, store setup tables
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Profiles: safe application view of a user. Holds NO authority.
-- -----------------------------------------------------------------------------
create table public.profiles (
  user_id     uuid primary key references auth.users (id) on delete restrict,
  full_name   text not null default '' check (length(full_name) <= 120),
  phone       text check (phone is null or phone ~ '^\+?[0-9]{10,13}$'),
  status      public.profile_status not null default 'ACTIVE',
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create trigger profiles_updated_at before update on public.profiles
  for each row execute function private.set_updated_at();

-- Create a profile automatically when Supabase Auth creates a user.
-- raw_user_meta_data is user-editable, so only the display name is taken
-- from it, and never anything that grants access.
create or replace function private.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (user_id, full_name)
  values (
    new.id,
    left(coalesce(new.raw_user_meta_data ->> 'full_name', ''), 120)
  )
  on conflict (user_id) do nothing;
  return new;
end;
$$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function private.handle_new_auth_user();

-- -----------------------------------------------------------------------------
-- Branches
-- -----------------------------------------------------------------------------
create table public.branches (
  id             uuid primary key default gen_random_uuid(),
  code           text not null unique check (code ~ '^[A-Z0-9]{2,10}$'),
  name           text not null check (length(btrim(name)) between 2 and 120),
  legal_name     text check (legal_name is null or length(btrim(legal_name)) between 2 and 160),
  address_line1  text not null check (length(btrim(address_line1)) between 2 and 200),
  address_line2  text check (address_line2 is null or length(address_line2) <= 200),
  city           text not null check (length(btrim(city)) between 2 and 80),
  state          text not null check (length(btrim(state)) between 2 and 80),
  state_code     text check (state_code is null or state_code ~ '^[0-9]{2}$'),
  pincode        text not null check (pincode ~ '^[1-9][0-9]{5}$'),
  phone          text check (phone is null or phone ~ '^\+?[0-9]{10,13}$'),
  email          extensions.citext check (email is null or email::text ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  timezone       text not null default 'Asia/Kolkata',
  status         public.branch_status not null default 'DRAFT',
  status_reason  text check (status_reason is null or length(status_reason) <= 500),
  status_changed_at timestamptz,
  status_changed_by uuid references auth.users (id),
  created_by     uuid references auth.users (id),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create index branches_status_idx on public.branches (status);
create trigger branches_updated_at before update on public.branches
  for each row execute function private.set_updated_at();

create table public.branch_settings (
  branch_id               uuid primary key references public.branches (id) on delete restrict,
  invoice_prefix          text not null check (invoice_prefix ~ '^[A-Z0-9]{1,6}$'),
  fiscal_year_start_month smallint not null default 4 check (fiscal_year_start_month between 1 and 12),
  gst_registered          boolean not null default false,
  gstin                   text check (gstin is null or gstin ~ '^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$'),
  prices_include_tax      boolean not null default true,
  invoice_format          text not null default 'A4' check (invoice_format in ('A4', 'THERMAL')),
  rounding_mode           text not null default 'NEAREST_RUPEE' check (rounding_mode in ('NONE', 'NEAREST_RUPEE')),
  invoice_footer_note     text check (invoice_footer_note is null or length(invoice_footer_note) <= 300),
  -- Cashier return limits (brief §2): breaching any of them needs Owner approval.
  return_max_amount       numeric(14,2) not null default 0 check (return_max_amount >= 0),
  return_max_qty          numeric(18,3) not null default 0 check (return_max_qty >= 0),
  return_window_days      integer not null default 7 check (return_window_days between 0 and 365),
  whatsapp_mode           text not null default 'CLICK_TO_CHAT' check (whatsapp_mode in ('DISABLED', 'CLICK_TO_CHAT')),
  updated_by              uuid references auth.users (id),
  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now(),
  -- A GST-registered branch must have a GSTIN. KRAVEN never invents one.
  constraint branch_settings_gstin_required check (not gst_registered or gstin is not null)
);
create trigger branch_settings_updated_at before update on public.branch_settings
  for each row execute function private.set_updated_at();

create table public.billing_counters (
  id          uuid primary key default gen_random_uuid(),
  branch_id   uuid not null references public.branches (id) on delete restrict,
  code        text not null check (code ~ '^[A-Z0-9-]{1,10}$'),
  name        text not null check (length(btrim(name)) between 1 and 60),
  status      public.record_status not null default 'ACTIVE',
  created_by  uuid references auth.users (id),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (branch_id, code),
  unique (branch_id, id)
);
create trigger billing_counters_updated_at before update on public.billing_counters
  for each row execute function private.set_updated_at();

create table public.locations (
  id          uuid primary key default gen_random_uuid(),
  branch_id   uuid not null references public.branches (id) on delete restrict,
  type        public.location_type not null,
  name        text not null check (length(btrim(name)) between 1 and 60),
  is_sellable boolean not null,
  status      public.record_status not null default 'ACTIVE',
  created_by  uuid references auth.users (id),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (branch_id, name),
  unique (branch_id, id),
  constraint locations_quarantine_not_sellable check (type <> 'QUARANTINE' or not is_sellable)
);
create trigger locations_updated_at before update on public.locations
  for each row execute function private.set_updated_at();

-- -----------------------------------------------------------------------------
-- Memberships: the ONLY source of a user's role in a branch.
-- -----------------------------------------------------------------------------
create table public.branch_memberships (
  id                uuid primary key default gen_random_uuid(),
  branch_id         uuid not null references public.branches (id) on delete restrict,
  user_id           uuid not null references public.profiles (user_id) on delete restrict,
  role              public.app_role not null,
  status            public.membership_status not null default 'ACTIVE',
  status_reason     text check (status_reason is null or length(status_reason) <= 500),
  status_changed_at timestamptz,
  status_changed_by uuid references auth.users (id),
  invited_by        uuid references auth.users (id),
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  unique (branch_id, user_id)
);
create index branch_memberships_user_idx on public.branch_memberships (user_id) where status = 'ACTIVE';
create trigger branch_memberships_updated_at before update on public.branch_memberships
  for each row execute function private.set_updated_at();

-- -----------------------------------------------------------------------------
-- Platform authority. Not a role. Writable ONLY by the database owner (the
-- Supabase SQL editor). No application role has INSERT/UPDATE/DELETE.
-- -----------------------------------------------------------------------------
create table public.platform_access_grants (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles (user_id) on delete restrict,
  capability  public.platform_capability not null,
  note        text check (note is null or length(note) <= 300),
  granted_at  timestamptz not null default now(),
  revoked_at  timestamptz
);
create unique index platform_access_grants_active_uq
  on public.platform_access_grants (user_id, capability) where revoked_at is null;

-- -----------------------------------------------------------------------------
-- Capabilities. Each role has a fixed baseline set (role_permissions).
-- Only rows with assignable = true can be delegated to individual users, and
-- none of those grant financial visibility or approval authority.
-- -----------------------------------------------------------------------------
create table public.permissions (
  code        text primary key check (code ~ '^[A-Z_]{3,40}$'),
  description text not null,
  assignable  boolean not null default false,
  unique (code, assignable)
);

create table public.role_permissions (
  role             public.app_role not null,
  permission_code  text not null references public.permissions (code) on delete restrict,
  primary key (role, permission_code)
);

create table public.user_permission_assignments (
  id                uuid primary key default gen_random_uuid(),
  branch_id         uuid not null references public.branches (id) on delete restrict,
  user_id           uuid not null references public.profiles (user_id) on delete restrict,
  permission_code   text not null,
  -- Composite FK with assignable = true: a non-assignable capability (e.g. an
  -- approval) can never be inserted here, whoever does the inserting.
  assignable        boolean not null default true check (assignable),
  scope_counter_id  uuid,
  scope_ref_id      uuid,
  reason            text check (reason is null or length(reason) <= 300),
  granted_by        uuid not null references auth.users (id),
  granted_at        timestamptz not null default now(),
  expires_at        timestamptz,
  revoked_at        timestamptz,
  revoked_by        uuid references auth.users (id),
  revoke_reason     text check (revoke_reason is null or length(revoke_reason) <= 300),
  foreign key (permission_code, assignable) references public.permissions (code, assignable),
  foreign key (branch_id, scope_counter_id) references public.billing_counters (branch_id, id),
  constraint upa_expiry_after_grant check (expires_at is null or expires_at > granted_at)
);
create index upa_lookup_idx on public.user_permission_assignments (user_id, branch_id, permission_code)
  where revoked_at is null;

-- -----------------------------------------------------------------------------
-- Invitations. Only a SHA-256 hash of the token is stored.
-- -----------------------------------------------------------------------------
create table public.branch_invitations (
  id           uuid primary key default gen_random_uuid(),
  branch_id    uuid not null references public.branches (id) on delete restrict,
  email        extensions.citext not null check (email::text ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  role         public.app_role not null,
  token_hash   bytea not null unique,
  expires_at   timestamptz not null,
  invited_by   uuid not null references auth.users (id),
  created_at   timestamptz not null default now(),
  accepted_by  uuid references auth.users (id),
  accepted_at  timestamptz,
  revoked_at   timestamptz,
  revoked_by   uuid references auth.users (id),
  constraint invitation_single_outcome check (accepted_at is null or revoked_at is null)
);
create unique index branch_invitations_pending_uq on public.branch_invitations (branch_id, email)
  where accepted_at is null and revoked_at is null;

-- -----------------------------------------------------------------------------
-- Counter assignments (used from Phase 5 onwards).
-- -----------------------------------------------------------------------------
create table public.counter_assignments (
  id           uuid primary key default gen_random_uuid(),
  branch_id    uuid not null,
  counter_id   uuid not null,
  user_id      uuid not null references public.profiles (user_id) on delete restrict,
  assigned_by  uuid not null references auth.users (id),
  valid_from   timestamptz not null default now(),
  valid_to     timestamptz,
  revoked_at   timestamptz,
  revoked_by   uuid references auth.users (id),
  foreign key (branch_id, counter_id) references public.billing_counters (branch_id, id),
  constraint counter_assignment_range check (valid_to is null or valid_to > valid_from)
);
create index counter_assignments_user_idx on public.counter_assignments (user_id, branch_id) where revoked_at is null;

-- -----------------------------------------------------------------------------
-- Platform-wide settings (platform authority only).
-- -----------------------------------------------------------------------------
create table public.system_settings (
  key         text primary key check (key ~ '^[a-z0-9_.]{2,60}$'),
  value       jsonb not null,
  updated_by  uuid references auth.users (id),
  updated_at  timestamptz not null default now()
);

-- -----------------------------------------------------------------------------
-- Activity log (append-only).
-- -----------------------------------------------------------------------------
create table public.activity_logs (
  id           bigint generated always as identity primary key,
  branch_id    uuid references public.branches (id) on delete restrict,
  actor_id     uuid references auth.users (id),
  action       text not null check (action ~ '^[a-z0-9_.]{3,80}$'),
  entity_type  text not null check (length(entity_type) <= 60),
  entity_id    uuid,
  details      jsonb not null default '{}'::jsonb,
  created_at   timestamptz not null default now()
);
create index activity_logs_branch_idx on public.activity_logs (branch_id, created_at desc);
create index activity_logs_entity_idx on public.activity_logs (entity_type, entity_id);
create trigger activity_logs_append_only before update or delete on public.activity_logs
  for each row execute function private.reject_mutation();
create trigger activity_logs_no_truncate before truncate on public.activity_logs
  for each statement execute function private.reject_mutation();

-- Internal logger, called only from SECURITY DEFINER RPCs. Not granted.
create or replace function private.log_activity(
  p_branch_id   uuid,
  p_action      text,
  p_entity_type text,
  p_entity_id   uuid,
  p_details     jsonb default '{}'::jsonb
) returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.activity_logs (branch_id, actor_id, action, entity_type, entity_id, details)
  values (p_branch_id, auth.uid(), p_action, p_entity_type, p_entity_id, coalesce(p_details, '{}'::jsonb));
$$;

-- -----------------------------------------------------------------------------
-- Seed: capability catalogue and the fixed role baselines.
-- -----------------------------------------------------------------------------
insert into public.permissions (code, description, assignable) values
  -- Delegable per-user permissions (brief §3). None of these are financial or approvals.
  ('RECEIVING_RECORD',   'Record delivered goods (cannot approve)',              true),
  ('DELIVERY_PREPARE',   'Prepare delivery orders',                              true),
  ('DELIVERY_DISPATCH',  'Dispatch delivery orders',                             true),
  ('DELIVERY_COMPLETE',  'Complete deliveries and upload proof of delivery',     true),
  ('RETURN_PROCESS',     'Process returns within Owner-set limits',              true),
  ('COUNTER_ASSIGNMENT', 'Assign cashiers to billing counters',                  true),
  -- Role-only capabilities (never delegable).
  ('BRANCH_MANAGE',      'Edit branch counters, locations and settings',         false),
  ('STAFF_MANAGE',       'Invite staff, suspend memberships, grant permissions', false),
  ('PRODUCT_MANAGE',     'Create and edit products, units and prices',           false),
  ('PRICE_VIEW',         'See selling prices',                                   false),
  ('COST_VIEW',          'See purchase costs, margins and profit',               false),
  ('POS_SELL',           'Create sales at a billing counter',                    false),
  ('INVOICE_VIEW',       'View and print branch invoices',                       false),
  ('INVOICE_CANCEL',     'Cancel a posted invoice',                              false),
  ('DISCOUNT_APPLY',     'Apply discounts within Owner-set limits',              false),
  ('CASH_SESSION_OWN',   'Open and close own counter cash session',              false),
  ('CASH_REVIEW',        'Review cash variances',                                false),
  ('STOCK_VIEW',         'See Godown/Shelf stock, batches and expiry',           false),
  ('STOCK_VIEW_SELLABLE','See sellable stock quantities',                        false),
  ('STOCK_TRANSFER',     'Record Godown/Shelf transfers',                        false),
  ('AUDIT_SUBMIT',       'Submit physical stock counts',                         false),
  ('APPROVE_AUDIT',      'Approve stock audit adjustments',                      false),
  ('APPROVE_RECEIPT',    'Approve goods receipts',                               false),
  ('APPROVE_RETURN',     'Approve over-limit returns',                           false),
  ('APPROVE_DISCOUNT',   'Approve over-limit discounts',                         false),
  ('SUPPLIER_MANAGE',    'Manage suppliers, purchase orders and supplier payments', false),
  ('CREDIT_MANAGE',      'Approve business credit and set limits',               false),
  ('DELIVERY_MANAGE',    'Oversee deliveries',                                   false),
  ('FINANCE_MANAGE',     'Expenses, salaries, costing periods',                  false),
  ('REPORT_VIEW',        'Financial and operational reports',                    false),
  ('DAY_CLOSE',          'Perform daily closing',                                false),
  ('ACTIVITY_VIEW',      'View the branch activity log',                         false);

-- OWNER_ADMIN gets every capability.
insert into public.role_permissions (role, permission_code)
select 'OWNER_ADMIN'::public.app_role, code from public.permissions;

insert into public.role_permissions (role, permission_code) values
  ('CASHIER', 'POS_SELL'),
  ('CASHIER', 'PRICE_VIEW'),
  ('CASHIER', 'INVOICE_VIEW'),
  ('CASHIER', 'DISCOUNT_APPLY'),
  ('CASHIER', 'RETURN_PROCESS'),
  ('CASHIER', 'CASH_SESSION_OWN'),
  ('CASHIER', 'STOCK_VIEW_SELLABLE'),
  ('INVENTORY_CAPTAIN', 'STOCK_VIEW'),
  ('INVENTORY_CAPTAIN', 'STOCK_VIEW_SELLABLE'),
  ('INVENTORY_CAPTAIN', 'STOCK_TRANSFER'),
  ('INVENTORY_CAPTAIN', 'AUDIT_SUBMIT');
