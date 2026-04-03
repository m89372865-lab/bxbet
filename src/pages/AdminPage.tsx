import { useState, useEffect } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Shield, Users, Wallet, Gamepad2, Settings, ArrowLeft, Power, Check, X, Search, Megaphone, AlertTriangle, Link } from 'lucide-react';
import { toast } from 'sonner';

type AdminTab = 'predictions' | 'finance' | 'users' | 'payments' | 'settings' | 'announce' | 'fraud';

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

  // Announcement
  const [announcementText, setAnnouncementText] = useState('');
  const [announcementEnabled, setAnnouncementEnabled] = useState(false);

  // Support link
  const [supportLink, setSupportLink] = useState('');

  useEffect(() => {
    if (!isAdmin) { navigate('/'); return; }
    const settings = JSON.parse(localStorage.getItem('bxbet_payment_settings') || '{}');
    if (settings.bkash) { setBkashNum(settings.bkash.number); setBkashEnabled(settings.bkash.enabled); }
    if (settings.nagad) { setNagadNum(settings.nagad.number); setNagadEnabled(settings.nagad.enabled); }
    if (settings.rocket) { setRocketNum(settings.rocket.number); setRocketEnabled(settings.rocket.enabled); }

    const autoP = localStorage.getItem('bxbet_auto_profit') === 'true';
    setAutoProfit(autoP);

    const announcement = JSON.parse(localStorage.getItem('bxbet_announcement') || '{}');
    if (announcement.message) setAnnouncementText(announcement.message);
    if (announcement.enabled) setAnnouncementEnabled(announcement.enabled);

    const link = localStorage.getItem('bxbet_support_link') || '';
    setSupportLink(link);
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

  // Anti-fraud: detect duplicate IPs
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
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-foreground">Auto-select lowest payout</p>
                <p className="text-xs text-muted-foreground">Algorithm picks result to minimize payouts</p>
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
