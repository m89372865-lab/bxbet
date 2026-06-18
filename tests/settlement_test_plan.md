# Binary Options Settlement Worker — Test Plan

This is a lightweight test plan and example curl commands to validate the settlement worker in a staging Supabase environment.

1) Ensure migrations are applied and simulate_tick is running to seed market ticks.
2) Place a PENDING trade using the place_trade Edge Function.

Example (replace variables):

curl -X POST https://<project>.functions.supabase.co/place_trade \
  -H 'Content-Type: application/json' \
  -d '{"user_id":"<USER_UUID>","asset_symbol":"BTC/USD","direction":"UP","amount":10,"interval_seconds":60,"idempotency_key":"test-1"}'

3) Fast-forward: wait until expiry_time (1 minute). Run settlement_worker function manually via the Functions dashboard or curl.

curl -X POST https://<project>.functions.supabase.co/settlement_worker

4) Check trade status and user wallet balance in Supabase.

SELECT * FROM binary_trades WHERE id = '<TRADE_ID>';
SELECT balance FROM wallets WHERE user_id = '<USER_UUID>';

5) Validate settlements table and audit logs.

SELECT * FROM binary_settlements WHERE trade_id = '<TRADE_ID>';
SELECT * FROM binary_audit_logs WHERE scope IN ('place_trade', 'settlement');


