-- Revoke public RPC access. The function is now ONLY reachable via the
-- aviator-admin-peek Edge Function, which verifies a Firebase ID token before
-- calling it with the verified UID.
REVOKE EXECUTE ON FUNCTION public.aviator_admin_peek(TEXT) FROM anon, authenticated, public;
GRANT EXECUTE ON FUNCTION public.aviator_admin_peek(TEXT) TO service_role;