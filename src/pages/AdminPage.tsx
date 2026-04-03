import { useState, useEffect } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Shield, Users, Wallet, Gamepad2, Settings, ArrowLeft, Power, Check, X, Search } from 'lucide-react';
import { toast } from 'sonner';

type AdminTab = 'predictions' | 'finance' | 'users' | 'payments' | 'settings';

const AdminPage = () => {
  const { isAdmin } = useAuth();
  const navigate = useNavigate();
  const [tab, setTab] = useState<AdminTab>('predictions');
  const [manualNumber, setManualNumber] = useState('');
  const [autoProfit, setAutoProfit] = useState(false);
  const [searchPhone, setSearchPhone] = useState('');
  const [maintenance, setMaintenance] = useState(false);

  // Payment settings
  const [bkashNum, setBkashNum] = useState('');
  const [nagadNum, setNagadNum] = useState('');
  const [rocketNum, setRocketNum] = useState('');
  const [bkashEnabled, setBkashEnabled] = useState(true);
  const [nagadEnabled, setNagadEnabled] = useState(true);
  const [rocketEnabled, setRocketEnabled] = useState(true);

  useEffect(() => {
    if (!isAdmin) { navigate('/'); return; }
    const settings = JSON.parse(localStorage.getItem('bxbet_payment_settings') || '{}');
    if (settings.bkash) { setBkashNum(settings.bkash.number); setBkashEnabled(settings.bkash.enabled); }
    if (settings.nagad) { setNagadNum(settings.nagad.number); setNagadEnabled(settings.nagad.enabled); }
    if (settings.rocket) { setRocketNum(settings.rocket.number); setRocketEnabled(settings.rocket.enabled); }
  }, [isAdmin, navigate]);

  const savePaymentSettings = () => {
    const settings = {
      bkash: { number: bkashNum, enabled: bkashEnabled },
      nagad: { number: nagadNum, enabled: nagadEnabled },
      rocket: { number: rocketNum, enabled: rocketEnabled },
    };
    localStorage.setItem('bxbet_payment_settings', JSON.stringify(settings));
    toast.success('Payment settings saved!');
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
      if (type === 'recharge') {
        // Update user balance
        const users = JSON.parse(localStorage.getItem('bxbet_users') || '[]');
        // Simple approach - in production would use proper user lookup
      }
      toast.success('Approved!');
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

  const tabs: { id: AdminTab; icon: any; label: string }[] = [
    { id: 'predictions', icon: Gamepad2, label: 'Predict' },
    { id: 'finance', icon: Wallet, label: 'Finance' },
    { id: 'users', icon: Users, label: 'Users' },
    { id: 'payments', icon: Settings, label: 'Payment' },
    { id: 'settings', icon: Power, label: 'Site' },
  ];

  return (
    <div className="min-h-screen px-4 pt-4 pb-6 max-w-lg mx-auto">
      {/* Header */}
      <div className="flex items-center gap-3 mb-4">
        <button onClick={() => navigate('/')} className="text-muted-foreground"><ArrowLeft className="h-5 w-5" /></button>
        <Shield className="h-5 w-5 text-gold" />
        <h1 className="font-display text-lg font-bold gradient-gold-text">BX BET Central</h1>
      </div>

      {/* Tab Bar */}
      <div className="flex gap-1 mb-4 overflow-x-auto">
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
              <Button variant="gold" onClick={() => { toast.success(`Next result set to: ${manualNumber}`); }}>Set</Button>
            </div>
          </div>
          <div className="bg-surface-2 rounded-xl p-4">
            <h2 className="font-semibold text-foreground mb-3">Auto-Profit Mode</h2>
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-foreground">Auto-select lowest payout</p>
                <p className="text-xs text-muted-foreground">Algorithm picks result to minimize payouts</p>
              </div>
              <button onClick={() => { setAutoProfit(!autoProfit); toast.success(autoProfit ? 'Auto-profit disabled' : 'Auto-profit enabled'); }} className={`w-12 h-6 rounded-full transition-colors ${autoProfit ? 'bg-neon-green' : 'bg-surface-3'}`}>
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
                    <p className="text-xs text-muted-foreground">TrxID: {t.trxId}</p>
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
                    const users = JSON.parse(localStorage.getItem('bxbet_users') || '[]');
                    const idx = users.findIndex((usr: any) => usr.id === u.id);
                    if (idx >= 0) { users[idx].isBlocked = !users[idx].isBlocked; localStorage.setItem('bxbet_users', JSON.stringify(users)); toast.success(users[idx].isBlocked ? 'User blocked' : 'User unblocked'); }
                  }}>
                    {u.isBlocked ? 'Unblock' : 'Block'}
                  </Button>
                </div>
              ))
            }
          </div>
        </div>
      )}

      {/* Payment Settings */}
      {tab === 'payments' && (
        <div className="space-y-4">
          {[
            { label: 'Bkash', value: bkashNum, set: setBkashNum, enabled: bkashEnabled, toggle: () => setBkashEnabled(!bkashEnabled) },
            { label: 'Nagad', value: nagadNum, set: setNagadNum, enabled: nagadEnabled, toggle: () => setNagadEnabled(!nagadEnabled) },
            { label: 'Rocket', value: rocketNum, set: setRocketNum, enabled: rocketEnabled, toggle: () => setRocketEnabled(!rocketEnabled) },
          ].map(pm => (
            <div key={pm.label} className="bg-surface-2 rounded-xl p-4">
              <div className="flex items-center justify-between mb-2">
                <h3 className="font-semibold text-foreground">{pm.label}</h3>
                <button onClick={pm.toggle} className={`w-12 h-6 rounded-full transition-colors ${pm.enabled ? 'bg-neon-green' : 'bg-surface-3'}`}>
                  <div className={`w-5 h-5 rounded-full bg-foreground transition-transform ${pm.enabled ? 'translate-x-6' : 'translate-x-0.5'}`} />
                </button>
              </div>
              <Input value={pm.value} onChange={e => pm.set(e.target.value)} placeholder={`${pm.label} Number`} className="bg-surface-3 border-border" />
            </div>
          ))}
          <Button variant="gold" className="w-full" onClick={savePaymentSettings}>Save Payment Settings</Button>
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
