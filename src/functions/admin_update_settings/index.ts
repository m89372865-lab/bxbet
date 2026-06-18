// Admin Edge Function: update simulator settings (admin-only)
// Protected by an ADMIN_TOKEN environment variable. Provides a minimal API to update binary_simulator_settings.

import { serve } from 'std/server'
import { createClient } from '@supabase/supabase-js'

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!
const SUPABASE_SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
const ADMIN_TOKEN = Deno.env.get('ADMIN_TOKEN') || ''

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY, { auth: { persistSession: false } })

serve(async (req) => {
  try {
    const auth = req.headers.get('x-admin-token') || ''
    if (!ADMIN_TOKEN || auth !== ADMIN_TOKEN) return new Response(JSON.stringify({ error: 'unauthorized' }), { status: 401 })

    if (req.method === 'GET') {
      const { data, error } = await supabase.from('binary_simulator_settings').select('*')
      if (error) throw error
      return new Response(JSON.stringify({ ok: true, data }), { status: 200 })
    }

    const body = await req.json()
    const key = body.key || 'global'
    const value = body.value || {}

    // Upsert setting
    const { data, error } = await supabase.from('binary_simulator_settings').upsert({ key, value: JSON.stringify(value) }, { onConflict: ['key'] })
    if (error) throw error

    return new Response(JSON.stringify({ ok: true, data }), { status: 200 })
  } catch (err) {
    console.error('admin_update_settings error', err)
    return new Response(JSON.stringify({ error: err.message || String(err) }), { status: 500 })
  }
})
