# Binary Options Module — Design & Implementation

This document describes the initial design, DB migrations, and Edge Function scaffolds for the Binary Options Trading module. It is intended as a foundation that plugs into the existing Supabase (Postgres) backend of the project. It focuses on the server-side trading engine, market simulator (OTC generator), exposure-driven biasing, and secure trade lifecycle.

This branch contains:
- migrations/0001_create_binary_options.sql — SQL to create schema objects required for the module.
- docs/binary-options-design.md — this design document (detailed below).
- src/functions/simulate_tick/index.ts — Supabase Edge Function scaffold to generate one simulator tick and persist/emit a candle.
- src/functions/place_trade/index.ts — Supabase Edge Function scaffold to place a trade (invokes a DB RPC to perform atomic wallet deduction + trade insert).

Overview
--------
Goals implemented in this branch (MVP foundations):
- DB schema for assets, ticks, trades, settlements, and audit logs.
- A safe exposures view for computing short-term exposure per asset+interval.
- An Edge Function scaffold to run the market simulator in single-tick mode (suitable to be scheduled/cron'd by Supabase or called ad-hoc).
- An Edge Function scaffold for secure trade placement which delegates atomic balance updates to a DB RPC (the RPC is included as a template in the SQL migration — adapt as needed to your existing wallet table names).

Please review and adapt the RPC integration to match your existing users/wallets table schema. The code is heavily commented and intended to be production-ready after wiring to your specific balance table and adding secrets in Supabase.

Design summary (repeated)
-------------------------
- Assets: seeded with BTC/USD, ETH/USD, EUR/USD, USD/JPY by default.
- Durations: 60s, 120s, 300s.
- Payout semantics: payout_percent is profit percent (e.g., 80 -> stake + 80% on win).
- Simulator: GBM-based generator with volatility bursts, mean reversion, and two bias layers:
  - Short-term exposure bias: computed from pending trades and applied per-tick to nudge price toward minimizing house exposure.
  - Long-term house-edge control: moving-window nudge to meet target house win-rate over time.

Security notes
--------------
- All trade placement and settlement must be executed server-side in DB transactions; client cannot modify balances or settlement logic.
- Use Supabase service_role key ONLY in server-side Edge Functions or trusted workers.
- Admin simulator controls and tuning UI should be behind admin auth and never exposed to normal users.

Next steps after merging this branch
-----------------------------------
1) Adapt and wire the DB RPC place_trade_atomic in the SQL migration to your wallet table and user model.
2) Deploy the Edge Functions to Supabase and configure a scheduler to call simulate_tick every second (or desired frequency).
3) Implement the settlement worker (scheduled function or background worker) to settle PENDING trades at expiry. A settlement RPC template is included as comments in the migration.
4) Implement the frontend UI and WebSocket/Supabase Realtime listeners to receive ticks and settlements.


