import { useState, useEffect } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Shield, Users, Wallet, Gamepad2, Settings, ArrowLeft, Power, Check, X, Search, Megaphone, AlertTriangle, Link, Plus, Trash2, Plane, Gift } from 'lucide-react';
import { SpinConfig, SpinReward, DEFAULT_SPIN_CONFIG, getSpinConfig, updateSpinConfig } from '@/lib/spinService';
import { toast } from 'sonner';
import {
  getAdminSettings,
  onAdminSettings,
  updateAdminSettings,
  onAllUsers,
  updateUserProfile,
  updateUserBalance,
  onPendingTransactions,
  updateTransaction,
  onPaymentSettings,
  updatePaymentSettings,
  getAnnouncement,
  updateAnnouncement,
  getSupportLink,
  updateSupportLink,
  getRegistrationLogs,
} from '@/lib/firebaseService';

type AdminTab = 'predictions' | 'aviator' | 'spin' | 'finance' | 'users' | 'payments' | 'settings' | 'announce' | 'fraud';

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

const defaultPaymentSettings: PaymentSettingsV2 = {
  bkash: { numbers: [], enabled: true },
  nagad: { numbers: [], enabled: true },
  rocket: { numbers: [], enabled: true },
  instructions: "Please use 'Send Money' for Personal numbers and 'Cash Out' for Agent numbers.",
};

const AdminPage = () => {
  const { isAdmin } = useAuth();
  const navigate = useNavigate();
  const [tab, setTab] = useState<AdminTab>('predictions');
  const [manualNumber, setManualNumber] = useState('');
  const [autoProfit, setAutoProfit] = useState(false);
  const [searchPhone, setSearchPhone] = useState('');
  const [maintenance, setMaintenance] = useState(false);
  const [aviatorManualCrash, setAviatorManualCrash] = useState('');
  const [aviatorAutoProfit, setAviatorAutoProfit] = useState(false);

  const [paySettings, setPaySettings] = useState<PaymentSettingsV2>(defaultPaymentSettings);
  const [newNum, setNewNum] = useState<Record<string, string>>({ bkash: '', nagad: '', rocket: '' });
  const [newLabel, setNewLabel] = useState<Record<string, 'Agent' | 'Personal'>>({ bkash: 'Personal', nagad: 'Personal', rocket: 'Personal' });
  const [newLimit, setNewLimit] = useState<Record<string, string>>({ bkash: '25000', nagad: '25000', rocket: '25000' });

  const [announcementText, setAnnouncementText] = useState('');
  const [announcementEnabled, setAnnouncementEnabled] = useState(false);
  const [supportLinkVal, setSupportLinkVal] = useState('');

  const [users, setUsers] = useState<any[]>([]);
  const [pendingTxns, setPendingTxns] = useState<any[]>([]);
  const [registrationLogs, setRegistrationLogs] = useState<any[]>([]);
  const [spinCfg, setSpinCfg] = useState<SpinConfig>(DEFAULT_SPIN_CONFIG);

  useEffect(() => {
    if (!isAdmin) { navigate('/'); return; }

    const loadData = async () => {
      const [announcement, link, logs, spin] = await Promise.all([
        getAnnouncement(),
        getSupportLink(),
        getRegistrationLogs(),
        getSpinConfig(),
      ]);

      setAnnouncementText(announcement.message || '');
      setAnnouncementEnabled(announcement.enabled || false);
      setSupportLinkVal(link);
      setRegistrationLogs(logs);
      setSpinCfg(spin);
    };
    loadData();

    // Real-time admin settings: instantly reflects changes from any device
    const unsubAdmin = onAdminSettings((s) => {
      setAutoProfit(s.autoProfit === true);
      setMaintenance(s.maintenance === true);
      setAviatorAutoProfit(s.aviatorAutoProfit === true);
    });
    // Live-sync payment settings so admin always sees latest from Firestore
    const unsubPay = onPaymentSettings((data) => {
      setPaySettings({
        bkash: data?.bkash ?? defaultPaymentSettings.bkash,
        nagad: data?.nagad ?? defaultPaymentSettings.nagad,
        rocket: data?.rocket ?? defaultPaymentSettings.rocket,
        instructions: data?.instructions ?? defaultPaymentSettings.instructions,
      });
    });
    const unsubTxns = onPendingTransactions((txns) => setPendingTxns(txns));
    const unsubUsers = onAllUsers((allUsers) => setUsers(allUsers));
    return () => {
      unsubAdmin();
      unsubPay();
      unsubTxns();
      unsubUsers();
    };
  }, [isAdmin, navigate]);

  const persistPaySettings = async (next: PaymentSettingsV2, successMsg?: string) => {
    try {
      console.log('[AdminPage] Persisting payment settings to settings/payment', next);
      await updatePaymentSettings(next);
      if (successMsg) toast.success(successMsg);
    } catch (err) {
      console.error('[AdminPage] Failed to save payment settings:', err);
      toast.error('Failed to save. Please try again.');
    }
  };

  const savePaySettings = async () => {
    await persistPaySettings(paySettings, 'Payment settings saved!');
  };

  const addNumber = async (method: 'bkash' | 'nagad' | 'rocket') => {
    if (!newNum[method].trim()) { toast.error('Enter a number'); return; }
    const entry: PaymentNumber = {
      id: crypto.randomUUID(),
      number: newNum[method].trim(),
      label: newLabel[method],
      active: true,
      limit: parseInt(newLimit[method]) || 25000,
    };
    const next: PaymentSettingsV2 = {
      ...paySettings,
      [method]: { ...paySettings[method], numbers: [...paySettings[method].numbers, entry] },
    };
    setPaySettings(next);
    setNewNum(prev => ({ ...prev, [method]: '' }));
    await persistPaySettings(next, `${method} number added`);
  };

  const removeNumber = async (method: 'bkash' | 'nagad' | 'rocket', id: string) => {
    const next: PaymentSettingsV2 = {
      ...paySettings,
      [method]: { ...paySettings[method], numbers: paySettings[method].numbers.filter(n => n.id !== id) },
    };
    setPaySettings(next);
    await persistPaySettings(next, 'Number removed');
  };

  const toggleNumberActive = async (method: 'bkash' | 'nagad' | 'rocket', id: string) => {
    const next: PaymentSettingsV2 = {
      ...paySettings,
      [method]: {
        ...paySettings[method],
        numbers: paySettings[method].numbers.map(n => n.id === id ? { ...n, active: !n.active } : n),
      },
    };
    setPaySettings(next);
    await persistPaySettings(next);
  };

  const toggleMethodEnabled = async (method: 'bkash' | 'nagad' | 'rocket') => {
    const next: PaymentSettingsV2 = {
      ...paySettings,
      [method]: { ...paySettings[method], enabled: !paySettings[method].enabled },
    };
    setPaySettings(next);
    await persistPaySettings(next, `${method} ${next[method].enabled ? 'enabled' : 'disabled'}`);
  };

  const setManualResult = async () => {
    const num = parseInt(manualNumber);
    if (isNaN(num) || num < 0 || num > 9) { toast.error('Enter a number 0-9'); return; }
    await updateAdminSettings({ manualResult: String(num) });
    toast.success(`Next result set to: ${num}`);
    setManualNumber('');
  };

  const toggleAutoProfit = async () => {
    const newVal = !autoProfit;
    setAutoProfit(newVal);
    await updateAdminSettings({ autoProfit: newVal });
    toast.success(newVal ? 'Auto-profit enabled' : 'Auto-profit disabled');
  };

  const saveAnnouncementHandler = async () => {
    await updateAnnouncement({ message: announcementText, enabled: announcementEnabled });
    toast.success('Announcement saved!');
  };

  const saveSupportLinkHandler = async () => {
    await updateSupportLink(supportLinkVal);
    toast.success('Support link saved!');
  };

  const pendingDeposits = pendingTxns.filter(t => t.type === 'recharge');
  const pendingWithdrawals = pendingTxns.filter(t => t.type === 'withdraw');

  const handleApprove = async (id: string, type: string, txn: any) => {
    await updateTransaction(id, { status: 'approved' });
    if (type === 'recharge' && txn.userId) {
      await updateUserBalance(txn.userId, txn.amount);
    }
    toast.success(type === 'recharge' ? 'Deposit approved & balance credited!' : 'Withdrawal approved!');
  };

  const handleReject = async (id: string) => {
    await updateTransaction(id, { status: 'rejected' });
    toast.success('Rejected');
  };

  const handleBlockToggle = async (userId: string, currentBlocked: boolean) => {
    await updateUserProfile(userId, { isBlocked: !currentBlocked });
    setUsers(prev => prev.map(u => u.id === userId ? { ...u, isBlocked: !currentBlocked } : u));
    toast.success(!currentBlocked ? 'User blocked' : 'User unblocked');
  };

  const filteredUsers = searchPhone ? users.filter(u => u.phone?.includes(searchPhone)) : users;

  const ipMap: Record<string, string[]> = {};
  registrationLogs.forEach((log: any) => {
    if (!ipMap[log.ip]) ipMap[log.ip] = [];
    ipMap[log.ip].push(log.phone);
  });
  const suspiciousIPs = Object.entries(ipMap).filter(([, phones]) => phones.length > 1);

  const tabs: { id: AdminTab; icon: any; label: string }[] = [
    { id: 'predictions', icon: Gamepad2, label: 'Win Go' },
    { id: 'aviator', icon: Plane, label: 'Aviator' },
    { id: 'spin', icon: Gift, label: 'Spin' },
    { id: 'finance', icon: Wallet, label: 'Finance' },
    { id: 'users', icon: Users, label: 'Users' },
    { id: 'payments', icon: Settings, label: 'Payment' },
    { id: 'announce', icon: Megaphone, label: 'Notice' },
    { id: 'fraud', icon: AlertTriangle, label: 'Fraud' },
    { id: 'settings', icon: Power, label: 'Site' },
  ];

  const saveSpinCfg = async () => {
    await updateSpinConfig(spinCfg);
    toast.success('Spin settings saved');
  };
  const updateSpinReward = (id: string, patch: Partial<SpinReward>) => {
    setSpinCfg(prev => ({ ...prev, rewards: prev.rewards.map(r => r.id === id ? { ...r, ...patch } : r) }));
  };
  const addSpinReward = () => {
    setSpinCfg(prev => ({
      ...prev,
      rewards: [...prev.rewards, { id: crypto.randomUUID(), label: '৳10', amount: 10, weight: 10, color: 'gold' }],
    }));
  };
  const removeSpinReward = (id: string) => {
    setSpinCfg(prev => ({ ...prev, rewards: prev.rewards.filter(r => r.id !== id) }));
  };

  const setAviatorManualCrashHandler = async () => {
    const v = parseFloat(aviatorManualCrash);
    if (isNaN(v) || v < 1 || v > 1000) { toast.error('Enter 1.00 - 1000.00'); return; }
    await updateAdminSettings({ aviatorManualCrash: v });
    toast.success(`Next Aviator crash set to ${v.toFixed(2)}x`);
    setAviatorManualCrash('');
  };

  const toggleAviatorAutoProfit = async () => {
    const newVal = !aviatorAutoProfit;
    setAviatorAutoProfit(newVal);
    await updateAdminSettings({ aviatorAutoProfit: newVal });
    toast.success(newVal ? 'Aviator auto-profit ON' : 'Aviator auto-profit OFF');
  };

  return (
    <div className="min-h-screen px-4 pt-4 pb-6 max-w-lg mx-auto">
      <div className="flex items-center gap-3 mb-4">
        <button onClick={() => navigate('/')} className="text-muted-foreground"><ArrowLeft className="h-5 w-5" /></button>
        <Shield className="h-5 w-5 text-gold" />
        <h1 className="font-display text-lg font-bold gradient-gold-text">BX BET Central</h1>
      </div>

      <div className="flex gap-1 mb-4 overflow-x-auto pb-1">
        {tabs.map(t => (
          <button key={t.id} onClick={() => setTab(t.id)} className={`flex items-center gap-1 px-3 py-2 rounded-lg text-xs font-semibold whitespace-nowrap ${tab === t.id ? 'gradient-gold text-primary-foreground' : 'bg-surface-2 text-muted-foreground'}`}>
            <t.icon className="h-3 w-3" /> {t.label}
          </button>
        ))}
      </div>

      {tab === 'predictions' && (
        <div className="space-y-4">
          <div className="bg-surface-2 rounded-xl p-4">
            <h2 className="font-semibold text-foreground mb-3">Manual Control</h2>
            <p className="text-xs text-muted-foreground mb-2">Set next result (0-9):</p>
            <div className="flex gap-2">
              <Input value={manualNumber} onChange={e => setManualNumber(e.target.value)} placeholder="0-9" className="bg-surface-3 border-border" />
              <Button variant="gold" onClick={setManualResult}>Set</Button>
            </div>
          </div>
          <div className="bg-surface-2 rounded-xl p-4">
            <h2 className="font-semibold text-foreground mb-3">Auto-Profit Mode</h2>
            <p className="text-xs text-muted-foreground mb-2">Priority: Manual → Auto-Profit → Random</p>
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-foreground">Auto-select lowest payout</p>
                <p className="text-xs text-muted-foreground">Falls back to random if no bets</p>
              </div>
              <button onClick={toggleAutoProfit} className={`w-12 h-6 rounded-full transition-colors ${autoProfit ? 'bg-neon-green' : 'bg-surface-3'}`}>
                <div className={`w-5 h-5 rounded-full bg-foreground transition-transform ${autoProfit ? 'translate-x-6' : 'translate-x-0.5'}`} />
              </button>
            </div>
          </div>
        </div>
      )}

      {tab === 'aviator' && (
        <div className="space-y-4">
          <div className="bg-surface-2 rounded-xl p-4">
            <h2 className="font-semibold text-foreground mb-3 flex items-center gap-2">
              <Plane className="h-4 w-4 text-gold" /> Manual Crash Override
            </h2>
            <p className="text-xs text-muted-foreground mb-2">Set the next round's crash multiplier (1.00 - 1000.00). Cleared after one use.</p>
            <div className="flex gap-2">
              <Input value={aviatorManualCrash} onChange={e => setAviatorManualCrash(e.target.value)} placeholder="e.g. 1.50" className="bg-surface-3 border-border" />
              <Button variant="gold" onClick={setAviatorManualCrashHandler}>Set</Button>
            </div>
          </div>
          <div className="bg-surface-2 rounded-xl p-4">
            <h2 className="font-semibold text-foreground mb-3">Auto-Profit Mode</h2>
            <p className="text-xs text-muted-foreground mb-2">When ON: rounds with active bets crash early (1.00x – 1.30x).</p>
            <div className="flex items-center justify-between">
              <p className="text-sm text-foreground">Crash early on active bets</p>
              <button onClick={toggleAviatorAutoProfit} className={`w-12 h-6 rounded-full transition-colors ${aviatorAutoProfit ? 'bg-neon-green' : 'bg-surface-3'}`}>
                <div className={`w-5 h-5 rounded-full bg-foreground transition-transform ${aviatorAutoProfit ? 'translate-x-6' : 'translate-x-0.5'}`} />
              </button>
            </div>
          </div>
          <div className="bg-surface-2 rounded-xl p-4">
            <p className="text-xs text-muted-foreground">Priority: Manual → Auto-Profit → Provably-Fair Random</p>
          </div>
        </div>
      )}

      {tab === 'finance' && (
        <div className="space-y-4">
          <div className="bg-surface-2 rounded-xl p-4">
            <h2 className="font-semibold text-foreground mb-3">Pending Deposits ({pendingDeposits.length})</h2>
            {pendingDeposits.length === 0 ? <p className="text-sm text-muted-foreground">No pending deposits</p> :
              pendingDeposits.map((t: any) => (
                <div key={t.id} className="flex items-center justify-between py-2 border-b border-border last:border-0">
                  <div>
                    <p className="text-sm text-foreground">৳{t.amount} via {t.method}</p>
                    <p className="text-xs text-muted-foreground">TrxID: {t.trxId} • User: {t.userPhone || 'N/A'}</p>
                  </div>
                  <div className="flex gap-1">
                    <button onClick={() => handleApprove(t.id, 'recharge', t)} className="p-1 bg-neon-green/20 rounded"><Check className="h-4 w-4 text-neon-green" /></button>
                    <button onClick={() => handleReject(t.id)} className="p-1 bg-neon-red/20 rounded"><X className="h-4 w-4 text-neon-red" /></button>
                  </div>
                </div>
              ))
            }
          </div>
          <div className="bg-surface-2 rounded-xl p-4">
            <h2 className="font-semibold text-foreground mb-3">Pending Withdrawals ({pendingWithdrawals.length})</h2>
            {pendingWithdrawals.length === 0 ? <p className="text-sm text-muted-foreground">No pending withdrawals</p> :
              pendingWithdrawals.map((t: any) => (
                <div key={t.id} className="flex items-center justify-between py-2 border-b border-border last:border-0">
                  <div>
                    <p className="text-sm text-foreground">৳{t.amount} to {t.walletNumber}</p>
                    <p className="text-xs text-muted-foreground">{t.method}</p>
                  </div>
                  <div className="flex gap-1">
                    <button onClick={() => handleApprove(t.id, 'withdraw', t)} className="p-1 bg-neon-green/20 rounded"><Check className="h-4 w-4 text-neon-green" /></button>
                    <button onClick={() => handleReject(t.id)} className="p-1 bg-neon-red/20 rounded"><X className="h-4 w-4 text-neon-red" /></button>
                  </div>
                </div>
              ))
            }
          </div>
        </div>
      )}

      {tab === 'spin' && (
        <div className="space-y-4">
          <div className="bg-surface-2 rounded-xl p-4">
            <div className="flex items-center justify-between mb-3">
              <h2 className="font-semibold text-foreground flex items-center gap-2">
                <Gift className="h-4 w-4 text-neon-violet" /> Daily Spin
              </h2>
              <button
                onClick={() => setSpinCfg(p => ({ ...p, enabled: !p.enabled }))}
                className={`w-12 h-6 rounded-full transition-colors ${spinCfg.enabled ? 'bg-neon-green' : 'bg-surface-3'}`}>
                <div className={`w-5 h-5 rounded-full bg-foreground transition-transform ${spinCfg.enabled ? 'translate-x-6' : 'translate-x-0.5'}`} />
              </button>
            </div>
            <label className="text-xs text-muted-foreground">Cooldown (hours)</label>
            <Input
              type="number"
              value={spinCfg.cooldownHours}
              onChange={e => setSpinCfg(p => ({ ...p, cooldownHours: Math.max(1, parseInt(e.target.value) || 24) }))}
              className="bg-surface-3 border-border mt-1" />
          </div>

          <div className="bg-surface-2 rounded-xl p-4">
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-semibold text-foreground">Reward Tiers</h3>
              <button onClick={addSpinReward} className="p-1 bg-gold/20 rounded text-gold"><Plus className="h-4 w-4" /></button>
            </div>
            <p className="text-[11px] text-muted-foreground mb-3">Higher weight = higher chance. Set amount=0 for "Try Again".</p>
            {spinCfg.rewards.map(r => (
              <div key={r.id} className="grid grid-cols-12 gap-2 mb-2 items-center">
                <Input value={r.label} onChange={e => updateSpinReward(r.id, { label: e.target.value })}
                  placeholder="Label" className="col-span-3 bg-surface-3 border-border text-xs h-9" />
                <Input type="number" value={r.amount} onChange={e => updateSpinReward(r.id, { amount: parseInt(e.target.value) || 0 })}
                  placeholder="৳" className="col-span-3 bg-surface-3 border-border text-xs h-9" />
                <Input type="number" value={r.weight} onChange={e => updateSpinReward(r.id, { weight: parseInt(e.target.value) || 0 })}
                  placeholder="weight" className="col-span-2 bg-surface-3 border-border text-xs h-9" />
                <select value={r.color} onChange={e => updateSpinReward(r.id, { color: e.target.value })}
                  className="col-span-3 bg-surface-3 border border-border rounded-lg text-xs text-foreground h-9 px-1">
                  <option value="gold">Gold</option>
                  <option value="neon-green">Green</option>
                  <option value="neon-violet">Violet</option>
                  <option value="neon-red">Red</option>
                </select>
                <button onClick={() => removeSpinReward(r.id)} className="col-span-1 text-neon-red flex justify-center">
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            ))}
          </div>

          <Button variant="gold" className="w-full" onClick={saveSpinCfg}>Save Spin Settings</Button>
        </div>
      )}

      {tab === 'users' && (
        <div className="space-y-4">
          <div className="relative">
            <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
            <Input value={searchPhone} onChange={e => setSearchPhone(e.target.value)} placeholder="Search by phone" className="pl-10 bg-surface-2 border-border" />
          </div>
          <div className="bg-surface-2 rounded-xl overflow-hidden">
            {filteredUsers.length === 0 ? <p className="p-4 text-sm text-muted-foreground">No users found</p> :
              filteredUsers.map((u: any) => (
                <div key={u.id} className="flex items-center justify-between p-3 border-b border-border last:border-0">
                  <div>
                    <p className="text-sm text-foreground">{u.phone}</p>
                    <p className="text-xs text-muted-foreground">Balance: ৳{u.balance || 0} • {u.isBlocked ? 'Blocked' : 'Active'}</p>
                  </div>
                  <Button variant={u.isBlocked ? 'green' : 'destructive'} size="sm" onClick={() => handleBlockToggle(u.id, u.isBlocked)}>
                    {u.isBlocked ? 'Unblock' : 'Block'}
                  </Button>
                </div>
              ))
            }
          </div>
        </div>
      )}

      {tab === 'payments' && (
        <div className="space-y-4">
          {(['bkash', 'nagad', 'rocket'] as const).map(method => (
            <div key={method} className="bg-surface-2 rounded-xl p-4">
              <div className="flex items-center justify-between mb-3">
                <h3 className="font-semibold text-foreground capitalize">{method}</h3>
                <button onClick={() => toggleMethodEnabled(method)} className={`w-12 h-6 rounded-full transition-colors ${paySettings[method].enabled ? 'bg-neon-green' : 'bg-surface-3'}`}>
                  <div className={`w-5 h-5 rounded-full bg-foreground transition-transform ${paySettings[method].enabled ? 'translate-x-6' : 'translate-x-0.5'}`} />
                </button>
              </div>

              {paySettings[method].numbers.map(num => (
                <div key={num.id} className="flex items-center gap-2 mb-2 p-2 bg-surface-3 rounded-lg">
                  <div className="flex-1 min-w-0">
                    <p className="text-sm text-foreground truncate">{num.number}</p>
                    <p className="text-xs text-muted-foreground">{num.label} • Limit: ৳{(num.limit ?? 0).toLocaleString()}</p>
                  </div>
                  <button onClick={() => toggleNumberActive(method, num.id)} className={`px-2 py-1 rounded text-xs font-semibold ${num.active ? 'bg-neon-green/20 text-neon-green' : 'bg-neon-red/20 text-neon-red'}`}>
                    {num.active ? 'Active' : 'Off'}
                  </button>
                  <button onClick={() => removeNumber(method, num.id)} className="p-1 text-neon-red">
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              ))}

              <div className="mt-2 space-y-2">
                <Input value={newNum[method]} onChange={e => setNewNum(p => ({ ...p, [method]: e.target.value }))} placeholder={`Add ${method} number`} className="bg-surface-3 border-border text-sm" />
                <div className="flex gap-2">
                  <select value={newLabel[method]} onChange={e => setNewLabel(p => ({ ...p, [method]: e.target.value as 'Agent' | 'Personal' }))}
                    className="flex-1 bg-surface-3 border border-border rounded-lg px-2 py-1.5 text-xs text-foreground">
                    <option value="Personal">Personal</option>
                    <option value="Agent">Agent</option>
                  </select>
                  <Input value={newLimit[method]} onChange={e => setNewLimit(p => ({ ...p, [method]: e.target.value }))} placeholder="Limit" className="flex-1 bg-surface-3 border-border text-xs" />
                  <button onClick={() => addNumber(method)} className="p-2 bg-gold/20 rounded-lg text-gold">
                    <Plus className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>
          ))}

          <div className="bg-surface-2 rounded-xl p-4">
            <h3 className="font-semibold text-foreground mb-2">Payment Instructions</h3>
            <textarea value={paySettings.instructions} onChange={e => setPaySettings(p => ({ ...p, instructions: e.target.value }))}
              className="w-full h-20 rounded-lg bg-surface-3 border border-border p-3 text-sm text-foreground resize-none focus:outline-none focus:ring-2 focus:ring-ring" />
          </div>

          <Button variant="gold" className="w-full" onClick={savePaySettings}>Save Payment Settings</Button>
        </div>
      )}

      {tab === 'announce' && (
        <div className="space-y-4">
          <div className="bg-surface-2 rounded-xl p-4">
            <h2 className="font-semibold text-foreground mb-3">Announcement Pop-up</h2>
            <div className="flex items-center justify-between mb-3">
              <p className="text-sm text-foreground">Enable announcement</p>
              <button onClick={() => setAnnouncementEnabled(!announcementEnabled)} className={`w-12 h-6 rounded-full transition-colors ${announcementEnabled ? 'bg-neon-green' : 'bg-surface-3'}`}>
                <div className={`w-5 h-5 rounded-full bg-foreground transition-transform ${announcementEnabled ? 'translate-x-6' : 'translate-x-0.5'}`} />
              </button>
            </div>
            <textarea value={announcementText} onChange={e => setAnnouncementText(e.target.value)} placeholder="Write your announcement message..."
              className="w-full h-28 rounded-lg bg-surface-3 border border-border p-3 text-sm text-foreground resize-none focus:outline-none focus:ring-2 focus:ring-ring" />
            <Button variant="gold" className="w-full mt-3" onClick={saveAnnouncementHandler}>Save Announcement</Button>
          </div>
          <div className="bg-surface-2 rounded-xl p-4">
            <h2 className="font-semibold text-foreground mb-3 flex items-center gap-2"><Link className="h-4 w-4" /> Support Link</h2>
            <Input value={supportLinkVal} onChange={e => setSupportLinkVal(e.target.value)} placeholder="https://t.me/YourBot" className="bg-surface-3 border-border mb-3" />
            <Button variant="gold" className="w-full" onClick={saveSupportLinkHandler}>Save Support Link</Button>
          </div>
        </div>
      )}

      {tab === 'fraud' && (
        <div className="space-y-4">
          <div className="bg-surface-2 rounded-xl p-4">
            <h2 className="font-semibold text-foreground mb-3 flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-neon-red" /> Suspicious Activity
            </h2>
            {suspiciousIPs.length === 0 ? (
              <p className="text-sm text-muted-foreground">No suspicious activity detected</p>
            ) : (
              suspiciousIPs.map(([ip, phones]) => (
                <div key={ip} className="p-3 bg-neon-red/10 rounded-lg mb-2 border border-neon-red/20">
                  <p className="text-xs text-neon-red font-semibold mb-1">⚠ Multiple accounts from IP: {ip}</p>
                  {phones.map((phone, i) => (
                    <p key={i} className="text-xs text-muted-foreground">• {phone}</p>
                  ))}
                </div>
              ))
            )}
          </div>
          <div className="bg-surface-2 rounded-xl p-4">
            <h2 className="font-semibold text-foreground mb-2">Total Registrations Logged</h2>
            <p className="text-2xl font-display font-bold text-gold">{registrationLogs.length}</p>
          </div>
        </div>
      )}

      {tab === 'settings' && (
        <div className="bg-surface-2 rounded-xl p-4">
          <h2 className="font-semibold text-foreground mb-3">Site Control</h2>
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-foreground">Maintenance Mode</p>
              <p className="text-xs text-muted-foreground">Lock the entire site for all users</p>
            </div>
            <button onClick={async () => {
              const newVal = !maintenance;
              setMaintenance(newVal);
              await updateAdminSettings({ maintenance: newVal });
              toast.success(maintenance ? 'Site is live' : 'Maintenance mode enabled');
            }} className={`w-12 h-6 rounded-full transition-colors ${maintenance ? 'bg-neon-red' : 'bg-surface-3'}`}>
              <div className={`w-5 h-5 rounded-full bg-foreground transition-transform ${maintenance ? 'translate-x-6' : 'translate-x-0.5'}`} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminPage;
