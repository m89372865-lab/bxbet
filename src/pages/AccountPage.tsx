import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { User, Phone, Wallet, LogOut, Gift, Shield, ChevronRight } from 'lucide-react';
import { toast } from 'sonner';

const AccountPage = () => {
  const { user, logout, unlockAdmin } = useAuth();
  const navigate = useNavigate();
  const [promoCode, setPromoCode] = useState('');

  const handleRedeem = () => {
    if (unlockAdmin(promoCode)) {
      toast.success('Admin access granted');
      navigate('/admin');
    } else {
      toast.error('Invalid promo code');
    }
    setPromoCode('');
  };

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <div className="pb-20 px-4 pt-4 max-w-lg mx-auto">
      {/* Profile */}
      <div className="bg-surface-2 rounded-xl p-5 mb-6 flex items-center gap-4">
        <div className="w-14 h-14 rounded-full gradient-gold flex items-center justify-center">
          <User className="h-7 w-7 text-primary-foreground" />
        </div>
        <div className="flex-1">
          <p className="font-semibold text-foreground">{user?.phone || 'Guest'}</p>
          <p className="text-xs text-muted-foreground">ID: {user?.id?.slice(0, 8) || '---'}</p>
        </div>
        <div className="text-right">
          <p className="text-xs text-muted-foreground">Balance</p>
          <p className="font-display font-bold text-gold">৳{user?.balance?.toFixed(2) || '0.00'}</p>
        </div>
      </div>

      {/* Menu Items */}
      <div className="bg-surface-2 rounded-xl overflow-hidden mb-6">
        {[
          { icon: Wallet, label: 'Wallet', action: () => navigate('/wallet') },
          { icon: Gift, label: 'Promotion', action: () => navigate('/promotion') },
          { icon: Phone, label: 'Contact Support', action: () => toast.info('Coming soon') },
        ].map((item, i) => (
          <button key={i} onClick={item.action} className="w-full flex items-center gap-3 p-4 border-b border-border last:border-0 hover:bg-surface-3 transition-colors">
            <item.icon className="h-5 w-5 text-gold" />
            <span className="flex-1 text-left text-sm text-foreground">{item.label}</span>
            <ChevronRight className="h-4 w-4 text-muted-foreground" />
          </button>
        ))}
      </div>

      {/* Promo Code */}
      <div className="bg-surface-2 rounded-xl p-4 mb-6">
        <p className="text-sm font-semibold text-foreground mb-2 flex items-center gap-2">
          <Shield className="h-4 w-4 text-gold" /> Redeem Promo Code
        </p>
        <div className="flex gap-2">
          <Input value={promoCode} onChange={e => setPromoCode(e.target.value)} placeholder="Enter code" className="bg-surface-3 border-border" />
          <Button variant="gold" onClick={handleRedeem}>Redeem</Button>
        </div>
      </div>

      <Button variant="destructive" className="w-full" onClick={handleLogout}>
        <LogOut className="h-4 w-4 mr-2" /> Logout
      </Button>
    </div>
  );
};

export default AccountPage;
