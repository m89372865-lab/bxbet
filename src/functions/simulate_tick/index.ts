// Supabase Edge Function: simulate_tick
// This function generates one simulator tick for a given asset and interval, applies exposure-based bias,
// persists a market tick/candle and emits a notification for realtime clients.

import { serve } from 'std/server'
import { createClient } from '@supabase/supabase-js'

// Supabase service role key must be set in the Function's environment variables.
const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!
const SUPABASE_SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY, { auth: { persistSession: false } })

// Configurable generator parameters (tweak in admin UI / env)
const CONFIG = {
  dtSeconds: 1, // tick frequency in seconds — schedule the function accordingly
  mu: 0.0, // baseline drift per second
  sigma: 0.002, // baseline volatility per sqrt(second)
  maxBiasPerTick: 0.002, // 0.2% per tick
  exposureSmoothing: 0.5 // smoothing factor when applying bias
}

// Utility: normal random using Box-Muller
function randn_bm(): number {
  let u = 0, v = 0
  while(u === 0) u = Math.random()
  while(v === 0) v = Math.random()
  return Math.sqrt(-2.0 * Math.log(u)) * Math.cos(2.0 * Math.PI * v)
}

// Compute GBM step
function gbm_step(prevPrice: number, mu: number, sigma: number, dtSeconds: number): number {
  const dt = dtSeconds
  const rnd = randn_bm()
  const factor = Math.exp((mu - 0.5 * sigma * sigma) * dt + sigma * Math.sqrt(dt) * rnd)
  return prevPrice * factor
}

// Simplified logistic mapping from exposure ratio to bias factor in [-1,1]
function exposureToBiasFactor(ratio: number): number {
  // ratio = exposure_up / (exposure_down + eps)
  // map ratio=1 -> 0, ratio->large -> -1 (push down), ratio->0 -> +1 (push up)
  // We use a smooth function: bias = (1 - ratio) / (1 + ratio) => in (-1,1)
  return (1 - ratio) / (1 + ratio)
}

serve(async (req) => {
  try {
    const url = new URL(req.url)
    const assetSymbol = url.searchParams.get('asset') || 'BTC/USD'
    const intervalSeconds = parseInt(url.searchParams.get('interval') || '60', 10)

    // Resolve asset
    const { data: assets, error: aerr } = await supabase
      .from('binary_assets')
      .select('*')
      .eq('symbol', assetSymbol)
      .limit(1)

    if (aerr) throw aerr
    if (!assets || assets.length === 0) return new Response(JSON.stringify({ error: 'asset_not_found' }), { status: 404 })

    const asset = assets[0]

    // Get previous close price
    const { data: ticks, error: terr } = await supabase
      .from('binary_market_ticks')
      .select('close')
      .eq('asset_id', asset.id)
      .eq('interval_seconds', intervalSeconds)
      .order('timestamp', { ascending: false })
      .limit(1)

    if (terr) throw terr
    if (!ticks || ticks.length === 0) {
      // No market data yet — seed with a reasonable starting price per asset symbol
      // These seeds can be revised by the admin in binary_assets or via an init script.
      const seeds: Record<string, number> = { 'BTC/USD': 50000, 'ETH/USD': 3000, 'EUR/USD': 1.10, 'USD/JPY': 130 }
      const seed = seeds[assetSymbol] || 100
      // Insert initial candle (open=high=low=close=seed)
      const nowTs = new Date()
      const res = await supabase.from('binary_market_ticks').insert([{ asset_id: asset.id, interval_seconds: intervalSeconds, timestamp: nowTs.toISOString(), open: seed, high: seed, low: seed, close: seed, volume: 0 }])
      if (res.error) throw res.error
      return new Response(JSON.stringify({ ok: true, seeded: seed }), { status: 200 })
    }

    const prevPrice = parseFloat(ticks[0].close)

    // Compute base price via GBM
    const basePrice = gbm_step(prevPrice, CONFIG.mu, CONFIG.sigma, CONFIG.dtSeconds)

    // Compute short-term exposure ratio from the exposures view
    const { data: exposures } = await supabase
      .from('binary_exposures_current')
      .select('*')
      .eq('asset_id', asset.id)
      .eq('interval_seconds', intervalSeconds)
      .limit(1)

    let exposureRatio = 1.0
    if (exposures && exposures.length > 0) {
      const e = exposures[0]
      const up = parseFloat(e.exposure_up || 0)
      const down = parseFloat(e.exposure_down || 0)
      exposureRatio = (up) / (down + 1e-9)
    }

    const biasFactor = exposureToBiasFactor(exposureRatio)
    // Bias factor in (-1,1). Convert to per-tick bias limited by maxBiasPerTick
    const rawBias = biasFactor * CONFIG.maxBiasPerTick

    // Smooth bias application can be done by blending prevPrice and biasedPrice
    const biasedPrice = basePrice * (1 + rawBias)
    const smoothedPrice = prevPrice * (1 - CONFIG.exposureSmoothing) + biasedPrice * CONFIG.exposureSmoothing

    // Compose a candle for this single-second tick; in practice aggregate into minutes
    const o = prevPrice
    const c = smoothedPrice
    const h = Math.max(o, c)
    const l = Math.min(o, c)
    const ts = new Date() // UTC now

    // Persist tick
    const insertRes = await supabase.from('binary_market_ticks').insert([{ asset_id: asset.id, interval_seconds: intervalSeconds, timestamp: ts.toISOString(), open: o, high: h, low: l, close: c, volume: 0 }])
    if (insertRes.error) throw insertRes.error

    // Publish a lightweight realtime event using Postgres NOTIFY via an RPC or by inserting into a channel table.
    // For simplicity, we insert into binary_audit_logs with scope 'tick' and clients can subscribe to a realtime SELECT on binary_market_ticks.
    await supabase.from('binary_audit_logs').insert([{ scope: 'tick', detail: { asset: assetSymbol, intervalSeconds, timestamp: ts.toISOString(), o, h, l, c } }])

    return new Response(JSON.stringify({ ok: true, price: c, bias: rawBias, exposureRatio }), { status: 200 })
  } catch (err) {
    console.error('simulate_tick error', err)
    return new Response(JSON.stringify({ error: err.message || String(err) }), { status: 500 })
  }
})
