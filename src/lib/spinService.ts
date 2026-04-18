import { db } from './firebase';
import {
  doc, getDoc, setDoc, addDoc, collection, query, where, orderBy, limit,
  onSnapshot, runTransaction, increment, Timestamp,
} from 'firebase/firestore';

export interface SpinReward {
  id: string;
  label: string;       // e.g. "৳10", "৳50", "Try Again"
  amount: number;      // coins added (0 = lose)
  weight: number;      // probability weight
  color: string;       // tailwind color hint, e.g. "gold" | "neon-green" | "neon-red"
}

export interface SpinConfig {
  enabled: boolean;
  cooldownHours: number;
  rewards: SpinReward[];
}

export const DEFAULT_SPIN_CONFIG: SpinConfig = {
  enabled: true,
  cooldownHours: 24,
  rewards: [
    { id: '1', label: '৳5',  amount: 5,   weight: 30, color: 'gold' },
    { id: '2', label: '৳10', amount: 10,  weight: 25, color: 'gold' },
    { id: '3', label: '৳25', amount: 25,  weight: 18, color: 'neon-green' },
    { id: '4', label: '৳50', amount: 50,  weight: 12, color: 'neon-green' },
    { id: '5', label: '৳100',amount: 100, weight: 7,  color: 'neon-violet' },
    { id: '6', label: '৳500',amount: 500, weight: 1,  color: 'neon-violet' },
    { id: '7', label: 'Try Again', amount: 0, weight: 7, color: 'neon-red' },
  ],
};

const CONFIG_REF = () => doc(db, 'settings', 'spin');

export const getSpinConfig = async (): Promise<SpinConfig> => {
  const snap = await getDoc(CONFIG_REF());
  if (!snap.exists()) return DEFAULT_SPIN_CONFIG;
  const d = snap.data() as Partial<SpinConfig>;
  return {
    enabled: d.enabled ?? true,
    cooldownHours: d.cooldownHours ?? 24,
    rewards: (d.rewards && d.rewards.length > 0) ? d.rewards : DEFAULT_SPIN_CONFIG.rewards,
  };
};

export const onSpinConfig = (cb: (cfg: SpinConfig) => void) => {
  return onSnapshot(CONFIG_REF(), (snap) => {
    if (!snap.exists()) { cb(DEFAULT_SPIN_CONFIG); return; }
    const d = snap.data() as Partial<SpinConfig>;
    cb({
      enabled: d.enabled ?? true,
      cooldownHours: d.cooldownHours ?? 24,
      rewards: (d.rewards && d.rewards.length > 0) ? d.rewards : DEFAULT_SPIN_CONFIG.rewards,
    });
  });
};

export const updateSpinConfig = async (cfg: SpinConfig) => {
  await setDoc(CONFIG_REF(), cfg, { merge: true });
};

// Pick a reward by weight
export const pickReward = (rewards: SpinReward[]): SpinReward => {
  const total = rewards.reduce((s, r) => s + Math.max(0, r.weight), 0);
  if (total <= 0) return rewards[0];
  let r = Math.random() * total;
  for (const rw of rewards) {
    r -= Math.max(0, rw.weight);
    if (r <= 0) return rw;
  }
  return rewards[rewards.length - 1];
};

// Atomically spin: enforces cooldown, credits balance, logs history.
// Returns the chosen reward.
export const performSpin = async (
  uid: string,
  cfg: SpinConfig
): Promise<SpinReward> => {
  if (!cfg.enabled) throw new Error('Spin disabled');

  const userRef = doc(db, 'users', uid);
  const cooldownMs = cfg.cooldownHours * 3600 * 1000;
  const reward = pickReward(cfg.rewards);

  await runTransaction(db, async (tx) => {
    const u = await tx.get(userRef);
    if (!u.exists()) throw new Error('User missing');
    const last = u.data().lastSpinAt ?? 0;
    const now = Date.now();
    if (last && now - last < cooldownMs) {
      throw new Error('Cooldown not elapsed');
    }
    tx.update(userRef, {
      lastSpinAt: now,
      ...(reward.amount > 0 ? { balance: increment(reward.amount) } : {}),
    });
  });

  // Log (outside txn — non-critical)
  try {
    await addDoc(collection(db, 'spinHistory'), {
      userId: uid,
      rewardId: reward.id,
      label: reward.label,
      amount: reward.amount,
      createdAt: Timestamp.now(),
    });
  } catch {/* ignore */}

  return reward;
};

export const onUserSpinHistory = (uid: string, cb: (h: any[]) => void) => {
  const q = query(
    collection(db, 'spinHistory'),
    where('userId', '==', uid),
    orderBy('createdAt', 'desc'),
    limit(20),
  );
  return onSnapshot(q, snap => cb(snap.docs.map(d => ({ id: d.id, ...d.data() }))));
};
