-- =============================================================================
-- KRAVEN 0005: server-only session revocation
--
-- When a membership is suspended or revoked, the server calls this with the
-- secret key to delete the user's auth sessions; their refresh tokens are
-- removed by Supabase's foreign-key cascade. RLS already denies access on the
-- next query; this also logs the user out on every device.
-- EXECUTE is granted only to service_role, never to anon or authenticated.
-- =============================================================================
create or replace function public.admin_sign_out_user(p_user_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from auth.sessions where user_id = p_user_id;
$$;

revoke all on function public.admin_sign_out_user(uuid) from public, anon, authenticated;
grant execute on function public.admin_sign_out_user(uuid) to service_role;
