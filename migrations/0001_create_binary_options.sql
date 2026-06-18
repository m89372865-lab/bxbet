-- 0001_create_binary_options.sql
-- Migration for Binary Options module: assets, market_ticks, trades, settlements, and helper functions/views.

-- NOTE: This migration creates the module tables but does not modify any existing wallet or users tables.
-- You must adapt the RPC functions below to use your project's users/wallets table names and columns.

BEGIN;

-- Enums
DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'trade_direction') THEN
        CREATE TYPE trade_direction AS ENUM ('UP','DOWN');
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'trade_status') THEN
        CREATE TYPE trade_status AS ENUM ('PENDING','WON','LOST','CANCELLED');
    END IF;
END$$;

-- Assets
CREATE TABLE IF NOT EXISTS binary_assets (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    symbol text NOT NULL UNIQUE,
    base_currency text,
    quote_currency text,
    min_bet numeric(18,2) DEFAULT 1.00,
    max_bet numeric(18,2) DEFAULT 10000.00,
    default_payout_percent numeric(5,2) DEFAULT 80.00,
    volatility_params jsonb DEFAULT '{}',
    created_at timestamptz DEFAULT now()
);

-- Seed default assets
INSERT INTO binary_assets (symbol, base_currency, quote_currency, min_bet, max_bet, default_payout_percent)
SELECT * FROM (VALUES
  ('BTC/USD','BTC','USD', 1.00, 10000.00, 80.00),
  ('ETH/USD','ETH','USD', 1.00, 10000.00, 80.00),
  ('EUR/USD','EUR','USD', 1.00, 10000.00, 80.00),
  ('USD/JPY','USD','JPY', 1.00, 10000.00, 80.00)
) AS t(symbol, base_currency, quote_currency, min_bet, max_bet, default_payout_percent)
ON CONFLICT (symbol) DO NOTHING;

-- Market ticks (candles)
CREATE TABLE IF NOT EXISTS binary_market_ticks (
    id bigserial PRIMARY KEY,
    asset_id uuid REFERENCES binary_assets(id) ON DELETE CASCADE,
    interval_seconds int NOT NULL,
    timestamp timestamptz NOT NULL, -- candle end timestamp
    open numeric(30,10) NOT NULL,
    high numeric(30,10) NOT NULL,
    low numeric(30,10) NOT NULL,
    close numeric(30,10) NOT NULL,
    volume numeric(24,6) DEFAULT 0,
    simulated boolean DEFAULT TRUE,
    created_at timestamptz DEFAULT now(),
    UNIQUE (asset_id, interval_seconds, timestamp)
);
CREATE INDEX IF NOT EXISTS idx_binary_market_ticks_asset_time ON binary_market_ticks(asset_id, interval_seconds, timestamp DESC);

-- Trades
CREATE TABLE IF NOT EXISTS binary_trades (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL,
    asset_id uuid REFERENCES binary_assets(id) ON DELETE RESTRICT,
    direction trade_direction NOT NULL,
    amount numeric(18,2) NOT NULL,
    payout_percent numeric(5,2) NOT NULL,
    entry_price numeric(30,10) NOT NULL,
    entry_time timestamptz NOT NULL,
    expiry_time timestamptz NOT NULL,
    interval_seconds int NOT NULL,
    status trade_status NOT NULL DEFAULT 'PENDING',
    settlement_price numeric(30,10),
    settlement_time timestamptz,
    idempotency_key text,
    created_at timestamptz DEFAULT now(),
    updated_at timestamptz DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_binary_trades_status_expiry ON binary_trades(status, expiry_time);

-- Settlements & audit
CREATE TABLE IF NOT EXISTS binary_settlements (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    trade_id uuid REFERENCES binary_trades(id) ON DELETE CASCADE,
    result jsonb NOT NULL,
    created_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS binary_audit_logs (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    scope text,
    detail jsonb,
    created_at timestamptz DEFAULT now()
);

-- A view to compute short-term exposure for pending trades by asset + interval
CREATE OR REPLACE VIEW binary_exposures_current AS
SELECT
  asset_id,
  interval_seconds,
  COALESCE(SUM(CASE WHEN direction = 'UP' THEN amount * (payout_percent/100.0) ELSE 0 END),0) AS exposure_up,
  COALESCE(SUM(CASE WHEN direction = 'DOWN' THEN amount * (payout_percent/100.0) ELSE 0 END),0) AS exposure_down,
  COUNT(*) FILTER (WHERE direction='UP') AS count_up,
  COUNT(*) FILTER (WHERE direction='DOWN') AS count_down
FROM binary_trades
WHERE status = 'PENDING' AND expiry_time > now() - interval '1 hour'
GROUP BY asset_id, interval_seconds;

-- Template RPC to place a trade atomically.
-- IMPORTANT: adapt the wallet_balance table/columns to your project's schema.
-- The example below assumes the existence of a table `wallets(user_id uuid PRIMARY KEY, balance numeric)`.

-- Drop if exists (so repeated migrations can be idempotent during development)
DROP FUNCTION IF EXISTS binary_place_trade_atomic(uuid, uuid, trade_direction, numeric, int, int, text);

CREATE OR REPLACE FUNCTION binary_place_trade_atomic(
  p_user_id uuid,
  p_asset_id uuid,
  p_direction trade_direction,
  p_amount numeric,
  p_interval_seconds int,
  p_payout_percent numeric,
  p_idempotency_key text
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE
  v_balance numeric;
  v_entry_price numeric;
  v_trade_id uuid := gen_random_uuid();
BEGIN
  -- Lock wallet row and check balance. Replace 'wallets' with your actual wallet table.
  -- Example wallet table (developer must adapt): wallets(user_id uuid PRIMARY KEY, balance numeric)
  SELECT balance INTO v_balance FROM wallets WHERE user_id = p_user_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'wallet_not_found';
  END IF;
  IF v_balance < p_amount THEN
    RAISE EXCEPTION 'insufficient_funds';
  END IF;

  -- Determine entry price: latest known price (most recent close) for the asset at base interval (60s)
  SELECT close INTO v_entry_price FROM binary_market_ticks WHERE asset_id = p_asset_id ORDER BY timestamp DESC LIMIT 1;
  IF v_entry_price IS NULL THEN
    -- If no tick exists yet, fail — the simulator must be running
    RAISE EXCEPTION 'no_market_data';
  END IF;

  -- Deduct balance
  UPDATE wallets SET balance = balance - p_amount WHERE user_id = p_user_id;

  -- Insert trade record
  INSERT INTO binary_trades(id, user_id, asset_id, direction, amount, payout_percent,
    entry_price, entry_time, expiry_time, interval_seconds, status, idempotency_key, created_at, updated_at)
  VALUES (v_trade_id, p_user_id, p_asset_id, p_direction, p_amount, p_payout_percent, v_entry_price, now(), now() + (p_interval_seconds || ' seconds')::interval, p_interval_seconds, 'PENDING', p_idempotency_key, now(), now());

  -- Audit
  INSERT INTO binary_audit_logs(scope, detail) VALUES ('place_trade', jsonb_build_object('user_id', p_user_id, 'trade_id', v_trade_id, 'amount', p_amount));

  RETURN v_trade_id;
END; $$;

-- NOTE: The developer must adapt the above RPC to update the correct wallet table and follow the project's balance ledger (for example, if the project uses ledger-style rows, perform an insert into ledger instead of direct wallet update).

COMMIT;
