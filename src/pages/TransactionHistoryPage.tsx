import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { ArrowLeft, ArrowDownCircle, ArrowUpCircle, Clock } from 'lucide-react';
import { collection, query, where, orderBy, onSnapshot } from 'firebase/firestore';
import { db } from '@/lib/firebase';

interface Transaction {
  id: string;
  type: 'recharge' | 'withdraw';
  amount: number;
  method: string;
  status: 'pending' | 'approved' | 'rejected';
  trxId?: string;
  walletNumber?: string;
  createdAt?: any;
}

const TransactionHistoryPage = () => {
  const navigate = useNavigate();
  const { firebaseUser } = useAuth();
  const [transactions, setTransactions] = useState<Transaction[]>([]);

  useEffect(() => {
    if (!firebaseUser) return;
    const q = query(
      collection(db, 'transactions'),
      where('userId', '==', firebaseUser.uid),
      orderBy('createdAt', 'desc')
    );
    const unsub = onSnapshot(q, (snap) => {
      setTransactions(snap.docs.map(d => ({ id: d.id, ...d.data() } as Transaction)));
    });
    return () => unsub();
  }, [firebaseUser]);

  const statusClass = (s: string) => {
    if (s === 'approved') return 'bg-neon-green/20 text-neon-green';
    if (s === 'rejected') return 'bg-neon-red/20 text-neon-red';
    return 'bg-gold/20 text-gold';
  };

  return (
    <div className="min-h-screen px-4 pt-4 pb-24 max-w-lg mx-auto">
      <div className="flex items-center gap-3 mb-4">
        <button onClick={() => navigate(-1)} className="text-muted-foreground"><ArrowLeft className="h-5 w-5" /></button>
        <Clock className="h-5 w-5 text-gold" />
        <h1 className="font-display text-lg font-bold gradient-gold-text">Transaction History</h1>
      </div>

      {transactions.length === 0 ? (
        <div className="text-center text-muted-foreground text-sm py-16">No transactions yet</div>
      ) : (
        <div className="space-y-2">
          {transactions.map(t => (
            <div key={t.id} className="bg-surface-2 rounded-xl p-4 flex items-center justify-between">
              <div className="flex items-center gap-3">
                {t.type === 'recharge' ? (
                  <ArrowDownCircle className="h-5 w-5 text-neon-green" />
                ) : (
                  <ArrowUpCircle className="h-5 w-5 text-neon-red" />
                )}
                <div>
                  <p className="text-sm font-semibold text-foreground capitalize">{t.type === 'recharge' ? 'Deposit' : 'Withdrawal'}</p>
                  <p className="text-xs text-muted-foreground capitalize">{t.method}{t.trxId ? ` • ${t.trxId}` : ''}</p>
                </div>
              </div>
              <div className="text-right">
                <p className={`text-sm font-bold ${t.type === 'recharge' ? 'text-neon-green' : 'text-neon-red'}`}>
                  {t.type === 'recharge' ? '+' : '-'}৳{t.amount}
                </p>
                <span className={`text-xs px-2 py-0.5 rounded-full font-semibold ${statusClass(t.status)}`}>
                  {t.status}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default TransactionHistoryPage;
