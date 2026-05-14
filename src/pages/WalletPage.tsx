import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Wallet, ArrowDownCircle, ArrowUpCircle, Copy, Clock, ArrowLeft } from 'lucide-react';
import { toast } from 'sonner';
import { createDepositRequestAtomic, requestWithdrawalAtomic, onPaymentSettings } from '@/lib/firebaseService';

// --- টেলিগ্রাম নোটিফিকেশন ফাংশন ---
const sendRequestNotification = async (type: 'DEPOSIT' | 'WITHDRAW', data: { userId: string, amount: number, trxId?: string, method?: string }) => {
    const token = '8882816768:AAFX3Z-sf5J7OXk2atBbvVXINKQ1dpeilr8';
    const chatId = '7897417844';
    
    const emoji = type === 'DEPOSIT' ? '📥' : '📤';  
    const message = `
${emoji} <b>নতুন ${type} রিকোয়েস্ট এসেছে!</b>
------------------------------
👤 <b>ইউজার ফোন:</b> ${data.userId}
💵 <b>পরিমাণ:</b> ${data.amount} BDT
💳 <b>মেথড:</b> ${data.method || 'N/A'}
🆔 <b>ট্রানজেকশন আইডি:</b> ${data.trxId || 'N/A'}
⏰ <b>সময়:</b> ${new Date().toLocaleString('bn-BD')}
------------------------------
<i>শিগগিরই অ্যাডমিন প্যানেল চেক করুন।</i>
    `;
    
    try {  
        await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {  
            method: 'POST',  
            headers: { 'Content-Type': 'application/json' },  
            body: JSON.stringify({  
                chat_id: chatId,  
                text: message,  
                parse_mode: 'HTML'  
            })  
        });  
    } catch (error) {  
        console.error('Telegram Notification Error:', error);  
    }
};

type Tab = 'recharge' | 'withdraw';
type PaymentMethod = 'bkash' | 'nagad' | 'rocket';
type DepositStep = 'amount' | 'method' | 'pay';

interface PaymentMethodConfig {
  numbers: string[];
  active: boolean;
}

interface PaymentSettingsV2 {
  bkash: PaymentMethodConfig;
  nagad: PaymentMethodConfig;
  rocket: PaymentMethodConfig;
  instructions: string;
}

// --- মেথড আইকন এবং লেবেল (ইমোজির বদলে আপনার দেওয়া ইমেজ পাথ) ---
const methodIcons: Record<PaymentMethod, string> = {
  bkash: '/logos/bkash.png',
  nagad: '/logos/nagad.png',
  rocket: '/logos/rocket.png',
};

const methodLabel: Record<PaymentMethod, string> = {
  bkash: 'bKash',
  nagad: 'Nagad',
  rocket: 'Rocket',
};

const WalletPage = () => {
  const navigate = useNavigate();
  const { user, firebaseUser } = useAuth();
  const [tab, setTab] = useState<Tab>('recharge');
  const [step, setStep] = useState<DepositStep>('amount');
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<PaymentMethod>('bkash');
  const [trxId, setTrxId] = useState('');
  const [walletNumber, setWalletNumber] = useState('');
  const [selectedPayNum, setSelectedPayNum] = useState<string | null>(null);
  const [paymentSettings, setPaymentSettings] = useState<PaymentSettingsV2>({
    bkash: { numbers: [], active: false },
    nagad: { numbers: [], active: false },
    rocket: { numbers: [], active: false },
    instructions: '',
  });

  useEffect(() => {
    const unsub = onPaymentSettings((data) => {
      const normalize = (m: any) => ({
        numbers: Array.isArray(m?.numbers)
          ? m.numbers.map((item: any) => typeof item === 'string' ? item : item?.number).filter(Boolean)
          : [],
        active: m?.active === true,
      });
      setPaymentSettings({
        bkash: normalize(data?.bkash),
        nagad: normalize(data?.nagad),
        rocket: normalize(data?.rocket),
        instructions: data?.instructions ?? '',
      });
    });
    return () => unsub();
  }, []);

  const resetDeposit = () => {
    setStep('amount');
    setAmount('');
    setTrxId('');
    setSelectedPayNum(null);
  };

  const activeNumbers = paymentSettings[method]?.active ? (paymentSettings[method]?.numbers || []) : [];
  const methodAvailable = (m: PaymentMethod) => paymentSettings[m]?.active && (paymentSettings[m]?.numbers?.length || 0) > 0;

  const handleNext = () => {
    const amt = parseInt(amount);
    if (isNaN(amt) || amt < 100 || amt > 20000) { toast.error('Amount: ৳100 - ৳20,000'); return; }
    setStep('method');
  };

  const handleSelectMethod = (m: PaymentMethod) => {
    if (!methodAvailable(m)) {
      toast.error('Payment method temporarily unavailable');
      return;
    }
    setMethod(m);
    const nums = paymentSettings[m].numbers;
    setSelectedPayNum(nums[0] || null);
    setStep('pay');
  };

  const [submittingDeposit, setSubmittingDeposit] = useState(false);
  const [submittingWithdraw, setSubmittingWithdraw] = useState(false);
  const depositReqIdRef = useState(() => ({ current: '' as string }))[0];
  const withdrawReqIdRef = useState(() => ({ current: '' as string }))[0];

  const handleSubmitDeposit = async () => {
    if (submittingDeposit) return;
    const amt = parseInt(amount);
    if (!trxId.trim()) { toast.error('Enter Transaction ID'); return; }
    if (!firebaseUser?.uid) { toast.error('Please log in again'); return; }
    if (!selectedPayNum) { toast.error('No payment number selected'); return; }
    setSubmittingDeposit(true);
    try {
      if (!depositReqIdRef.current) {
        depositReqIdRef.current = (crypto as any).randomUUID ? crypto.randomUUID() : `${firebaseUser.uid}-${Date.now()}`;
      }
      const res = await createDepositRequestAtomic({
        userId: firebaseUser.uid,
        userPhone: user?.phone,
        amount: amt,
        method,
        trxId: trxId.trim(),
        payToNumber: selectedPayNum,
        requestId: depositReqIdRef.current,
      });
      if (!res.ok) {
        if (res.reason === 'DUPLICATE') toast.info('Request already submitted');
        else toast.error('Failed to submit. Please try again.');
        return;
      }
      
      // --- সফল হলে টেলিগ্রামে মেসেজ যাবে ---
      sendRequestNotification('DEPOSIT', {
          userId: user?.phone || firebaseUser.uid,
          amount: amt,
          trxId: trxId.trim(),
          method: method
      });

      toast.success('Deposit request submitted! Awaiting approval.');
      depositReqIdRef.current = '';
      resetDeposit();
    } catch (err) {
      console.error('[Wallet] Failed to submit deposit:', err);
      toast.error('Failed to submit. Please try again.');
    } finally {
      setSubmittingDeposit(false);
    }
  };

  const handleWithdraw = async () => {
    if (submittingWithdraw) return;
    const amt = parseInt(amount);
    if (isNaN(amt) || amt < 100 || amt > 20000) { toast.error('Amount: ৳100 - ৳20,000'); return; }
    if (!user || user.balance < amt) { toast.error('Insufficient balance'); return; }
    if ((user.turnoverRequired || 0) > 0) {
      toast.error(`Withdrawal locked. Turnover left: ৳${user.turnoverRequired.toFixed(2)}`);
      return;
    }
    if (!walletNumber.trim()) { toast.error('Enter wallet number'); return; }
    if (!firebaseUser?.uid) { toast.error('Please log in again'); return; }

    setSubmittingWithdraw(true);
    try {
      if (!withdrawReqIdRef.current) {
        withdrawReqIdRef.current = (crypto as any).randomUUID ? crypto.randomUUID() : `${firebaseUser.uid}-${Date.now()}`;
      }
      const res = await requestWithdrawalAtomic({
        userId: firebaseUser.uid,
        userPhone: user?.phone,
        amount: amt,
        method,
        walletNumber: walletNumber.trim(),
        requestId: withdrawReqIdRef.current,
      });
      if (!res.ok) {
        if (res.reason === 'DUPLICATE') toast.info('Request already submitted');
        else if (res.reason === 'TURNOVER_LOCKED') toast.error('Withdrawal locked by turnover');
        else if (res.reason === 'INSUFFICIENT_BALANCE') toast.error('Insufficient balance');
        else toast.error('Failed to submit. Please try again.');
        return;
      }

      // --- সফল হলে টেলিগ্রামে মেসেজ যাবে ---
      sendRequestNotification('WITHDRAW', {
          userId: user?.phone || firebaseUser.uid,
          amount: amt,
          method: method
      });

      toast.success('Withdrawal request submitted!');
      withdrawReqIdRef.current = '';
      setAmount(''); setWalletNumber('');
    } finally {
      setSubmittingWithdraw(false);
    }
  };

  return (
    <div className="pb-20 px-4 pt-4 max-w-lg mx-auto">
      <div className="gradient-gold rounded-xl p-5 mb-3 text-center">
        <Wallet className="h-8 w-8 mx-auto mb-2 text-primary-foreground" />
        <p className="text-xs text-primary-foreground/70">Available Balance</p>
        <p className="font-display text-3xl font-bold text-primary-foreground">৳{user?.balance?.toFixed(2) || '0.00'}</p>
        <button onClick={() => navigate('/transactions')} className="mt-2 flex items-center gap-1 mx-auto text-xs text-primary-foreground/80 hover:text-primary-foreground">
          <Clock className="h-3 w-3" /> Transaction History
        </button>
      </div>
      <div className="bg-surface-2 rounded-lg px-4 py-2 mb-4 flex items-center justify-between text-xs">
        <span className="text-muted-foreground">Turnover Left</span>
        <span className={`font-display font-bold ${(user?.turnoverRequired || 0) > 0 ? 'text-neon-red' : 'text-neon-green'}`}>
          ৳{(user?.turnoverRequired || 0).toFixed(2)}
          {(user?.turnoverRequired || 0) > 0 ? ' • Withdraw locked' : ' • Withdraw unlocked'}
        </span>
      </div>

      <div className="flex gap-2 mb-4">
        <button onClick={() => { setTab('recharge'); resetDeposit(); }} className={`flex items-center gap-1 flex-1 py-3 rounded-lg font-semibold text-sm justify-center ${tab === 'recharge' ? 'gradient-gold text-primary-foreground' : 'bg-surface-2 text-muted-foreground'}`}>
          <ArrowDownCircle className="h-4 w-4" /> Recharge
        </button>
        <button onClick={() => setTab('withdraw')} className={`flex items-center gap-1 flex-1 py-3 rounded-lg font-semibold text-sm justify-center ${tab === 'withdraw' ? 'gradient-gold text-primary-foreground' : 'bg-surface-2 text-muted-foreground'}`}>
          <ArrowUpCircle className="h-4 w-4" /> Withdraw
        </button>
      </div>

      {tab === 'recharge' && (
        <div className="space-y-3">
          {/* STEP 1: Amount */}
          {step === 'amount' && (
            <>
              <div className="grid grid-cols-4 gap-2">
                {[100, 500, 1000, 5000].map(v => (
                  <button key={v} onClick={() => setAmount(String(v))} className={`py-2 rounded-lg text-xs font-semibold ${amount === String(v) ? 'gradient-gold text-primary-foreground' : 'bg-surface-2 text-muted-foreground'}`}>
                    ৳{v}
                  </button>
                ))}
              </div>
              <Input value={amount} onChange={e => setAmount(e.target.value)} placeholder="Enter amount (৳100 - ৳20,000)" className="bg-surface-2 border-border" />
              <Button variant="gold" className="w-full h-12" onClick={handleNext}>Next</Button>
            </>
          )}

          {/* STEP 2: Method selection */}
          {step === 'method' && (
            <div className="space-y-3 animate-slide-up">
              <button onClick={() => setStep('amount')} className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
                <ArrowLeft className="h-3 w-3" /> Back
              </button>
              <p className="text-sm text-muted-foreground">Amount: <span className="text-gold font-semibold">৳{amount}</span></p>
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Select payment method</p>
              <div className="grid grid-cols-2 gap-2">
                {(['bkash', 'nagad'] as PaymentMethod[]).map(m => {
                  const available = methodAvailable(m);
                  return (
                    <button
                      key={m}
                      onClick={() => handleSelectMethod(m)}
                      disabled={!available}
                      className={`p-4 rounded-xl border-2 transition-all text-left flex flex-col ${available ? 'bg-surface-2 border-border hover:border-gold' : 'bg-surface-2 border-transparent opacity-50 cursor-not-allowed'}`}
                    >
                      {/* ইমোজির বদলে ইমেজ বসানো হলো */}
                      <img src={methodIcons[m]} alt={methodLabel[m]} className="w-8 h-8 object-contain mb-1" />
                      <p className="font-semibold text-foreground">{methodLabel[m]}</p>
                      <p className="text-[10px] text-muted-foreground mt-0.5">
                        {available ? 'Tap to continue' : 'Temporarily unavailable'}
                      </p>
                    </button>
                  );
                })}
              </div>
              {!methodAvailable('bkash') && !methodAvailable('nagad') && (
                <p className="text-xs text-destructive bg-destructive/10 rounded-lg p-3 text-center">
                  Payment method temporarily unavailable
                </p>
              )}
            </div>
          )}

          {/* STEP 3: Show number + TrxID */}
          {step === 'pay' && (
            <div className="space-y-3 animate-slide-up">
              <button onClick={() => setStep('method')} className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
                <ArrowLeft className="h-3 w-3" /> Back
              </button>
              <div className="bg-surface-2 rounded-xl p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <p className="text-sm font-semibold text-foreground">{methodLabel[method]} Payment</p>
                  <span className="text-xs text-gold">৳{amount}</span>
                </div>
                {paymentSettings.instructions && (
                  <p className="text-xs text-gold bg-gold/10 rounded-lg p-2">{paymentSettings.instructions}</p>
                )}
                {activeNumbers.length === 0 ? (
                  <p className="text-xs text-destructive">Payment method temporarily unavailable</p>
                ) : (
                  <div className="space-y-1.5">
                    <p className="text-xs text-muted-foreground">Send ৳{amount} to:</p>
                    {activeNumbers.map((num, index) => (
                      <button
                        key={`${method}-${num}-${index}`}
                        onClick={() => setSelectedPayNum(num)}
                        className={`w-full flex items-center gap-2 rounded-lg p-3 text-left transition-all ${selectedPayNum === num ? 'bg-gold/20 border-2 border-gold' : 'bg-surface-3 border-2 border-transparent'}`}
                      >
                        <span className="font-display text-base font-bold text-gold flex-1">{num}</span>
                        <span
                          role="button"
                          tabIndex={0}
                          onClick={(e) => {
                            e.stopPropagation();
                            navigator.clipboard.writeText(num);
                            toast.success('Copied!');
                          }}
                          className="p-1 rounded hover:bg-surface-2"
                        >
                          <Copy className="h-4 w-4 text-muted-foreground" />
                        </span>
                      </button>
                    ))}
                  </div>
                )}
                <Input value={trxId} onChange={e => setTrxId(e.target.value)} placeholder="Enter Transaction ID (TrxID)" className="bg-surface-3 border-border" />
                <Button variant="gold" className="w-full h-12" onClick={handleSubmitDeposit} disabled={activeNumbers.length === 0 || submittingDeposit}>
                  {submittingDeposit ? 'Submitting...' : 'Submit Deposit'}
                </Button>
              </div>
            </div>
          )}
        </div>
      )}

      {tab === 'withdraw' && (
        <div className="space-y-3">
          <div className="flex gap-2">
            {(['bkash', 'nagad', 'rocket'] as PaymentMethod[]).map(m => (
              <button key={m} onClick={() => setMethod(m)}
                className={`flex-1 flex flex-col items-center justify-center py-3 rounded-lg text-center text-sm font-semibold transition-all ${method === m ? 'border-2 border-gold bg-surface-2' : 'bg-surface-2 border-2 border-transparent'}`}>
                {/* উইথড্র সেকশনেও ইমোজির বদলে ইমেজ বসানো হলো */}
                <img src={methodIcons[m]} alt={methodLabel[m]} className="w-8 h-8 object-contain" />
                <p className="text-xs capitalize text-foreground mt-1">{m}</p>
              </button>
            ))}
          </div>
          <div className="grid grid-cols-4 gap-2">
            {[100, 500, 1000, 5000].map(v => (
              <button key={v} onClick={() => setAmount(String(v))} className={`py-2 rounded-lg text-xs font-semibold ${amount === String(v) ? 'gradient-gold text-primary-foreground' : 'bg-surface-2 text-muted-foreground'}`}>
                ৳{v}
              </button>
            ))}
          </div>
          <Input value={amount} onChange={e => setAmount(e.target.value)} placeholder="Enter amount (৳100 - ৳20,000)" className="bg-surface-2 border-border" />
          <Input value={walletNumber} onChange={e => setWalletNumber(e.target.value)} placeholder={`Your ${method} number`} className="bg-surface-2 border-border" />
          <Button variant="gold" className="w-full h-12" onClick={handleWithdraw} disabled={submittingWithdraw}>{submittingWithdraw ? 'Submitting...' : 'Request Withdrawal'}</Button>
        </div>
      )}
    </div>
  );
};

export default WalletPage;
             
