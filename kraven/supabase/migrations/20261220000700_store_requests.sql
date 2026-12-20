-- =============================================================================
-- KRAVEN 0007: public "open a store" requests and their platform review queue
--
--   * Anyone (signed out) may SUBMIT a request through submit_store_request.
--     Nobody but the platform may READ requests (RLS); anon has no table access.
--   * The platform approves a request by creating its branch in the same
--     transaction (create_branch_from_request), or rejects it with a reason.
--   * Abuse limits: one PENDING request per email (repeat submissions are
--     accepted silently, so the form never reveals what is on file) and a
--     global cap of 30 new requests per hour.
-- =============================================================================

create type public.store_request_status as enum ('PENDING', 'APPROVED', 'REJECTED');
create type public.store_business_type  as enum ('RETAIL', 'WHOLESALE', 'CONVENIENCE', 'MIXED');

create table public.store_requests (
  id            uuid primary key default gen_random_uuid(),
  business_name text not null check (length(business_name) between 2 and 120),
  contact_name  text not null check (length(contact_name) between 2 and 120),
  email         extensions.citext not null
                check (length(email::text) <= 254 and email::text ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  phone         text not null check (phone ~ '^\+?[0-9]{10,13}$'),
  city          text not null check (length(city) between 2 and 80),
  state_code    text not null check (state_code ~ '^[0-9]{2}$'),
  business_type public.store_business_type not null,
  gstin         text check (gstin is null or gstin ~ '^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$'),
  message       text check (message is null or length(message) <= 2000),
  status        public.store_request_status not null default 'PENDING',
  review_note   text check (review_note is null or length(review_note) between 3 and 500),
  reviewed_by   uuid references auth.users (id),
  reviewed_at   timestamptz,
  branch_id     uuid references public.branches (id) on delete restrict,
  created_at    timestamptz not null default now(),
  constraint store_requests_review_consistent check ((status = 'PENDING') = (reviewed_at is null)),
  constraint store_requests_approved_has_branch check (status <> 'APPROVED' or branch_id is not null),
  constraint store_requests_rejected_has_note check (status <> 'REJECTED' or review_note is not null)
);
create unique index store_requests_one_pending_per_email on public.store_requests (email) where status = 'PENDING';
create index store_requests_status_idx on public.store_requests (status, created_at desc);
create unique index store_requests_branch_idx on public.store_requests (branch_id) where branch_id is not null;

alter table public.store_requests enable row level security;
revoke all on public.store_requests from anon, authenticated;
grant select on public.store_requests to authenticated;
create policy store_requests_platform_read on public.store_requests
  for select to authenticated using (authz.is_platform());

-- -----------------------------------------------------------------------------
-- submit_store_request: public. Returns nothing, so a caller learns nothing
-- about existing requests.
-- -----------------------------------------------------------------------------
create or replace function public.submit_store_request(p jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email text := lower(private.clean(p ->> 'email'));
  v_id    uuid;
begin
  if jsonb_typeof(p) is distinct from 'object' then
    raise exception 'invalid_payload' using errcode = '22023';
  end if;
  if (select count(*) from public.store_requests where created_at > now() - interval '1 hour') >= 30 then
    raise exception 'rate_limited' using errcode = '54000';
  end if;
  if v_email is null then
    raise exception 'invalid_email' using errcode = '22023';
  end if;
  if exists (select 1 from public.store_requests where email = v_email::extensions.citext and status = 'PENDING') then
    return;
  end if;

  begin
    insert into public.store_requests (
      business_name, contact_name, email, phone, city, state_code, business_type, gstin, message
    ) values (
      private.clean(p ->> 'business_name'),
      private.clean(p ->> 'contact_name'),
      v_email,
      private.clean(p ->> 'phone'),
      private.clean(p ->> 'city'),
      private.clean(p ->> 'state_code'),
      (p ->> 'business_type')::public.store_business_type,
      upper(private.clean(p ->> 'gstin')),
      private.clean(p ->> 'message')
    ) returning id into v_id;
  exception
    when check_violation or not_null_violation or invalid_text_representation then
      raise exception 'invalid_request' using errcode = '22023';
    when unique_violation then
      return; -- a concurrent duplicate from the same email
  end;

  perform private.log_activity(null, 'store_request.submitted', 'store_request', v_id, '{}'::jsonb);
end;
$$;

-- -----------------------------------------------------------------------------
-- create_branch_from_request: platform BRANCH_PROVISION. Creates the branch
-- (all create_branch rules apply) and approves the request atomically.
-- -----------------------------------------------------------------------------
create or replace function public.create_branch_from_request(p_request_id uuid, p jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid    uuid := private.require_uid();
  v_status public.store_request_status;
  v_branch uuid;
begin
  if not authz.has_platform_capability('BRANCH_PROVISION') then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select status into v_status from public.store_requests where id = p_request_id for update;
  if not found then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if v_status <> 'PENDING' then
    raise exception 'request_not_pending' using errcode = '22023';
  end if;

  v_branch := public.create_branch(p);

  update public.store_requests
     set status = 'APPROVED', branch_id = v_branch, reviewed_by = v_uid, reviewed_at = now()
   where id = p_request_id;
  perform private.log_activity(v_branch, 'store_request.approved', 'store_request', p_request_id, '{}'::jsonb);
  return v_branch;
end;
$$;

-- -----------------------------------------------------------------------------
-- reject_store_request: platform BRANCH_PROVISION, reason required.
-- -----------------------------------------------------------------------------
create or replace function public.reject_store_request(p_request_id uuid, p_note text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid    uuid := private.require_uid();
  v_note   text := private.clean(p_note);
  v_status public.store_request_status;
begin
  if not authz.has_platform_capability('BRANCH_PROVISION') then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if v_note is null or length(v_note) < 3 then
    raise exception 'reason_required' using errcode = '22023';
  end if;
  select status into v_status from public.store_requests where id = p_request_id for update;
  if not found then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if v_status <> 'PENDING' then
    raise exception 'request_not_pending' using errcode = '22023';
  end if;

  update public.store_requests
     set status = 'REJECTED', review_note = left(v_note, 500), reviewed_by = v_uid, reviewed_at = now()
   where id = p_request_id;
  perform private.log_activity(null, 'store_request.rejected', 'store_request', p_request_id,
    jsonb_build_object('reason', left(v_note, 500)));
end;
$$;

revoke all on function
  public.submit_store_request(jsonb),
  public.create_branch_from_request(uuid, jsonb),
  public.reject_store_request(uuid, text)
from public, anon, authenticated;

grant execute on function public.submit_store_request(jsonb) to anon, authenticated;
grant execute on function
  public.create_branch_from_request(uuid, jsonb),
  public.reject_store_request(uuid, text)
to authenticated;
