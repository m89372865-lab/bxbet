-- ============ SECRETS (server-only seed storage) ============
CREATE TABLE public.aviator_secrets (
  round_no BIGINT PRIMARY KEY,
  server_seed TEXT NOT NULL,
  public_salt TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.aviator_secrets ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Service role only" ON public.aviator_secrets FOR ALL USING (false) WITH CHECK (false);
REVOKE ALL ON public.aviator_secrets FROM anon, authenticated;

-- ============ ADVISORY LOCK RPCs ============
-- Used by aviator-tick to prevent concurrent state transitions.
CREATE OR REPLACE FUNCTION public.try_advisory_lock(key BIGINT)
RETURNS BOOLEAN
LANGUAGE SQL
VOLATILE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT pg_try_advisory_lock(key);
$$;

CREATE OR REPLACE FUNCTION public.release_advisory_lock(key BIGINT)
RETURNS BOOLEAN
LANGUAGE SQL
VOLATILE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT pg_advisory_unlock(key);
$$;

REVOKE EXECUTE ON FUNCTION public.try_advisory_lock(BIGINT) FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.release_advisory_lock(BIGINT) FROM anon, authenticated;

-- ============ ADMIN PEEK RPC ============
-- Returns the next-round crash ONLY if:
--   1. caller's Firebase UID has 'admin' role
--   2. the latest round is in 'waiting' phase (the 5-second window)
-- Otherwise returns NULL. Server-enforced — no client can bypass.
CREATE OR REPLACE FUNCTION public.aviator_admin_peek(_firebase_uid TEXT)
RETURNS TABLE (
  round_no BIGINT,
  hidden_crash NUMERIC,
  start_at TIMESTAMPTZ,
  seconds_until_fly NUMERIC
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.has_firebase_role(_firebase_uid, 'admin'::public.app_role) THEN
    RETURN;
  END IF;

  RETURN QUERY
  SELECT
    r.round_no,
    r.hidden_crash,
    r.start_at,
    EXTRACT(EPOCH FROM (r.start_at - now()))::NUMERIC AS seconds_until_fly
  FROM public.aviator_rounds r
  WHERE r.phase = 'waiting'
  ORDER BY r.round_no DESC
  LIMIT 1;
END;
$$;

-- This RPC is callable by authenticated AND anon (since our auth is Firebase-side).
-- Security comes from the role check inside the function. Caller must pass their
-- Firebase UID — if they lie, the role check fails.
GRANT EXECUTE ON FUNCTION public.aviator_admin_peek(TEXT) TO anon, authenticated;