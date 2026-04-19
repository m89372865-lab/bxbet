// Shared Aviator math + provably-fair primitives.
// All logic that determines crash points lives here. Server-side only.

export const GROWTH = 0.06;            // multiplier rate: m(t) = exp(0.06t)
export const BET_PHASE_MS = 7000;      // waiting period
export const CRASH_PHASE_MS = 4000;    // post-crash display

export const multiplierAt = (elapsedMs: number): number => {
  if (elapsedMs <= 0) return 1.0;
  return Math.exp(GROWTH * (elapsedMs / 1000));
};

export const crashTimeMs = (crash: number): number =>
  (Math.log(Math.max(1.0001, crash)) / GROWTH) * 1000;

export const randomHex = (bytes = 16): string => {
  const a = new Uint8Array(bytes);
  crypto.getRandomValues(a);
  return Array.from(a, (b) => b.toString(16).padStart(2, "0")).join("");
};

export const sha256Hex = async (msg: string): Promise<string> => {
  const buf = new TextEncoder().encode(msg);
  const digest = await crypto.subtle.digest("SHA-256", buf);
  return Array.from(new Uint8Array(digest), (b) =>
    b.toString(16).padStart(2, "0")
  ).join("");
};

// Provably-fair crash distribution:
// ~3% house edge, ~3% instant-bust at 1.00x, heavy-tailed otherwise.
export const hashToCrash = (hash: string): number => {
  const h = parseInt(hash.slice(0, 13), 16);
  if (h % 33 === 0) return 1.0;
  const e = Math.pow(2, 52);
  const r = (h % e) / e;
  const crash = Math.floor((100 * (1 - 0.03)) / (1 - r)) / 100;
  return Math.max(1.0, Math.min(crash, 1000));
};

export const computeCrash = async (
  serverSeed: string,
  publicSalt: string
): Promise<{ crash: number; hash: string }> => {
  const hash = await sha256Hex(`${serverSeed}:${publicSalt}`);
  return { crash: hashToCrash(hash), hash };
};
