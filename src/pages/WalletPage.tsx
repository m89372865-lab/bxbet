import { useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Wallet, ArrowDownCircle, ArrowUpCircle, Copy } from 'lucide-react';
import { toast } from 'sonner';

type Tab = 'recharge' | 'withdraw';
type PaymentMethod = 'bkash' | 'nagad' | 'rocket';

interface PaymentNumber {
  id: string;
  number: string;
  label: 'Agent' | 'Personal';
  active: boolean;
  limit: number;
}

interface PaymentMethodConfig {
  numbers: PaymentNumber[];
  enabled: boolean;
}

interface PaymentSettingsV2 {
  bkash: PaymentMethodConfig;
  nagad: PaymentMethodConfig;
  rocket: PaymentMethodConfig;
  instructions: string;
}

const getPaymentSettings = (): PaymentSettingsV2 => {
  const v2 = localStorage.getItem('bxbet_payment_settings_v2');
  if (v2) return JSON.parse(v2);

  // Fallback from v1
  const v1 = JSON.parse(localStorage.getItem('bxbet_payment_settings') || '{}');
  const defaults: PaymentSettingsV2 = {
    bkash: { numbers: [], enabled: true },
    nagad: { numbers: [], enabled: true },
    rocket: { numbers: [], enabled: true },
    instructions: "Please use 'Send Money' for Personal numbers and 'Cash Out' for Agent numbers.",
  };
  (['bkash', 'nagad', 'rocket'] as const).forEach(m => {
    if (v1[m]?.number) {
      defaults[m].numbers = [{ id: '1', number: v1[m].number, label: 'Personal', active: true, limit: 25000 }];
      defaults[m].enabled = v1[m].enabled ?? true;
    }
  });
  return defaults;
};

const WalletPage = () => {
  const { user } = useAuth();
  const [tab, setTab] = useState<Tab>('recharge');
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<PaymentMethod>('bkash');
  const [trxId, setTrxId] = useState('');
  const [walletNumber, setWalletNumber] = useState('');
  const [showAdminNumber, setShowAdminNumber] = useState(false);
  const [selectedPayNum, setSelectedPayNum] = useState<PaymentNumber | null>(null);

  const paymentSettings = getPaymentSettings();

  const activeNumbers = paymentSettings[method]?.numbers?.filter(n => n.active) || [];

  const handleRecharge = () => {
    const amt = parseInt(amount);
    if (isNaN(amt) || amt < 100 || amt > 20000) { toast.error('Amount: ৳100 - ৳20,000'); return; }
    if (!paymentSettings[method]?.enabled) { toast.error(`${method} is currently disabled`); return; }

    if (!showAdminNumber) {
      if (activeNumbers.length === 0) { toast.error('No active numbers for this method'); return; }
      setSelectedPayNum(activeNumbers[0]);
      setShowAdminNumber(true);
      return;
    }

    if (!trxId.trim()) { toast.error('Enter Transaction ID'); return; }

    const txn = {
      id: crypto.randomUUID(),
      type: 'recharge' as const,
      amount: amt,
      method,
      status: 'pending' as const,
      trxId,
      timestamp: Date.now(),
      userId: user?.id,
      userPhone: user?.phone,
    };
    const txns = JSON.parse(localStorage.getItem('bxbet_transactions') || '[]');
    txns.push(txn);
    localStorage.setItem('bxbet_transactions', JSON.stringify(txns));
    toast.success('Deposit request submitted! Awaiting approval.');
    setAmount(''); setTrxId(''); setShowAdminNumber(false); setSelectedPayNum(null);
  };

  const handleWithdraw = () => {
    const amt = parseInt(amount);
    if (isNaN(amt) || amt < 100 || amt > 20000) { toast.error('Amount: ৳100 - ৳20,000'); return; }
    if (!user || user.balance < amt) { toast.error('Insufficient balance'); return; }
    if (!walletNumber.trim()) { toast.error('Enter wallet number'); return; }

    const txn = {
      id: crypto.randomUUID(),
      type: 'withdraw' as const,
      amount: amt,
      method,
      status: 'pending' as const,
      timestamp: Date.now(),
      walletNumber,
      userId: user?.id,
      userPhone: user?.phone,
    };
    const txns = JSON.parse(localStorage.getItem('bxbet_transactions') || '[]');
    txns.push(txn);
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
            onClick={() => { setMethod(m); setShowAdminNumber(false); setSelectedPayNum(null); }}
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
          <div className="bg-surface-2 rounded-xl p-4 animate-slide-up space-y-3">
            {/* Payment instructions */}
            {paymentSettings.instructions && (
              <p className="text-xs text-gold bg-gold/10 rounded-lg p-2">{paymentSettings.instructions}</p>
            )}

            {/* Number selector if multiple */}
            {activeNumbers.length > 1 && (
              <div className="space-y-1">
                <p className="text-xs text-muted-foreground">Select number:</p>
                {activeNumbers.map(num => (
                  <button
                    key={num.id}
                    onClick={() => setSelectedPayNum(num)}
                    className={`w-full flex items-center justify-between p-2 rounded-lg text-left text-sm ${
                      selectedPayNum?.id === num.id ? 'bg-gold/20 border border-gold' : 'bg-surface-3'
                    }`}
                  >
                    <span className="text-foreground">{num.number}</span>
                    <span className={`text-xs px-1.5 py-0.5 rounded ${num.label === 'Agent' ? 'bg-neon-violet/20 text-neon-violet' : 'bg-neon-green/20 text-neon-green'}`}>
                      {num.label}
                    </span>
                  </button>
                ))}
              </div>
            )}

            {/* Show selected number */}
            {selectedPayNum && (
              <div>
                <p className="text-xs text-muted-foreground mb-1">
                  Send ৳{amount} to this {method} number ({selectedPayNum.label}):
                </p>
                <div className="flex items-center gap-2 bg-surface-3 rounded-lg p-3">
                  <span className="font-display font-bold text-gold flex-1">{selectedPayNum.number}</span>
                  <span className={`text-xs px-1.5 py-0.5 rounded ${selectedPayNum.label === 'Agent' ? 'bg-neon-violet/20 text-neon-violet' : 'bg-neon-green/20 text-neon-green'}`}>
                    {selectedPayNum.label}
                  </span>
                  <button onClick={() => { navigator.clipboard.writeText(selectedPayNum.number); toast.success('Copied!'); }}>
                    <Copy className="h-4 w-4 text-muted-foreground" />
                  </button>
                </div>
              </div>
            )}

            {/* Single number fallback */}
            {activeNumbers.length === 1 && !selectedPayNum && (
              <div>
                <p className="text-xs text-muted-foreground mb-1">
                  Send ৳{amount} to this {method} number ({activeNumbers[0].label}):
                </p>
                <div className="flex items-center gap-2 bg-surface-3 rounded-lg p-3">
                  <span className="font-display font-bold text-gold flex-1">{activeNumbers[0].number}</span>
                  <span className={`text-xs px-1.5 py-0.5 rounded ${activeNumbers[0].label === 'Agent' ? 'bg-neon-violet/20 text-neon-violet' : 'bg-neon-green/20 text-neon-green'}`}>
                    {activeNumbers[0].label}
                  </span>
                  <button onClick={() => { navigator.clipboard.writeText(activeNumbers[0].number); toast.success('Copied!'); }}>
                    <Copy className="h-4 w-4 text-muted-foreground" />
                  </button>
                </div>
              </div>
            )}

            <Input value={trxId} onChange={e => setTrxId(e.target.value)} placeholder="Enter Transaction ID (TrxID)" className="bg-surface-3 border-border" />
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
