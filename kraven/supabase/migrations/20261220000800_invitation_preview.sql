-- =============================================================================
-- KRAVEN 0008: invitation preview for the accept page
--
-- Lets the holder of an invitation link see who it is for (email, role,
-- branch) before signing in or creating an account. The token is 256 random
-- bits and only its hash is stored, so only someone holding the link can
-- look it up. Invalid, used, revoked and expired links return no row.
-- =============================================================================
create or replace function public.invitation_preview(p_token text)
returns table (email text, role public.app_role, branch_name text, expires_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select i.email::text, i.role, b.name, i.expires_at
  from public.branch_invitations i
  join public.branches b on b.id = i.branch_id
  where p_token ~ '^[0-9a-f]{64}$'
    and i.token_hash = sha256(convert_to(p_token, 'UTF8'))
    and i.accepted_at is null
    and i.revoked_at is null
    and i.expires_at > now()
    and b.status in ('DRAFT', 'ACTIVE');
$$;

revoke all on function public.invitation_preview(text) from public, anon, authenticated;
grant execute on function public.invitation_preview(text) to anon, authenticated;
