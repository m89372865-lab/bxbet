// aviator-admin-peek: returns the next round's hidden crash, but ONLY if
// the caller proves they are an admin via a verified Firebase ID token AND
// the round is currently in the 'waiting' phase.
//
// Security model:
//   1. Caller sends Firebase ID token in Authorization: Bearer header
//   2. Function verifies token signature against Google's public certs
//   3. Function looks up Firebase UID in user_roles table for 'admin' role
//   4. RPC enforces "phase = waiting" — peek window closes the moment the round flies
//
// No client can bypass this — token forgery requires Google's private keys.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { corsHeaders } from "../_shared/cors.ts";
import { requireFirebaseUser } from "../_shared/firebaseAuth.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_ROLE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

const supabase = createClient(SUPABASE_URL, SERVICE_ROLE, {
  auth: { persistSession: false },
});

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  let uid: string;
  try {
    uid = await requireFirebaseUser(req);
  } catch (e) {
    return new Response(
      JSON.stringify({ error: "Unauthorized", detail: (e as Error).message }),
      { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }

  // RPC enforces both the admin role check and the waiting-phase check.
  const { data, error } = await supabase.rpc("aviator_admin_peek", {
    _firebase_uid: uid,
  });

  if (error) {
    console.error("aviator_admin_peek RPC error:", error);
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  // No rows = either not admin, or no round in waiting phase right now
  if (!data || data.length === 0) {
    return new Response(
      JSON.stringify({ available: false, reason: "Not admin or no waiting round" }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }

  const row = data[0];
  return new Response(
    JSON.stringify({
      available: true,
      round_no: row.round_no,
      crash: Number(row.hidden_crash),
      seconds_until_fly: Math.max(0, Number(row.seconds_until_fly)),
    }),
    { headers: { ...corsHeaders, "Content-Type": "application/json" } },
  );
});
