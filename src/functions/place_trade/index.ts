// Supabase Edge Function: place_trade
// This function accepts a request to place a binary trade and delegates the atomic wallet update + trade insertion
// to a secure DB RPC (binary_place_trade_atomic) defined in the SQL migration. The RPC must be adapted to your
// project's wallet schema (see migration comments).

import { serve } from 'std/server'
import { createClient } from '@supabase/supabase-js'

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!
const SUPABASE_SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY, { auth: { persistSession: false } })

serve(async (req) => {
  try {
    const { user_id, asset_symbol, direction, amount, interval_seconds, idempotency_key } = await req.json()

    if (!user_id || !asset_symbol || !direction || !amount || !interval_seconds) {
      return new Response(JSON.stringify({ error: 'invalid_payload' }), { status: 400 })
    }

    // Resolve asset_id and payout_percent
    const { data: assets, error: aerr } = await supabase.from('binary_assets').select('*').eq('symbol', asset_symbol).limit(1)
    if (aerr) throw aerr
    if (!assets || assets.length === 0) return new Response(JSON.stringify({ error: 'asset_not_found' }), { status: 404 })
    const asset = assets[0]

    const payoutPercent = asset.default_payout_percent

    // Call RPC to perform atomic placement.
    const { data, error } = await supabase.rpc('binary_place_trade_atomic', {
      p_user_id: user_id,
      p_asset_id: asset.id,
      p_direction: direction,
      p_amount: amount,
      p_interval_seconds: interval_seconds,
      p_payout_percent: payoutPercent,
      p_idempotency_key: idempotency_key || null
    })

    if (error) {
      console.error('place_trade rpc error', error)
      return new Response(JSON.stringify({ error: error.message || error }), { status: 400 })
    }

    return new Response(JSON.stringify({ ok: true, trade_id: data }), { status: 200 })
  } catch (err) {
    console.error('place_trade error', err)
    return new Response(JSON.stringify({ error: err.message || String(err) }), { status: 500 })
  }
})
