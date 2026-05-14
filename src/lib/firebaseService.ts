import { db } from './firebase'; // Fixed typo: 'Import' to 'import'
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

// ==================== REFERRAL HELPERS (NEW) ====================
// ইনভাইট কোড দিয়ে ইউজারের আইডি খুঁজে বের করার ফাংশন
const getUserIdByInviteCode = async (inviteCode: string) => {
  if (!inviteCode) return null;
  const q = query(collection(db, 'users'), where('inviteCode', '==', inviteCode));
  const snap = await getDocs(q);
  return snap.empty ? null : snap.docs[0].id;
};

// ==================== USERS ====================
export const createUserProfile = async (uid: string, data: {
  phone: string;
  balance: number;
  turnoverRequired?: number;
  inviteCode: string;
  referredBy: string;
  isBlocked: boolean;
}) => {
  // নতুন ইউজারের প্রোফাইল তৈরি করা
  await setDoc(doc(db, 'users', uid), {
    ...data,
    createdAt: Timestamp.now(),
    referralStats: {
      totalInvites: 0,
      activeUsers: 0,
      totalCommission: 0
    }
  });

  // যদি কেউ রেফারেলে জয়েন করে, তবে ইনভাইটারের 'Total Invites' ১ বাড়িয়ে দেওয়া
  if (data.referredBy) {
    const referrerId = await getUserIdByInviteCode(data.referredBy);
    if (referrerId) {
      await updateDoc(doc(db, 'users', referrerId), {
        "referralStats.totalInvites": increment(1)
      });
    }
  }
};

export const getUserProfile = async (uid: string): Promise<any | null> => {
  const snap = await getDoc(doc(db, 'users', uid));
  return snap.exists() ? { id: snap.id, ...snap.data() } : null;
};

export const updateUserProfile = async (uid: string, data: Record<string, any>) => {
  await updateDoc(doc(db, 'users', uid), data);
};

export const updateUserBalance = async (uid: string, amount: number) => {
  if (isNaN(amount)) return; // Balance safety fix
  await updateDoc(doc(db, 'users', uid), { balance: increment(amount) });
};

// Credit deposit: balance += amount AND turnoverRequired += amount
export const creditDeposit = async (uid: string, amount: number) => {
  if (isNaN(amount) || amount <= 0) return; // Balance safety fix
  await updateDoc(doc(db, 'users', uid), {
    balance: increment(amount),
    turnoverRequired: increment(amount),
  });
};

// Atomic, idempotent approval of a pending transaction.
export const approveTransactionAtomic = async (
  txnId: string
): Promise<{ ok: boolean; reason?: string }> => {
  const txnRef = doc(db, 'transactions', txnId);
  try {
    const txnSnap = await getDoc(txnRef);
    if (!txnSnap.exists()) return { ok: false, reason: 'NOT_FOUND' }; // exists() missing fix
    
    return await runTransaction(db, async (tx) => {
      const freshTxnSnap = await tx.get(txnRef);
      if (!freshTxnSnap.exists()) return { ok: false, reason: 'NOT_FOUND' }; // Transaction crash fix
      
      const data: any = freshTxnSnap.data();
      if (data.status !== 'pending') return { ok: false, reason: 'ALREADY_PROCESSED' };

      const amount = Number(data.amount) || 0;
      if (amount <= 0) return { ok: false, reason: 'INVALID_AMOUNT' }; // Balance safety fix

      const userId = data.userId as string | undefined;
      const type = data.type as 'recharge' | 'withdraw';

      if (type === 'recharge' && userId) {
        const userRef = doc(db, 'users', userId);
        const userSnap = await tx.get(userRef);
        if (!userSnap.exists()) return { ok: false, reason: 'USER_NOT_FOUND' };
        const u: any = userSnap.data();

        // Referral safe handling: READ before WRITE inside transaction to avoid crash
        let referrerId: string | null = null;
        if (u.referredBy) {
          referrerId = await getUserIdByInviteCode(u.referredBy);
        }

        // ১. ইউজারের মেইন ব্যালেন্স আপডেট
        tx.update(userRef, {
          balance: Math.max(0, Number(u.balance || 0)) + amount,
          turnoverRequired: Math.max(0, Number(u.turnoverRequired || 0)) + amount,
          hasDeposited: true
        });

        // ২. রেফারেল কমিশন লজিক (৩০% কমিশন)
        if (referrerId) {
          const referrerRef = doc(db, 'users', referrerId);
          const commission = amount * 0.30;

          tx.update(referrerRef, {
            balance: increment(commission),
            "referralStats.totalCommission": increment(commission),
            "referralStats.activeUsers": u.hasDeposited ? increment(0) : increment(1)
          });
        }
      }

      tx.update(txnRef, { status: 'approved', approvedAt: Timestamp.now() });
      return { ok: true };
    });
  } catch (e) {
    console.error('approveTransactionAtomic failed', e);
    return { ok: false, reason: 'ERROR' };
  }
};

export const rejectTransactionAtomic = async (
  txnId: string
): Promise<{ ok: boolean; reason?: string }> => {
  const txnRef = doc(db, 'transactions', txnId);
  try {
    return await runTransaction(db, async (tx) => {
      const txnSnap = await tx.get(txnRef);
      if (!txnSnap.exists()) return { ok: false, reason: 'NOT_FOUND' }; // exists() missing fix
      
      const data: any = txnSnap.data();
      if (data.status !== 'pending') return { ok: false, reason: 'ALREADY_PROCESSED' };

      // For withdraw rejections, refund the previously-deducted balance.
      if (data.type === 'withdraw' && data.userId) {
        const amountToRefund = Number(data.amount) || 0;
        if (amountToRefund > 0) { // Balance safety fix
          const userRef = doc(db, 'users', data.userId);
          tx.update(userRef, { balance: increment(amountToRefund) });
        }
      }
      tx.update(txnRef, { status: 'rejected', rejectedAt: Timestamp.now() });
      return { ok: true };
    });
  } catch (e) {
    console.error('rejectTransactionAtomic failed', e);
    return { ok: false, reason: 'ERROR' };
  }
};

// Atomic bet placement: verifies balance, deducts balance, creates bet doc,
// reduces turnover — all inside a single Firestore transaction. Idempotent
// via a client-supplied requestId (stored on the bet doc).
export const placeBetAtomic = async (params: {
  userId: string;
  period: string;
  type: string;
  value: string;
  amount: number;
  requestId: string;
}): Promise<{ ok: boolean; reason?: string; betId?: string }> => {
  const { userId, period, type, value, amount, requestId } = params;
  if (!userId || !requestId) return { ok: false, reason: 'INVALID' };
  if (!Number.isFinite(amount) || amount <= 0) return { ok: false, reason: 'INVALID_AMOUNT' };

  const userRef = doc(db, 'users', userId);
  const idempRef = doc(db, 'betRequests', requestId);
  const betRef = doc(collection(db, 'bets'));

  try {
    return await runTransaction(db, async (tx) => {
      const idempSnap = await tx.get(idempRef);
      if (idempSnap.exists()) return { ok: false, reason: 'DUPLICATE' }; // Duplicate protection safe

      const userSnap = await tx.get(userRef);
      if (!userSnap.exists()) return { ok: false, reason: 'USER_NOT_FOUND' };
      const u: any = userSnap.data();
      const balance = Number(u.balance || 0);
      if (balance < amount) return { ok: false, reason: 'INSUFFICIENT_BALANCE' };

      const turnover = Math.max(0, Number(u.turnoverRequired || 0));
      const nextTurnover = Math.max(0, turnover - amount);

      tx.update(userRef, {
        balance: balance - amount,
        turnoverRequired: nextTurnover,
      });
      tx.set(betRef, {
        userId, period, type, value, amount,
        result: null, payout: 0,
        requestId,
        createdAt: Timestamp.now(),
      });
      tx.set(idempRef, { betId: betRef.id, userId, createdAt: Timestamp.now() });
      return { ok: true, betId: betRef.id };
    });
  } catch (e) {
    console.error('placeBetAtomic failed', e);
    return { ok: false, reason: 'ERROR' };
  }
};

// Atomic withdrawal request: verifies balance + turnover unlocked, deducts
// balance immediately, creates a pending withdraw txn. Idempotent via requestId.
export const requestWithdrawalAtomic = async (params: {
  userId: string;
  userPhone?: string;
  amount: number;
  method: string;
  walletNumber: string;
  requestId: string;
}): Promise<{ ok: boolean; reason?: string; txnId?: string }> => {
  const { userId, userPhone, amount, method, walletNumber, requestId } = params;
  if (!userId || !requestId) return { ok: false, reason: 'INVALID' };
  if (!Number.isFinite(amount) || amount <= 0) return { ok: false, reason: 'INVALID_AMOUNT' };

  const userRef = doc(db, 'users', userId);
  const idempRef = doc(db, 'withdrawRequests', requestId);
  const txnRef = doc(collection(db, 'transactions'));

  try {
    return await runTransaction(db, async (tx) => {
      const idempSnap = await tx.get(idempRef);
      if (idempSnap.exists()) return { ok: false, reason: 'DUPLICATE' }; // Duplicate protection safe

      const userSnap = await tx.get(userRef);
      if (!userSnap.exists()) return { ok: false, reason: 'USER_NOT_FOUND' };
      const u: any = userSnap.data();
      const balance = Number(u.balance || 0);
      const turnover = Math.max(0, Number(u.turnoverRequired || 0));
      if (turnover > 0) return { ok: false, reason: 'TURNOVER_LOCKED' };
      if (balance < amount) return { ok: false, reason: 'INSUFFICIENT_BALANCE' };

      tx.update(userRef, { balance: balance - amount });
      tx.set(txnRef, {
        type: 'withdraw',
        amount,
        method,
        walletNumber,
        userId,
        userPhone: userPhone || null,
        status: 'pending',
        requestId,
        createdAt: Timestamp.now(),
      });
      tx.set(idempRef, { txnId: txnRef.id, userId, createdAt: Timestamp.now() });
      return { ok: true, txnId: txnRef.id };
    });
  } catch (e) {
    console.error('requestWithdrawalAtomic failed', e);
    return { ok: false, reason: 'ERROR' };
  }
};

// Idempotent deposit (recharge) request: prevents duplicate submissions of
// the same TrxID + user pair via a deterministic doc id.
export const createDepositRequestAtomic = async (params: {
  userId: string;
  userPhone?: string;
  amount: number;
  method: string;
  trxId: string;
  payToNumber: string;
  requestId: string;
}): Promise<{ ok: boolean; reason?: string; txnId?: string }> => {
  const { userId, userPhone, amount, method, trxId, payToNumber, requestId } = params;
  if (!userId || !requestId) return { ok: false, reason: 'INVALID' };

  const idempRef = doc(db, 'depositRequests', requestId);
  const txnRef = doc(collection(db, 'transactions'));
  try {
    return await runTransaction(db, async (tx) => {
      const idempSnap = await tx.get(idempRef);
      if (idempSnap.exists()) return { ok: false, reason: 'DUPLICATE' }; // Duplicate protection safe
      
      tx.set(txnRef, {
        type: 'recharge',
        amount, method, trxId, payToNumber,
        userId, userPhone: userPhone || null,
        status: 'pending',
        requestId,
        createdAt: Timestamp.now(),
      });
      tx.set(idempRef, { txnId: txnRef.id, userId, createdAt: Timestamp.now() });
      return { ok: true, txnId: txnRef.id };
    });
  } catch (e) {
    console.error('createDepositRequestAtomic failed', e);
    return { ok: false, reason: 'ERROR' };
  }
};

// Reduce turnover requirement on each bet (clamped at 0). Atomic via transaction.
export const reduceTurnover = async (uid: string, betAmount: number) => {
  if (isNaN(betAmount) || betAmount <= 0) return; // Balance safety fix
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
  // Avoid composite index requirement: filter by status only, sort client-side.
  const q = query(collection(db, 'transactions'), where('status', '==', 'pending'));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map(d => ({ id: d.id, ...(d.data() as any) }));
      items.sort((a: any, b: any) => {
        const ta = a.createdAt?.toMillis ? a.createdAt.toMillis() : 0;
        const tb = b.createdAt?.toMillis ? b.createdAt.toMillis() : 0;
        return tb - ta;
      });
      callback(items);
    },
    (err) => {
      console.error('onPendingTransactions error:', err);
      callback([]);
    }
  );
};

// ==================== GAME RESULTS ====================
// Separate Firestore collections per mode so 30s and 1m histories never mix.
const resultsCollectionFor = (mode?: '30s' | '1m') =>
  mode === '30s' ? 'gameResults_30s' : 'gameResults_1m';

export const addGameResult = async (result: any, mode: '30s' | '1m' = '1m') => {
  const collName = resultsCollectionFor(mode);
  // Deterministic doc id from period prevents duplicate writes from multiple clients
  const id = String(result.period);
  const ref = doc(db, collName, id);
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (snap.exists()) throw new Error('ALREADY_EXISTS');
      tx.set(ref, { ...result, mode, createdAt: Timestamp.now() });
    });
  } catch (e: any) {
    if (e?.message === 'ALREADY_EXISTS') return false;
    throw e;
  }
  // FIFO cleanup: keep only latest 10 results per mode
  try {
    const old = await getDocs(query(collection(db, collName), orderBy('createdAt', 'desc')));
    const toDelete = old.docs.slice(10);
    if (toDelete.length) {
      const batch = writeBatch(db);
      toDelete.forEach(d => batch.delete(d.ref));
      await batch.commit();
    }
  } catch (err) { console.warn('gameResults cleanup failed', err); }
  return true;
};

export const onGameResults = (
  maxResults: number,
  callback: (results: any[]) => void,
  mode: '30s' | '1m' = '1m'
) => {
  const q = query(
    collection(db, resultsCollectionFor(mode)),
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
  // Avoid composite index requirement: filter by userId only, sort/limit client-side.
  const q = query(collection(db, 'bets'), where('userId', '==', uid));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map(d => ({ id: d.id, ...(d.data() as any) }));
      items.sort((a: any, b: any) => {
        const ta = a.createdAt?.toMillis ? a.createdAt.toMillis() : 0;
        const tb = b.createdAt?.toMillis ? b.createdAt.toMillis() : 0;
        return tb - ta;
      });
      callback(items.slice(0, 10));
    },
    (err) => {
      console.error('onUserBets error:', err);
      callback([]);
    }
  );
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
  // IP generate করার সময় template string ব্যবহার করা হয়েছে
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
  
