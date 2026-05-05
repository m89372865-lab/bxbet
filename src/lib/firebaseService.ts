import { db } from './firebase';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  addDoc,
  query,
  where,
  orderBy,
  limit,
  onSnapshot,
  deleteDoc,
  Timestamp,
  writeBatch,
  increment,
  runTransaction,
  startAfter,
} from 'firebase/firestore';

// ==================== USERS ====================
export const createUserProfile = async (uid: string, data: {
  phone: string;
  balance: number;
  turnoverRequired?: number;
  inviteCode: string;
  referredBy: string;
  isBlocked: boolean;
}) => {
  await setDoc(doc(db, 'users', uid), {
    ...data,
    createdAt: Timestamp.now(),
  });
};

export const getUserProfile = async (uid: string): Promise<any | null> => {
  const snap = await getDoc(doc(db, 'users', uid));
  return snap.exists() ? { id: snap.id, ...snap.data() } : null;
};

export const updateUserProfile = async (uid: string, data: Record<string, any>) => {
  await updateDoc(doc(db, 'users', uid), data);
};

export const updateUserBalance = async (uid: string, amount: number) => {
  await updateDoc(doc(db, 'users', uid), { balance: increment(amount) });
};

// Credit deposit: balance += amount AND turnoverRequired += amount
export const creditDeposit = async (uid: string, amount: number) => {
  await updateDoc(doc(db, 'users', uid), {
    balance: increment(amount),
    turnoverRequired: increment(amount),
  });
};

// Reduce turnover requirement on each bet (clamped at 0). Atomic via transaction.
export const reduceTurnover = async (uid: string, betAmount: number) => {
  const ref = doc(db, 'users', uid);
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists()) return;
    const current = Number(snap.data().turnoverRequired || 0);
    const next = Math.max(0, current - betAmount);
    tx.update(ref, { turnoverRequired: next });
  });
};

export const getAllUsers = async () => {
  const snap = await getDocs(collection(db, 'users'));
  return snap.docs.map(d => ({ id: d.id, ...d.data() }));
};

export const onAllUsers = (callback: (users: any[]) => void) => {
  const q = query(collection(db, 'users'), orderBy('createdAt', 'desc'));
  return onSnapshot(
    q,
    (snap) => callback(snap.docs.map(d => ({ id: d.id, ...d.data() }))),
    (err) => {
      console.error('onAllUsers error, falling back to unordered:', err);
      // Fallback for docs missing createdAt
      onSnapshot(collection(db, 'users'), (snap2) =>
        callback(snap2.docs.map(d => ({ id: d.id, ...d.data() })))
      );
    }
  );
};

export const onUserProfile = (uid: string, callback: (data: any) => void) => {
  return onSnapshot(doc(db, 'users', uid), (snap) => {
    if (snap.exists()) callback({ id: snap.id, ...snap.data() });
  });
};

// ==================== TRANSACTIONS ====================
export const createTransaction = async (txn: any) => {
  return await addDoc(collection(db, 'transactions'), {
    ...txn,
    createdAt: Timestamp.now(),
  });
};

export const updateTransaction = async (id: string, data: Record<string, any>) => {
  await updateDoc(doc(db, 'transactions', id), data);
};

export const onPendingTransactions = (callback: (txns: any[]) => void) => {
  const q = query(
    collection(db, 'transactions'),
    where('status', '==', 'pending'),
    orderBy('createdAt', 'desc')
  );
  return onSnapshot(q, (snap) => {
    callback(snap.docs.map(d => ({ id: d.id, ...d.data() })));
  });
};

// ==================== GAME RESULTS ====================
export const addGameResult = async (result: any) => {
  // Deterministic doc id from period prevents duplicate writes from multiple clients
  const id = String(result.period);
  const ref = doc(db, 'gameResults', id);
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (snap.exists()) throw new Error('ALREADY_EXISTS');
      tx.set(ref, { ...result, createdAt: Timestamp.now() });
    });
  } catch (e: any) {
    if (e?.message === 'ALREADY_EXISTS') return false;
    throw e;
  }
  // FIFO cleanup: keep only latest 10 results
  try {
    const old = await getDocs(query(collection(db, 'gameResults'), orderBy('createdAt', 'desc')));
    const toDelete = old.docs.slice(10);
    if (toDelete.length) {
      const batch = writeBatch(db);
      toDelete.forEach(d => batch.delete(d.ref));
      await batch.commit();
    }
  } catch (err) { console.warn('gameResults cleanup failed', err); }
  return true;
};

export const onGameResults = (maxResults: number, callback: (results: any[]) => void) => {
  const q = query(
    collection(db, 'gameResults'),
    orderBy('createdAt', 'desc'),
    limit(maxResults)
  );
  return onSnapshot(q, (snap) => {
    callback(snap.docs.map(d => ({ id: d.id, ...d.data() })));
  });
};

// ==================== BETS ====================
export const placeBet = async (bet: any) => {
  const ref = await addDoc(collection(db, 'bets'), {
    ...bet,
    createdAt: Timestamp.now(),
  });
  // FIFO: keep only latest 10 bets per user in Firestore
  if (bet.userId) {
    try {
      const userBetsSnap = await getDocs(query(
        collection(db, 'bets'),
        where('userId', '==', bet.userId),
        orderBy('createdAt', 'desc'),
      ));
      const toDelete = userBetsSnap.docs.slice(10);
      if (toDelete.length) {
        const batch = writeBatch(db);
        toDelete.forEach(d => batch.delete(d.ref));
        await batch.commit();
      }
    } catch (err) { console.warn('user bets cleanup failed', err); }
  }
  return ref;
};

export const getBetsByPeriod = async (period: string): Promise<any[]> => {
  const q = query(
    collection(db, 'bets'),
    where('period', '==', period),
    where('result', '==', null)
  );
  const snap = await getDocs(q);
  return snap.docs.map(d => ({ id: d.id, ...d.data() }));
};

export const updateBet = async (id: string, data: Record<string, any>) => {
  await updateDoc(doc(db, 'bets', id), data);
};

export const onUserBets = (uid: string, callback: (bets: any[]) => void) => {
  const q = query(
    collection(db, 'bets'),
    where('userId', '==', uid),
    orderBy('createdAt', 'desc'),
    limit(10)
  );
  return onSnapshot(q, (snap) => {
    callback(snap.docs.map(d => ({ id: d.id, ...d.data() })));
  });
};

// ==================== ADMIN SETTINGS ====================
export const getAdminSettings = async () => {
  const snap = await getDoc(doc(db, 'settings', 'admin'));
  return snap.exists() ? snap.data() : {};
};

export const updateAdminSettings = async (data: Record<string, any>) => {
  await setDoc(doc(db, 'settings', 'admin'), data, { merge: true });
};

export const onAdminSettings = (callback: (data: any) => void) => {
  return onSnapshot(doc(db, 'settings', 'admin'), (snap) => {
    callback(snap.exists() ? snap.data() : {});
  });
};

// ==================== PAYMENT SETTINGS ====================
export const getPaymentSettings = async () => {
  const snap = await getDoc(doc(db, 'settings', 'payment'));
  if (snap.exists()) return snap.data();
  return {
    bkash: { numbers: [], active: true },
    nagad: { numbers: [], active: true },
    rocket: { numbers: [], active: true },
    instructions: "Please use 'Send Money' for Personal numbers and 'Cash Out' for Agent numbers.",
  };
};

export const updatePaymentSettings = async (data: any) => {
  await setDoc(doc(db, 'settings', 'payment'), data);
};

export const onPaymentSettings = (callback: (data: any) => void) => {
  return onSnapshot(doc(db, 'settings', 'payment'), (snap) => {
    callback(snap.exists() ? snap.data() : {
      bkash: { numbers: [], active: true },
      nagad: { numbers: [], active: true },
      rocket: { numbers: [], active: true },
      instructions: "Please use 'Send Money' for Personal numbers and 'Cash Out' for Agent numbers.",
    });
  });
};

// ==================== ANNOUNCEMENT & SUPPORT ====================
export const getAnnouncement = async () => {
  const snap = await getDoc(doc(db, 'settings', 'announcement'));
  return snap.exists() ? snap.data() : { message: '', enabled: false };
};

export const updateAnnouncement = async (data: { message: string; enabled: boolean }) => {
  await setDoc(doc(db, 'settings', 'announcement'), data);
};

export const onAnnouncement = (callback: (data: any) => void) => {
  return onSnapshot(doc(db, 'settings', 'announcement'), (snap) => {
    callback(snap.exists() ? snap.data() : { message: '', enabled: false });
  });
};

export const getSupportLink = async () => {
  const snap = await getDoc(doc(db, 'settings', 'support'));
  return snap.exists() ? snap.data()?.link || '' : '';
};

export const updateSupportLink = async (link: string) => {
  await setDoc(doc(db, 'settings', 'support'), { link });
};

export const onSupportLink = (callback: (link: string) => void) => {
  return onSnapshot(doc(db, 'settings', 'support'), (snap) => {
    callback(snap.exists() ? snap.data()?.link || '' : '');
  });
};

// ==================== REGISTRATION LOGS (Anti-Fraud) ====================
export const addRegistrationLog = async (phone: string) => {
  const fakeIp = `192.168.${Math.floor(Math.random() * 5)}.${Math.floor(Math.random() * 255)}`;
  await addDoc(collection(db, 'registrationLogs'), {
    phone,
    ip: fakeIp,
    timestamp: Timestamp.now(),
  });
};

export const getRegistrationLogs = async () => {
  const snap = await getDocs(collection(db, 'registrationLogs'));
  return snap.docs.map(d => d.data());
};

// ==================== GAME STATE ====================
export const getGameState = async () => {
  const snap = await getDoc(doc(db, 'settings', 'gameState'));
  return snap.exists() ? snap.data() : { periodCounter: 0 };
};

export const updateGameState = async (data: Record<string, any>) => {
  await setDoc(doc(db, 'settings', 'gameState'), data, { merge: true });
};
