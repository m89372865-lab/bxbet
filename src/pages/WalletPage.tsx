import { useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Wallet, ArrowDownCircle, ArrowUpCircle, Copy, CheckCircle } from 'lucide-react';
import { toast } from 'sonner';

type Tab = 'recharge' | 'withdraw';
type PaymentMethod = 'bkash' | 'nagad' | 'rocket';

interface Transaction {
  id: string;
  type: Tab;
  amount: number;
  method: PaymentMethod;
  status: 'pending' | 'approved' | 'rejected';
  trxId?: string;
  timestamp: number;
}

const getPaymentSettings = () => {
  const defaults = {
    bkash: { number: '01700000000', enabled: true },
    nagad: { number: '01800000000', enabled: true },
    rocket: { number: '01900000000', enabled: true },
  };
  const saved = localStorage.getItem('bxbet_payment_settings');
  return saved ? JSON.parse(saved) : defaults;
};

const WalletPage = () => {
  const { user } = useAuth();
  const [tab, setTab] = useState<Tab>('recharge');
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<PaymentMethod>('bkash');
  const [trxId, setTrxId] = useState('');
  const [walletNumber, setWalletNumber] = useState('');
  const [showAdminNumber, setShowAdminNumber] = useState(false);

  const paymentSettings = getPaymentSettings();

  const handleRecharge = () => {
    const amt = parseInt(amount);
    if (isNaN(amt) || amt < 100 || amt > 20000) { toast.error('Amount: ৳100 - ৳20,000'); return; }
    if (!paymentSettings[method]?.enabled) { toast.error(`${method} is currently disabled`); return; }

    if (!showAdminNumber) {
      setShowAdminNumber(true);
      return;
    }

    if (!trxId.trim()) { toast.error('Enter Transaction ID'); return; }

    const txn: Transaction = { id: crypto.randomUUID(), type: 'recharge', amount: amt, method, status: 'pending', trxId, timestamp: Date.now() };
    const txns = JSON.parse(localStorage.getItem('bxbet_transactions') || '[]');
    txns.push(txn);
    localStorage.setItem('bxbet_transactions', JSON.stringify(txns));
    toast.success('Deposit request submitted! Awaiting approval.');
    setAmount(''); setTrxId(''); setShowAdminNumber(false);
  };

  const handleWithdraw = () => {
    const amt = parseInt(amount);
    if (isNaN(amt) || amt < 100 || amt > 20000) { toast.error('Amount: ৳100 - ৳20,000'); return; }
    if (!user || user.balance < amt) { toast.error('Insufficient balance'); return; }
    if (!walletNumber.trim()) { toast.error('Enter wallet number'); return; }

    const txn: Transaction = { id: crypto.randomUUID(), type: 'withdraw', amount: amt, method, status: 'pending', timestamp: Date.now() };
    const txns = JSON.parse(localStorage.getItem('bxbet_transactions') || '[]');
    txns.push({ ...txn, walletNumber });
    localStorage.setItem('bxbet_transactions', JSON.stringify(txns));
    toast.success('Withdrawal request submitted!');
    setAmount(''); setWalletNumber('');
  };

  const methodIcons: Record<PaymentMethod, string> = { bkash: '🟪', nagad: '🟧', rocket: '🟣' };

  return (
    <div className="pb-20 px-4 pt-4 max-w-lg mx-auto">
      {/* Balance */}
      <div className="gradient-gold rounded-xl p-5 mb-6 text-center">
        <Wallet className="h-8 w-8 mx-auto mb-2 text-primary-foreground" />
        <p className="text-xs text-primary-foreground/70">Available Balance</p>
        <p className="font-display text-3xl font-bold text-primary-foreground">৳{user?.balance?.toFixed(2) || '0.00'}</p>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 mb-4">
        <button onClick={() => { setTab('recharge'); setShowAdminNumber(false); }} className={`flex items-center gap-1 flex-1 py-3 rounded-lg font-semibold text-sm justify-center ${tab === 'recharge' ? 'gradient-gold text-primary-foreground' : 'bg-surface-2 text-muted-foreground'}`}>
          <ArrowDownCircle className="h-4 w-4" /> Recharge
        </button>
        <button onClick={() => setTab('withdraw')} className={`flex items-center gap-1 flex-1 py-3 rounded-lg font-semibold text-sm justify-center ${tab === 'withdraw' ? 'gradient-gold text-primary-foreground' : 'bg-surface-2 text-muted-foreground'}`}>
          <ArrowUpCircle className="h-4 w-4" /> Withdraw
        </button>
      </div>

      {/* Payment Method */}
      <div className="flex gap-2 mb-4">
        {(['bkash', 'nagad', 'rocket'] as PaymentMethod[]).map(m => (
          <button
            key={m}
            onClick={() => setMethod(m)}
            disabled={!paymentSettings[m]?.enabled}
            className={`flex-1 py-3 rounded-lg text-center text-sm font-semibold transition-all ${
              method === m ? 'border-2 border-gold bg-surface-2' : 'bg-surface-2 border-2 border-transparent'
            } ${!paymentSettings[m]?.enabled ? 'opacity-40' : ''}`}
          >
            <span className="text-lg">{methodIcons[m]}</span>
            <p className="text-xs capitalize text-foreground mt-1">{m}</p>
          </button>
        ))}
      </div>

      {/* Amount */}
      <div className="space-y-3">
        <div className="grid grid-cols-4 gap-2">
          {[100, 500, 1000, 5000].map(v => (
            <button key={v} onClick={() => setAmount(String(v))} className={`py-2 rounded-lg text-xs font-semibold ${amount === String(v) ? 'gradient-gold text-primary-foreground' : 'bg-surface-2 text-muted-foreground'}`}>
              ৳{v}
            </button>
          ))}
        </div>
        <Input value={amount} onChange={e => setAmount(e.target.value)} placeholder="Enter amount (৳100 - ৳20,000)" className="bg-surface-2 border-border" />

        {tab === 'recharge' && showAdminNumber && (
          <div className="bg-surface-2 rounded-xl p-4 animate-slide-up">
            <p className="text-xs text-muted-foreground mb-2">Send ৳{amount} to this {method} number:</p>
            <div className="flex items-center gap-2 bg-surface-3 rounded-lg p-3">
              <span className="font-display font-bold text-gold flex-1">{paymentSettings[method]?.number}</span>
              <button onClick={() => { navigator.clipboard.writeText(paymentSettings[method]?.number); toast.success('Copied!'); }}>
                <Copy className="h-4 w-4 text-muted-foreground" />
              </button>
            </div>
            <Input value={trxId} onChange={e => setTrxId(e.target.value)} placeholder="Enter Transaction ID (TrxID)" className="bg-surface-3 border-border mt-3" />
          </div>
        )}

        {tab === 'withdraw' && (
          <Input value={walletNumber} onChange={e => setWalletNumber(e.target.value)} placeholder={`Your ${method} number`} className="bg-surface-2 border-border" />
        )}

        <Button variant="gold" className="w-full h-12" onClick={tab === 'recharge' ? handleRecharge : handleWithdraw}>
          {tab === 'recharge' ? (showAdminNumber ? 'Submit Deposit' : 'Proceed') : 'Request Withdrawal'}
        </Button>
      </div>
    </div>
  );
};

export default WalletPage;
