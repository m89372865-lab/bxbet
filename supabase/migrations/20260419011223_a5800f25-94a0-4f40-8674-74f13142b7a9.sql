-- ============ ROLES (security-definer pattern, no privilege escalation) ============
CREATE TYPE public.app_role AS ENUM ('admin', 'user');

CREATE TABLE public.user_roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  -- We use Firebase UID as a TEXT key (not auth.users) since auth lives in Firebase
  firebase_uid TEXT NOT NULL,
  role public.app_role NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (firebase_uid, role)
);

ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

-- No one can read/write roles from client; only service_role (Edge Functions) manages this
CREATE POLICY "Service role only" ON public.user_roles FOR ALL USING (false) WITH CHECK (false);

-- Security definer function — checks role for a Firebase UID
CREATE OR REPLACE FUNCTION public.has_firebase_role(_uid TEXT, _role public.app_role)
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE firebase_uid = _uid AND role = _role
  )
$$;

-- ============ AVIATOR ROUNDS ============
CREATE TABLE public.aviator_rounds (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  round_no BIGINT NOT NULL,
  phase TEXT NOT NULL CHECK (phase IN ('waiting','flying','crashed')),
  -- Pre-committed hash: SHA-256(server_seed:public_salt). Public.
  server_seed_hash TEXT NOT NULL,
  public_salt TEXT NOT NULL,
  -- Server seed: revealed ONLY when phase='crashed'. NULL during waiting/flying.
  server_seed TEXT,
  -- Crash multiplier: revealed ONLY when phase='crashed'. NULL during waiting/flying.
  crash_point NUMERIC(10,2),
  start_at TIMESTAMPTZ NOT NULL,
  crash_at TIMESTAMPTZ,
  next_round_at TIMESTAMPTZ NOT NULL,
  -- Internal: the hidden pre-generated crash, used by tick fn but NEVER exposed
  -- via RLS to non-admins. Stored in same row for atomicity.
  hidden_crash NUMERIC(10,2) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX idx_aviator_rounds_no ON public.aviator_rounds (round_no);
CREATE INDEX idx_aviator_rounds_phase ON public.aviator_rounds (phase, start_at);

ALTER TABLE public.aviator_rounds ENABLE ROW LEVEL SECURITY;

-- Public can read NON-SENSITIVE columns. We achieve this with a view + denying
-- direct table SELECT to anon/authenticated. Actually, RLS column-level isn't
-- a thing — instead, we expose a view and only grant SELECT on the view.

REVOKE ALL ON public.aviator_rounds FROM anon, authenticated;

CREATE OR REPLACE VIEW public.aviator_rounds_public
WITH (security_invoker = true)
AS
SELECT
  id,
  round_no,
  phase,
  server_seed_hash,
  public_salt,
  start_at,
  crash_at,
  next_round_at,
  -- Reveal crash_point only when round is crashed
  CASE WHEN phase = 'crashed' THEN crash_point ELSE NULL END AS crash_point,
  CASE WHEN phase = 'crashed' THEN server_seed ELSE NULL END AS server_seed,
  created_at
FROM public.aviator_rounds;

GRANT SELECT ON public.aviator_rounds_public TO anon, authenticated;

-- ============ AVIATOR BETS ============
CREATE TABLE public.aviator_bets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  round_id UUID NOT NULL REFERENCES public.aviator_rounds(id) ON DELETE CASCADE,
  round_no BIGINT NOT NULL,
  firebase_uid TEXT NOT NULL,
  amount INTEGER NOT NULL CHECK (amount > 0),
  auto_cashout NUMERIC(10,2),
  cashed_out BOOLEAN NOT NULL DEFAULT false,
  cashout_multiplier NUMERIC(10,2),
  result TEXT CHECK (result IN ('win','lose')),
  payout INTEGER NOT NULL DEFAULT 0,
  -- Idempotency to prevent duplicate bet/cashout from retries or replays
  idempotency_key TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_aviator_bets_round ON public.aviator_bets (round_id);
CREATE INDEX idx_aviator_bets_user ON public.aviator_bets (firebase_uid, created_at DESC);

ALTER TABLE public.aviator_bets ENABLE ROW LEVEL SECURITY;

-- Bets are written/read only via Edge Functions (service_role bypasses RLS).
-- Clients see their own via a view filtered by Firebase UID passed in header — but
-- since we have no Supabase auth, we expose a SECURITY DEFINER function instead
-- (Phase 2). For now, lock everything down.
CREATE POLICY "No direct access" ON public.aviator_bets FOR ALL USING (false) WITH CHECK (false);

-- ============ REALTIME ============
-- Enable realtime on the rounds table so clients can subscribe to phase/state changes
ALTER PUBLICATION supabase_realtime ADD TABLE public.aviator_rounds;
ALTER TABLE public.aviator_rounds REPLICA IDENTITY FULL;