import { useState, useEffect } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Shield, Users, Wallet, Gamepad2, Settings, ArrowLeft, Power, Check, X, Search, Megaphone, AlertTriangle, Link, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';

type AdminTab = 'predictions' | 'finance' | 'users' | 'payments' | 'settings' | 'announce' | 'fraud';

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
  const { isAdmin, updateBalance: updateUserBalance } = useAuth();
  const navigate = useNavigate();
  const [tab, setTab] = useState<AdminTab>('predictions');
  const [manualNumber, setManualNumber] = useState('');
  const [autoProfit, setAutoProfit] = useState(false);
  const [searchPhone, setSearchPhone] = useState('');
  const [maintenance, setMaintenance] = useState(false);

  // Payment settings v2
  const [paySettings, setPaySettings] = useState<PaymentSettingsV2>(defaultPaymentSettings);
  const [newNum, setNewNum] = useState<Record<string, string>>({ bkash: '', nagad: '', rocket: '' });
  const [newLabel, setNewLabel] = useState<Record<string, 'Agent' | 'Personal'>>({ bkash: 'Personal', nagad: 'Personal', rocket: 'Personal' });
  const [newLimit, setNewLimit] = useState<Record<string, string>>({ bkash: '25000', nagad: '25000', rocket: '25000' });

  // Announcement
  const [announcementText, setAnnouncementText] = useState('');
  const [announcementEnabled, setAnnouncementEnabled] = useState(false);
  const [supportLink, setSupportLink] = useState('');

  useEffect(() => {
    if (!isAdmin) { navigate('/'); return; }
    // Load payment settings v2
    const saved = localStorage.getItem('bxbet_payment_settings_v2');
    if (saved) {
      setPaySettings(JSON.parse(saved));
    } else {
      // Migrate from v1
      const v1 = JSON.parse(localStorage.getItem('bxbet_payment_settings') || '{}');
      const migrated = { ...defaultPaymentSettings };
      (['bkash', 'nagad', 'rocket'] as const).forEach(m => {
        if (v1[m]?.number) {
          migrated[m].numbers = [{ id: crypto.randomUUID(), number: v1[m].number, label: 'Personal', active: true, limit: 25000 }];
          migrated[m].enabled = v1[m].enabled ?? true;
        }
      });
      setPaySettings(migrated);
    }

    setAutoProfit(localStorage.getItem('bxbet_auto_profit') === 'true');
    const announcement = JSON.parse(localStorage.getItem('bxbet_announcement') || '{}');
    if (announcement.message) setAnnouncementText(announcement.message);
    if (announcement.enabled) setAnnouncementEnabled(announcement.enabled);
    setSupportLink(localStorage.getItem('bxbet_support_link') || '');
  }, [isAdmin, navigate]);

  const savePaySettings = () => {
    localStorage.setItem('bxbet_payment_settings_v2', JSON.stringify(paySettings));
    toast.success('Payment settings saved!');
  };

  const addNumber = (method: 'bkash' | 'nagad' | 'rocket') => {
    if (!newNum[method].trim()) { toast.error('Enter a number'); return; }
    const entry: PaymentNumber = {
      id: crypto.randomUUID(),
      number: newNum[method],
      label: newLabel[method],
      active: true,
      limit: parseInt(newLimit[method]) || 25000,
    };
    setPaySettings(prev => ({
      ...prev,
      [method]: { ...prev[method], numbers: [...prev[method].numbers, entry] },
    }));
    setNewNum(prev => ({ ...prev, [method]: '' }));
  };

  const removeNumber = (method: 'bkash' | 'nagad' | 'rocket', id: string) => {
    setPaySettings(prev => ({
      ...prev,
      [method]: { ...prev[method], numbers: prev[method].numbers.filter(n => n.id !== id) },
    }));
  };

  const toggleNumberActive = (method: 'bkash' | 'nagad' | 'rocket', id: string) => {
    setPaySettings(prev => ({
      ...prev,
      [method]: {
        ...prev[method],
        numbers: prev[method].numbers.map(n => n.id === id ? { ...n, active: !n.active } : n),
      },
    }));
  };

  const toggleMethodEnabled = (method: 'bkash' | 'nagad' | 'rocket') => {
    setPaySettings(prev => ({
      ...prev,
      [method]: { ...prev[method], enabled: !prev[method].enabled },
    }));
  };

  const setManualResult = () => {
    const num = parseInt(manualNumber);
    if (isNaN(num) || num < 0 || num > 9) { toast.error('Enter a number 0-9'); return; }
    localStorage.setItem('bxbet_manual_result', String(num));
    toast.success(`Next result set to: ${num}`);
    setManualNumber('');
  };

  const toggleAutoProfit = () => {
    const newVal = !autoProfit;
    setAutoProfit(newVal);
    localStorage.setItem('bxbet_auto_profit', String(newVal));
    toast.success(newVal ? 'Auto-profit enabled' : 'Auto-profit disabled');
  };

  const saveAnnouncement = () => {
    localStorage.setItem('bxbet_announcement', JSON.stringify({ message: announcementText, enabled: announcementEnabled }));
    toast.success('Announcement saved!');
  };

  const saveSupportLink = () => {
    localStorage.setItem('bxbet_support_link', supportLink);
    toast.success('Support link saved!');
  };

  const transactions = JSON.parse(localStorage.getItem('bxbet_transactions') || '[]');
  const pendingDeposits = transactions.filter((t: any) => t.type === 'recharge' && t.status === 'pending');
  const pendingWithdrawals = transactions.filter((t: any) => t.type === 'withdraw' && t.status === 'pending');

  const handleApprove = (id: string, type: string) => {
    const txns = JSON.parse(localStorage.getItem('bxbet_transactions') || '[]');
    const idx = txns.findIndex((t: any) => t.id === id);
    if (idx >= 0) {
      txns[idx].status = 'approved';
      localStorage.setItem('bxbet_transactions', JSON.stringify(txns));

      // Auto-credit balance for deposits
      if (type === 'recharge') {
        const allUsers = JSON.parse(localStorage.getItem('bxbet_users') || '[]');
        const userIdx = allUsers.findIndex((u: any) => u.id === txns[idx].userId);
        if (userIdx >= 0) {
          allUsers[userIdx].balance = (allUsers[userIdx].balance || 0) + txns[idx].amount;
          localStorage.setItem('bxbet_users', JSON.stringify(allUsers));
        }
        // If current logged-in user's deposit, update context balance too
        const currentUser = JSON.parse(localStorage.getItem('bxbet_user') || '{}');
        if (currentUser.id === txns[idx].userId) {
          updateUserBalance(txns[idx].amount);
        }
      }

      toast.success(`${type === 'recharge' ? 'Deposit approved & balance credited!' : 'Withdrawal approved!'}`);
    }
  };

  const handleReject = (id: string) => {
    const txns = JSON.parse(localStorage.getItem('bxbet_transactions') || '[]');
    const idx = txns.findIndex((t: any) => t.id === id);
    if (idx >= 0) {
      txns[idx].status = 'rejected';
      localStorage.setItem('bxbet_transactions', JSON.stringify(txns));
      toast.success('Rejected');
    }
  };

  const users = JSON.parse(localStorage.getItem('bxbet_users') || '[]');
  const filteredUsers = searchPhone ? users.filter((u: any) => u.phone.includes(searchPhone)) : users;

  const registrationLogs: { phone: string; ip: string; timestamp: number }[] = JSON.parse(localStorage.getItem('bxbet_registration_logs') || '[]');
  const ipMap: Record<string, string[]> = {};
  registrationLogs.forEach(log => {
    if (!ipMap[log.ip]) ipMap[log.ip] = [];
    ipMap[log.ip].push(log.phone);
  });
  const suspiciousIPs = Object.entries(ipMap).filter(([, phones]) => phones.length > 1);

  const tabs: { id: AdminTab; icon: any; label: string }[] = [
    { id: 'predictions', icon: Gamepad2, label: 'Predict' },
    { id: 'finance', icon: Wallet, label: 'Finance' },
    { id: 'users', icon: Users, label: 'Users' },
    { id: 'payments', icon: Settings, label: 'Payment' },
    { id: 'announce', icon: Megaphone, label: 'Notice' },
    { id: 'fraud', icon: AlertTriangle, label: 'Fraud' },
    { id: 'settings', icon: Power, label: 'Site' },
  ];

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

      {/* Prediction Management */}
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

      {/* Finance */}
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
                    <button onClick={() => handleApprove(t.id, 'recharge')} className="p-1 bg-neon-green/20 rounded"><Check className="h-4 w-4 text-neon-green" /></button>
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
                    <button onClick={() => handleApprove(t.id, 'withdraw')} className="p-1 bg-neon-green/20 rounded"><Check className="h-4 w-4 text-neon-green" /></button>
                    <button onClick={() => handleReject(t.id)} className="p-1 bg-neon-red/20 rounded"><X className="h-4 w-4 text-neon-red" /></button>
                  </div>
                </div>
              ))
            }
          </div>
        </div>
      )}

      {/* Users */}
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
                    <p className="text-xs text-muted-foreground">Balance: ৳{u.balance} • {u.isBlocked ? 'Blocked' : 'Active'}</p>
                  </div>
                  <Button variant={u.isBlocked ? 'green' : 'destructive'} size="sm" onClick={() => {
                    const allUsers = JSON.parse(localStorage.getItem('bxbet_users') || '[]');
                    const idx = allUsers.findIndex((usr: any) => usr.id === u.id);
                    if (idx >= 0) { allUsers[idx].isBlocked = !allUsers[idx].isBlocked; localStorage.setItem('bxbet_users', JSON.stringify(allUsers)); toast.success(allUsers[idx].isBlocked ? 'User blocked' : 'User unblocked'); }
                  }}>
                    {u.isBlocked ? 'Unblock' : 'Block'}
                  </Button>
                </div>
              ))
            }
          </div>
        </div>
      )}

      {/* Payment Settings V2 */}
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

              {/* Existing numbers */}
              {paySettings[method].numbers.map(num => (
                <div key={num.id} className="flex items-center gap-2 mb-2 p-2 bg-surface-3 rounded-lg">
                  <div className="flex-1 min-w-0">
                    <p className="text-sm text-foreground truncate">{num.number}</p>
                    <p className="text-xs text-muted-foreground">{num.label} • Limit: ৳{num.limit.toLocaleString()}</p>
                  </div>
                  <button onClick={() => toggleNumberActive(method, num.id)} className={`px-2 py-1 rounded text-xs font-semibold ${num.active ? 'bg-neon-green/20 text-neon-green' : 'bg-neon-red/20 text-neon-red'}`}>
                    {num.active ? 'Active' : 'Off'}
                  </button>
                  <button onClick={() => removeNumber(method, num.id)} className="p-1 text-neon-red">
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              ))}

              {/* Add new number */}
              <div className="mt-2 space-y-2">
                <Input value={newNum[method]} onChange={e => setNewNum(p => ({ ...p, [method]: e.target.value }))} placeholder={`Add ${method} number`} className="bg-surface-3 border-border text-sm" />
                <div className="flex gap-2">
                  <select
                    value={newLabel[method]}
                    onChange={e => setNewLabel(p => ({ ...p, [method]: e.target.value as 'Agent' | 'Personal' }))}
                    className="flex-1 bg-surface-3 border border-border rounded-lg px-2 py-1.5 text-xs text-foreground"
                  >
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

          {/* Instructions */}
          <div className="bg-surface-2 rounded-xl p-4">
            <h3 className="font-semibold text-foreground mb-2">Payment Instructions</h3>
            <textarea
              value={paySettings.instructions}
              onChange={e => setPaySettings(p => ({ ...p, instructions: e.target.value }))}
              className="w-full h-20 rounded-lg bg-surface-3 border border-border p-3 text-sm text-foreground resize-none focus:outline-none focus:ring-2 focus:ring-ring"
            />
          </div>

          <Button variant="gold" className="w-full" onClick={savePaySettings}>Save Payment Settings</Button>
        </div>
      )}

      {/* Announcement */}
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
            <textarea
              value={announcementText}
              onChange={e => setAnnouncementText(e.target.value)}
              placeholder="Write your announcement message..."
              className="w-full h-28 rounded-lg bg-surface-3 border border-border p-3 text-sm text-foreground resize-none focus:outline-none focus:ring-2 focus:ring-ring"
            />
            <Button variant="gold" className="w-full mt-3" onClick={saveAnnouncement}>Save Announcement</Button>
          </div>
          <div className="bg-surface-2 rounded-xl p-4">
            <h2 className="font-semibold text-foreground mb-3 flex items-center gap-2"><Link className="h-4 w-4" /> Support Link</h2>
            <Input value={supportLink} onChange={e => setSupportLink(e.target.value)} placeholder="https://t.me/YourBot" className="bg-surface-3 border-border mb-3" />
            <Button variant="gold" className="w-full" onClick={saveSupportLink}>Save Support Link</Button>
          </div>
        </div>
      )}

      {/* Anti-Fraud */}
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

      {/* Site Settings */}
      {tab === 'settings' && (
        <div className="bg-surface-2 rounded-xl p-4">
          <h2 className="font-semibold text-foreground mb-3">Site Control</h2>
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-foreground">Maintenance Mode</p>
              <p className="text-xs text-muted-foreground">Lock the entire site for all users</p>
            </div>
            <button onClick={() => { setMaintenance(!maintenance); toast.success(maintenance ? 'Site is live' : 'Maintenance mode enabled'); }} className={`w-12 h-6 rounded-full transition-colors ${maintenance ? 'bg-neon-red' : 'bg-surface-3'}`}>
              <div className={`w-5 h-5 rounded-full bg-foreground transition-transform ${maintenance ? 'translate-x-6' : 'translate-x-0.5'}`} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminPage;
