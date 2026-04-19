// Aviator state-machine tick. Server-authoritative.
//
// Any client may invoke this; logic is idempotent and uses an advisory lock to
// prevent concurrent advances from racing. The function decides whether the
// current round needs to transition (waiting → flying → crashed → next) based
// purely on server time and the round row in the DB.
//
// Crash points are pre-generated at round creation and stored in `hidden_crash`.
// They are NEVER returned to the client by this function.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { corsHeaders } from "../_shared/cors.ts";
import {
  BET_PHASE_MS,
  CRASH_PHASE_MS,
  computeCrash,
  crashTimeMs,
  randomHex,
  sha256Hex,
} from "../_shared/aviator.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_ROLE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

// Advisory lock key — any 64-bit int. Ensures only one tick runs the
// transition logic at a time across all concurrent invocations.
const TICK_LOCK_KEY = 7423919147n;

const supabase = createClient(SUPABASE_URL, SERVICE_ROLE, {
  auth: { persistSession: false },
});

interface AviatorRound {
  id: string;
  round_no: number;
  phase: "waiting" | "flying" | "crashed";
  server_seed_hash: string;
  public_salt: string;
  server_seed: string | null;
  crash_point: number | null;
  start_at: string;
  crash_at: string | null;
  next_round_at: string;
  hidden_crash: number;
}

const fetchCurrentRound = async (): Promise<AviatorRound | null> => {
  const { data, error } = await supabase
    .from("aviator_rounds")
    .select("*")
    .order("round_no", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  return data as AviatorRound | null;
};

const createNewRound = async (prevRoundNo: number) => {
  const seed = randomHex(16);
  const salt = randomHex(16);
  const seedHash = await sha256Hex(`${seed}:${salt}`);
  const { crash } = await computeCrash(seed, salt);

  const now = Date.now();
  const startAt = new Date(now + BET_PHASE_MS);

  const { error } = await supabase.from("aviator_rounds").insert({
    round_no: prevRoundNo + 1,
    phase: "waiting",
    server_seed_hash: seedHash,
    public_salt: salt,
    server_seed: null,           // hidden until crash
    crash_point: null,            // hidden until crash
    hidden_crash: crash,          // server-only
    start_at: startAt.toISOString(),
    crash_at: null,
    next_round_at: startAt.toISOString(),
    // Stash the seed in a temp column? No — we store it server-side only.
    // We need to remember the seed to reveal later. Store in a side table:
  });
  if (error) throw error;

  // Persist the seed in a private side table so we can reveal on crash
  await supabase
    .from("aviator_secrets")
    .upsert({ round_no: prevRoundNo + 1, server_seed: seed, public_salt: salt });
};

const advanceRound = async () => {
  // 1) Acquire advisory lock — prevents concurrent ticks from racing.
  const { data: lockData, error: lockErr } = await supabase.rpc(
    "try_advisory_lock",
    { key: Number(TICK_LOCK_KEY) }
  );
  if (lockErr) {
    // RPC doesn't exist yet? Skip locking, rely on idempotent updates.
    console.warn("advisory lock RPC missing:", lockErr.message);
  } else if (!lockData) {
    return { skipped: "lock-busy" };
  }

  try {
    let cur = await fetchCurrentRound();
    const now = Date.now();

    // Bootstrap: no rounds exist
    if (!cur) {
      await createNewRound(0);
      return { action: "bootstrap" };
    }

    const startAtMs = new Date(cur.start_at).getTime();
    const nextAtMs = new Date(cur.next_round_at).getTime();

    // waiting → flying
    if (cur.phase === "waiting" && now >= startAtMs) {
      const { error } = await supabase
        .from("aviator_rounds")
        .update({ phase: "flying" })
        .eq("id", cur.id)
        .eq("phase", "waiting"); // optimistic: only if still waiting
      if (error) throw error;
      return { action: "fly", round_no: cur.round_no };
    }

    // flying → crashed
    if (cur.phase === "flying") {
      const ctMs = crashTimeMs(Number(cur.hidden_crash));
      const elapsed = now - startAtMs;
      if (elapsed >= ctMs) {
        // Reveal seed + crash point
        const { data: secret } = await supabase
          .from("aviator_secrets")
          .select("server_seed")
          .eq("round_no", cur.round_no)
          .maybeSingle();

        const crashAt = new Date(startAtMs + ctMs);
        const { error } = await supabase
          .from("aviator_rounds")
          .update({
            phase: "crashed",
            crash_point: cur.hidden_crash,
            server_seed: secret?.server_seed ?? null,
            crash_at: crashAt.toISOString(),
            next_round_at: new Date(now + CRASH_PHASE_MS).toISOString(),
          })
          .eq("id", cur.id)
          .eq("phase", "flying");
        if (error) throw error;
        return { action: "crash", round_no: cur.round_no, crash: cur.hidden_crash };
      }
    }

    // crashed → next round
    if (cur.phase === "crashed" && now >= nextAtMs) {
      await createNewRound(cur.round_no);
      return { action: "new-round", round_no: cur.round_no + 1 };
    }

    return { action: "noop", phase: cur.phase };
  } finally {
    if (!lockErr) {
      await supabase.rpc("release_advisory_lock", { key: Number(TICK_LOCK_KEY) });
    }
  }
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }
  try {
    const result = await advanceRound();
    return new Response(JSON.stringify(result), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    console.error("aviator-tick error:", msg);
    return new Response(JSON.stringify({ error: msg }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
