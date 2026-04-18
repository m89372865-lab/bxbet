import { db } from './firebase';
import {
  collection, doc, getDoc, getDocs, setDoc, updateDoc, addDoc,
  query, where, orderBy, limit, onSnapshot, Timestamp, runTransaction, increment,
} from 'firebase/firestore';

// ============ Provably Fair ============
// SHA-256 helper (browser native)
const sha256 = async (msg: string): Promise<string> => {
  const buf = new TextEncoder().encode(msg);
  const hash = await crypto.subtle.digest('SHA-256', buf);
  return Array.from(new Uint8Array(hash)).map(b => b.toString(16).padStart(2, '0')).join('');
};

const randomSeed = (): string => {
  const arr = new Uint8Array(16);
  crypto.getRandomValues(arr);
  return Array.from(arr).map(b => b.toString(16).padStart(2, '0')).join('');
};

// Map a hex hash → crash multiplier with house edge (~3%)
// Distribution: ~3% instant crash (1.00x), then heavy-tailed.
const hashToCrash = (hash: string): number => {
  // Take first 13 hex chars → integer
  const h = parseInt(hash.slice(0, 13), 16);
  // 3% instant bust
  if (h % 33 === 0) return 1.00;
  // Standard crash formula: 99 / (1 - r), r in [0,1)
  const e = Math.pow(2, 52);
  const r = h % e / e;
  const crash = Math.floor((100 * (1 - 0.03)) / (1 - r)) / 100;
  return Math.max(1.00, Math.min(crash, 1000));
};

export const computeCrashFromSeed = async (
  serverSeed: string,
  publicSalt: string,
  manualOverride?: number | null
): Promise<{ crash: number; hash: string }> => {
  const hash = await sha256(`${serverSeed}:${publicSalt}`);
  if (manualOverride && manualOverride >= 1) {
    return { crash: Math.min(manualOverride, 1000), hash };
  }
  return { crash: hashToCrash(hash), hash };
};

export const seedHash = (seed: string) => sha256(seed);

// ============ Round Lifecycle ============
// Single doc: aviator/current
// Phases:
//   waiting   → betting open; counts down to startAt
//   flying    → multiplier rising from startAt
//   crashed   → result shown for ~4s, then new round
//
// Round growth rate: m(t) = 1.00 * exp(0.06 * t)  (t in seconds)
// crashAt seconds = ln(crash) / 0.06
export const GROWTH = 0.06;
export const BET_PHASE_MS = 7000;
export const CRASH_PHASE_MS = 4000;

export const multiplierAt = (elapsedMs: number): number => {
  if (elapsedMs <= 0) return 1.00;
  return Math.exp(GROWTH * (elapsedMs / 1000));
};

export const crashTimeMs = (crash: number): number => {
  return (Math.log(Math.max(1.0001, crash)) / GROWTH) * 1000;
};

export interface AviatorRound {
  id: string;
  roundNo: number;
  phase: 'waiting' | 'flying' | 'crashed';
  serverSeedHash: string;     // pre-commit
  serverSeed?: string;         // revealed after crash
  publicSalt: string;
  crash?: number;              // revealed after crash
  startAt: number;             // ms epoch when flying begins
  crashAt?: number;            // ms epoch when crash happened
  nextRoundAt: number;         // ms epoch when next round should start
}

export const onCurrentRound = (cb: (r: AviatorRound | null) => void) => {
  return onSnapshot(doc(db, 'aviator', 'current'), (snap) => {
    cb(snap.exists() ? (snap.data() as AviatorRound) : null);
  });
};

// Atomically advance the round: any client can call this; transaction guarantees
// only one update wins.
export const tryAdvanceRound = async (): Promise<void> => {
  const ref = doc(db, 'aviator', 'current');
  const settingsRef = doc(db, 'settings', 'admin');

  // Read admin settings outside the txn (read-only ok)
  const settingsSnap = await getDoc(settingsRef);
  const settings = settingsSnap.exists() ? settingsSnap.data() : {};
  const manualCrash: number | null = settings.aviatorManualCrash ?? null;
  const autoProfit: boolean = settings.aviatorAutoProfit === true;

  const now = Date.now();

  await runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    const cur = snap.exists() ? (snap.data() as AviatorRound) : null;

    // Bootstrap first round
    if (!cur) {
      const seed = randomSeed();
      const salt = randomSeed();
      const seedHashVal = await sha256(`${seed}:${salt}`);
      tx.set(ref, {
        id: randomSeed(),
        roundNo: 1,
        phase: 'waiting',
        serverSeedHash: seedHashVal,
        publicSalt: salt,
        startAt: now + BET_PHASE_MS,
        nextRoundAt: now + BET_PHASE_MS,
      });
      // Save secret seed in settings doc
      tx.set(doc(db, 'aviator_secrets', 'current'), { seed, salt });
      return;
    }

    if (cur.phase === 'waiting' && now >= cur.startAt) {
      tx.update(ref, { phase: 'flying' });
      return;
    }

    if (cur.phase === 'flying') {
      // Compute crash time
      const secretSnap = await tx.get(doc(db, 'aviator_secrets', 'current'));
      const secret = secretSnap.exists() ? secretSnap.data() : { seed: '', salt: cur.publicSalt };
      const { crash, hash } = await computeCrashFromSeed(secret.seed, cur.publicSalt, manualCrash);

      // Auto-profit: replace crash with house-favouring value if active bets exist
      let finalCrash = crash;
      if (autoProfit && !manualCrash) {
        const betsSnap = await getDocs(query(
          collection(db, 'aviatorBets'),
          where('roundId', '==', cur.id),
          where('cashedOut', '==', false),
        ));
        if (!betsSnap.empty) {
          // Crash early ~ 1.00–1.30 to bust most bets
          finalCrash = Math.round((1 + Math.random() * 0.3) * 100) / 100;
        }
      }

      const elapsed = now - cur.startAt;
      const ctMs = crashTimeMs(finalCrash);

      if (elapsed >= ctMs) {
        // Time to crash
        tx.update(ref, {
          phase: 'crashed',
          crash: finalCrash,
          crashAt: cur.startAt + ctMs,
          serverSeed: secret.seed,
          nextRoundAt: now + CRASH_PHASE_MS,
        });

        // Clear manual override
        if (manualCrash) tx.update(settingsRef, { aviatorManualCrash: null });
      }
      return;
    }

    if (cur.phase === 'crashed' && now >= cur.nextRoundAt) {
      // Settle losing bets (cashedOut=false on this round) → mark lost
      const betsSnap = await getDocs(query(
        collection(db, 'aviatorBets'),
        where('roundId', '==', cur.id),
        where('result', '==', null),
      ));
      betsSnap.forEach(b => {
        tx.update(b.ref, { result: 'lose', payout: 0 });
      });

      // Save round to history
      tx.set(doc(collection(db, 'aviatorHistory')), {
        roundNo: cur.roundNo,
        crash: cur.crash,
        serverSeed: cur.serverSeed,
        serverSeedHash: cur.serverSeedHash,
        publicSalt: cur.publicSalt,
        crashedAt: cur.crashAt,
        createdAt: Timestamp.now(),
      });

      // Start new round
      const seed = randomSeed();
      const salt = randomSeed();
      const seedHashVal = await sha256(`${seed}:${salt}`);
      tx.set(ref, {
        id: randomSeed(),
        roundNo: cur.roundNo + 1,
        phase: 'waiting',
        serverSeedHash: seedHashVal,
        publicSalt: salt,
        startAt: now + BET_PHASE_MS,
        nextRoundAt: now + BET_PHASE_MS,
      });
      tx.set(doc(db, 'aviator_secrets', 'current'), { seed, salt });
    }
  });
};

// ============ Bets ============
export interface AviatorBet {
  id?: string;
  roundId: string;
  roundNo: number;
  userId: string;
  amount: number;
  autoCashout?: number | null;
  cashedOut: boolean;
  cashoutAt?: number | null; // multiplier
  result: 'win' | 'lose' | null;
  payout: number;
}

export const placeAviatorBet = async (bet: Omit<AviatorBet, 'id'>) => {
  return await addDoc(collection(db, 'aviatorBets'), {
    ...bet,
    createdAt: Timestamp.now(),
  });
};

export const cashoutAviatorBet = async (
  betId: string,
  userId: string,
  multiplier: number
) => {
  const ref = doc(db, 'aviatorBets', betId);
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists()) throw new Error('Bet not found');
    const b = snap.data() as AviatorBet;
    if (b.cashedOut) return;
    const payout = Math.floor(b.amount * multiplier);
    tx.update(ref, {
      cashedOut: true,
      cashoutAt: multiplier,
      result: 'win',
      payout,
    });
    tx.update(doc(db, 'users', userId), { balance: increment(payout) });
  });
};

export const onUserAviatorBets = (uid: string, cb: (bets: AviatorBet[]) => void) => {
  const q = query(
    collection(db, 'aviatorBets'),
    where('userId', '==', uid),
    orderBy('createdAt', 'desc'),
    limit(20)
  );
  return onSnapshot(q, snap =>
    cb(snap.docs.map(d => ({ id: d.id, ...(d.data() as any) })))
  );
};

export const onRoundActiveBets = (roundId: string, cb: (bets: AviatorBet[]) => void) => {
  const q = query(collection(db, 'aviatorBets'), where('roundId', '==', roundId));
  return onSnapshot(q, snap =>
    cb(snap.docs.map(d => ({ id: d.id, ...(d.data() as any) })))
  );
};

export const onAviatorHistory = (n: number, cb: (h: any[]) => void) => {
  const q = query(collection(db, 'aviatorHistory'), orderBy('createdAt', 'desc'), limit(n));
  return onSnapshot(q, snap => cb(snap.docs.map(d => ({ id: d.id, ...d.data() }))));
};

// Auto-cashout processor: any client may run this to honor users' auto-cashout
export const tryProcessAutoCashouts = async (
  roundId: string,
  currentMultiplier: number
) => {
  const snap = await getDocs(query(
    collection(db, 'aviatorBets'),
    where('roundId', '==', roundId),
    where('cashedOut', '==', false),
  ));
  for (const d of snap.docs) {
    const b = d.data() as AviatorBet;
    if (b.autoCashout && currentMultiplier >= b.autoCashout) {
      try {
        await cashoutAviatorBet(d.id, b.userId, b.autoCashout);
      } catch (e) {
        // ignore conflicts
      }
    }
  }
};
