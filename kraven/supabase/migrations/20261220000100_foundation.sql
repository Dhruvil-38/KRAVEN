-- =============================================================================
-- KRAVEN 0001: foundation
-- Schemas, deny-by-default privileges, shared enums and helper triggers.
--
-- Security model summary (see docs/01-architecture-and-plan.md §5):
--   * public  : exposed through the Supabase Data API. Every table has RLS and
--               explicit grants. Nothing is granted by default.
--   * authz   : NOT exposed. Authorization helper functions used inside RLS
--               policies and RPCs.
--   * private : NOT exposed. Trigger functions and internal helpers. No grants.
-- =============================================================================

create extension if not exists citext with schema extensions;
create extension if not exists btree_gist with schema extensions;

create schema if not exists authz;
create schema if not exists private;

revoke all on schema authz from public;
revoke all on schema private from public;
-- RLS policy expressions run as the calling role, so it needs USAGE on the
-- schema that holds the helper functions (EXECUTE is granted per function).
grant usage on schema authz to authenticated;

-- -----------------------------------------------------------------------------
-- Deny by default. Supabase grants ALL on new public objects to anon and
-- authenticated through default privileges. Remove that for every object the
-- migration role creates from now on. Each object gets explicit grants instead.
-- -----------------------------------------------------------------------------
-- PostgreSQL grants EXECUTE on every new function to PUBLIC. That is a global
-- default, and a per-schema ALTER DEFAULT PRIVILEGES cannot remove it, so it
-- is revoked globally.
alter default privileges revoke execute on functions from public;
alter default privileges in schema public revoke all on tables    from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke all on functions from anon, authenticated, public;
alter default privileges in schema authz   revoke all on functions from anon, authenticated, public;
alter default privileges in schema private revoke all on functions from anon, authenticated, public;

-- -----------------------------------------------------------------------------
-- Enums
-- -----------------------------------------------------------------------------
create type public.app_role as enum ('OWNER_ADMIN', 'CASHIER', 'INVENTORY_CAPTAIN');
create type public.branch_status as enum ('DRAFT', 'ACTIVE', 'SUSPENDED', 'ARCHIVED');
create type public.membership_status as enum ('ACTIVE', 'SUSPENDED', 'REVOKED');
create type public.profile_status as enum ('ACTIVE', 'DISABLED');
create type public.record_status as enum ('ACTIVE', 'INACTIVE');
create type public.platform_capability as enum ('BRANCH_PROVISION', 'CENTRAL_REPORTS');
create type public.location_type as enum ('GODOWN', 'SHELF', 'QUARANTINE', 'OTHER');

-- -----------------------------------------------------------------------------
-- Helper triggers
-- -----------------------------------------------------------------------------
create or replace function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- Used on append-only tables (ledgers, activity log). Blocks UPDATE/DELETE for
-- every role, including service_role. Corrections are new reversing rows.
create or replace function private.reject_mutation()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'table %.% is append-only', tg_table_schema, tg_table_name
    using errcode = '42501';
end;
$$;
