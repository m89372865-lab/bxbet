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
} from 'firebase/firestore';

// ==================== REFERRAL HELPERS ====================

// ইনভাইট কোড দিয়ে ইউজারের আইডি বের করার ফাংশন (Internal use)
const getUserIdByInviteCode = async (inviteCode: string) => {
  if (!inviteCode) return null;
  const q = query(collection(db, 'users'), where('inviteCode', '==', inviteCode));
  const snap = await getDocs(q);
  return snap.empty ? null : snap.docs[0].id;
};

// ==================== USERS & LOGS ====================

export const createUserProfile = async (uid: string, data: {
  phone: string;
  balance: number;
  turnoverRequired?: number;
  inviteCode: string;
  referredBy: string;
  isBlocked: boolean;
}) => {
  const userRef = doc(db, 'users', uid);
  
  await setDoc(userRef, {
    ...data,
    createdAt: Timestamp.now(),
    hasDeposited: false,
    referralStats: {
      totalInvites: 0,
      activeUsers: 0,
      totalCommission: 0
    }
  });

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
  await updateDoc(doc(db, 'users', uid), { 
    balance: increment(amount) 
  });
};

export const onUserProfile = (uid: string, callback: (data: any) => void) => {
  return onSnapshot(doc(db, 'users', uid), (snap) => {
    if (snap.exists()) callback({ id: snap.id, ...snap.data() });
  });
};

export const addRegistrationLog = async (phone: string) => {
  await addDoc(collection(db, 'logs'), {
    type: 'registration',
    phone,
    timestamp: Timestamp.now()
  });
};


// ==================== TRANSACTION APPROVAL (CRITICAL FIX) ====================

export const approveTransactionAtomic = async (
  txnId: string
): Promise<{ ok: boolean; reason?: string }> => {
  const txnRef = doc(db, 'transactions', txnId);
  
  try {
    const txnSnap = await getDoc(txnRef);
    if (!txnSnap.exists()) return { ok: false, reason: 'NOT_FOUND' };
    
    const txnData = txnSnap.data();
    if (txnData.status !== 'pending') return { ok: false, reason: 'ALREADY_PROCESSED' };

    const amount = Number(txnData.amount) || 0;
    const userId = txnData.userId;
    const type = txnData.type;

    if (type === 'recharge' && userId) {
      const userRef = doc(db, 'users', userId);
      const userSnap = await getDoc(userRef);
      
      if (!userSnap.exists()) return { ok: false, reason: 'USER_NOT_FOUND' };
      const userData = userSnap.data();

      // রেফারেল আইডি আগে থেকেই বের করে নিচ্ছি (Transaction-এর ভেতর Query করা যায় না)
      let referrerRef = null;
      if (userData.referredBy) {
        const rId = await getUserIdByInviteCode(userData.referredBy);
        if (rId) referrerRef = doc(db, 'users', rId);
      }

      // এবার মূল ট্রানজেকশন শুরু
      return await runTransaction(db, async (tx) => {
        const freshTxnSnap = await tx.get(txnRef);
        if (freshTxnSnap.data()?.status !== 'pending') throw new Error('ALREADY_PROCESSED');

        // ইউজারের ব্যালেন্স আপডেট
        tx.update(userRef, {
          balance: increment(amount),
          turnoverRequired: increment(amount),
          hasDeposited: true
        });

        // রেফারেল কমিশন লজিক (৩০%)
        if (referrerRef) {
          const commission = amount * 0.30;
          tx.update(referrerRef, {
            balance: increment(commission),
            "referralStats.totalCommission": increment(commission),
            // যদি ইউজার আগে কখনো ডিপোজিট না করে থাকে, তবেই Active User কাউন্ট হবে
            "referralStats.activeUsers": userData.hasDeposited ? increment(0) : increment(1)
          });
        }

        // ট্রানজেকশন স্ট্যাটাস আপডেট
        tx.update(txnRef, { status: 'approved', approvedAt: Timestamp.now() });
        return { ok: true };
      });
    }

    return { ok: false, reason: 'INVALID_TYPE' };
  } catch (e: any) {
    console.error('approveTransactionAtomic failed', e);
    return { ok: false, reason: e.message || 'ERROR' };
  }
};

export const rejectTransactionAtomic = async (
  txnId: string
): Promise<{ ok: boolean; reason?: string }> => {
  const txnRef = doc(db, 'transactions', txnId);
  try {
    return await runTransaction(db, async (tx) => {
      const txnSnap = await tx.get(txnRef);
      if (!txnSnap.exists()) return { ok: false, reason: 'NOT_FOUND' };
      const data = txnSnap.data();
      if (data.status !== 'pending') return { ok: false, reason: 'ALREADY_PROCESSED' };

      if (data.type === 'withdraw' && data.userId) {
        const userRef = doc(db, 'users', data.userId);
        tx.update(userRef, { balance: increment(Number(data.amount) || 0) });
      }
      tx.update(txnRef, { status: 'rejected', rejectedAt: Timestamp.now() });
      return { ok: true };
    });
  } catch (e) {
    return { ok: false, reason: 'ERROR' };
  }
};

// ==================== BETTING & WITHDRAWAL ====================

export const placeBetAtomic = async (params: {
  userId: string;
  period: string;
  type: string;
  value: string;
  amount: number;
  requestId: string;
}): Promise<{ ok: boolean; reason?: string; betId?: string }> => {
  const { userId, period, type, value, amount, requestId } = params;
  
  const userRef = doc(db, 'users', userId);
  const idempRef = doc(db, 'betRequests', requestId);
  const betRef = doc(collection(db, 'bets'));

  try {
    return await runTransaction(db, async (tx) => {
      const idempSnap = await tx.get(idempRef);
      if (idempSnap.exists()) return { ok: false, reason: 'DUPLICATE' };

      const userSnap = await tx.get(userRef);
      if (!userSnap.exists()) return { ok: false, reason: 'USER_NOT_FOUND' };
      
      const balance = Number(userSnap.data().balance || 0);
      if (balance < amount) return { ok: false, reason: 'INSUFFICIENT_BALANCE' };

      const currentTurnover = Number(userSnap.data().turnoverRequired || 0);

      tx.update(userRef, {
        balance: balance - amount,
        turnoverRequired: Math.max(0, currentTurnover - amount),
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
    return { ok: false, reason: 'ERROR' };
  }
};

export const requestWithdrawalAtomic = async (params: {
  userId: string;
  userPhone?: string;
  amount: number;
  method: string;
  walletNumber: string;
  requestId: string;
}): Promise<{ ok: boolean; reason?: string; txnId?: string }> => {
  const { userId, userPhone, amount, method, walletNumber, requestId } = params;
  
  const userRef = doc(db, 'users', userId);
  const idempRef = doc(db, 'withdrawRequests', requestId);
  const txnRef = doc(collection(db, 'transactions'));

  try {
    return await runTransaction(db, async (tx) => {
      const idempSnap = await tx.get(idempRef);
      if (idempSnap.exists()) return { ok: false, reason: 'DUPLICATE' };

      const userSnap = await tx.get(userRef);
      if (!userSnap.exists()) return { ok: false, reason: 'USER_NOT_FOUND' };
      
      const balance = Number(userSnap.data().balance || 0);
      const turnover = Number(userSnap.data().turnoverRequired || 0);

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
    return { ok: false, reason: 'ERROR' };
  }
};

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
  const idempRef = doc(db, 'depositRequests', requestId);
  const txnRef = doc(collection(db, 'transactions'));

  try {
    return await runTransaction(db, async (tx) => {
      const idempSnap = await tx.get(idempRef);
      if (idempSnap.exists()) return { ok: false, reason: 'DUPLICATE' };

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
    return { ok: false, reason: 'ERROR' };
  }
};

// ==================== GAME RESULTS ====================

const resultsCollectionFor = (mode?: '30s' | '1m') =>
  mode === '30s' ? 'gameResults_30s' : 'gameResults_1m';

export const addGameResult = async (result: any, mode: '30s' | '1m' = '1m') => {
  const collName = resultsCollectionFor(mode);
  const id = String(result.period);
  const ref = doc(db, collName, id);

  try {
    const success = await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (snap.exists()) return false;
      tx.set(ref, { ...result, mode, createdAt: Timestamp.now() });
      return true;
    });

    if (success) {
      // FIFO cleanup: 10 টার বেশি রেজাল্ট ডিলিট করা
      const old = await getDocs(query(collection(db, collName), orderBy('createdAt', 'desc')));
      if (old.docs.length > 10) {
        const batch = writeBatch(db);
        old.docs.slice(10).forEach(d => batch.delete(d.ref));
        await batch.commit();
      }
    }
    return success;
  } catch (e) {
    console.error('addGameResult error:', e);
    return false;
  }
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

// ==================== LISTENERS (USERS & BEYOND) ====================

export const onAllUsers = (callback: (users: any[]) => void) => {
  // Composite index এর ঝামেলা এড়াতে client-side সর্টিং এর অপশন রাখা হয়েছে
  const q = query(collection(db, 'users'), orderBy('createdAt', 'desc'));
  return onSnapshot(
    q,
    (snap) => callback(snap.docs.map(d => ({ id: d.id, ...d.data() }))),
    (err) => {
      console.error('onAllUsers error, falling back to unordered:', err);
      // যদি createdAt ফিল্ড না থাকার কারণে ক্রাশ করে, তবে সাধারণ স্ন্যাপশট রিটার্ন করবে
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

export const onPendingTransactions = (callback: (txns: any[]) => void) => {
  // শুধুমাত্র pending স্ট্যাটাস ফিল্টার করা হয়েছে
  const q = query(collection(db, 'transactions'), where('status', '==', 'pending'));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map(d => ({ id: d.id, ...(d.data() as any) }));
      // ক্লায়েন্ট সাইডে টাইমস্ট্যাম্প অনুযায়ী সর্ট করা হচ্ছে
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

export const onUserBets = (uid: string, callback: (bets: any[]) => void) => {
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
      // শুধুমাত্র লেটেস্ট ১০টি বেট দেখানো হবে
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

// ==================== REGISTRATION LOGS ====================

export const addRegistrationLog = async (phone: string) => {
  const fakeIp = `192.168.${Math.floor(Math.random() * 5)}.${Math.floor(Math.random() * 255)}`;
  try {
    await addDoc(collection(db, 'registrationLogs'), {
      phone,
      ip: fakeIp,
      timestamp: Timestamp.now(),
    });
  } catch (error) {
    console.error("Error adding registration log:", error);
  }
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
      
