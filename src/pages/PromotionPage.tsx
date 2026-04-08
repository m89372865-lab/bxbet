import { useAuth } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/button';
import { Copy, Users, Gift, TrendingUp, Share2 } from 'lucide-react';
import { toast } from 'sonner';

const PromotionPage = () => {
  const { user } = useAuth();
  const referralLink = `https://bxbet.lovable.app/register?ref=${user?.inviteCode || ''}`;

  const copyLink = () => {
    navigator.clipboard.writeText(referralLink);
    toast.success('Referral link copied!');
  };

  return (
    <div className="pb-20 px-4 pt-4 max-w-lg mx-auto">
      <h1 className="font-display text-lg font-bold gradient-gold-text mb-4">Promotion</h1>

      {/* Invite Card */}
      <div className="gradient-gold rounded-xl p-5 mb-6 text-center">
        <Share2 className="h-8 w-8 mx-auto mb-2 text-primary-foreground" />
        <p className="text-xs text-primary-foreground/70 mb-1">Your Invite Code</p>
        <p className="font-display text-2xl font-bold text-primary-foreground mb-3">{user?.inviteCode || 'N/A'}</p>
        <div className="flex gap-2">
          <Button variant="default" className="flex-1 bg-background text-foreground hover:bg-background/90" onClick={copyLink}>
            <Copy className="h-4 w-4 mr-1" /> Copy Link
          </Button>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-3 gap-3 mb-6">
        {[
          { icon: Users, label: 'Total Invites', value: '0' },
          { icon: Gift, label: 'Active Users', value: '0' },
          { icon: TrendingUp, label: 'Commission', value: '৳0' },
        ].map((s, i) => (
          <div key={i} className="bg-surface-2 rounded-xl p-3 text-center">
            <s.icon className="h-5 w-5 mx-auto mb-1 text-gold" />
            <p className="font-display text-lg font-bold text-foreground">{s.value}</p>
            <p className="text-[10px] text-muted-foreground">{s.label}</p>
          </div>
        ))}
      </div>

      {/* MLM Levels */}
      <div className="space-y-3">
        <h2 className="font-display text-sm font-semibold text-gold">Commission Levels</h2>
        {[
          { level: 1, label: 'Direct Referrals', commission: '5%', count: 0 },
          { level: 2, label: 'Level 2 Referrals', commission: '2%', count: 0 },
          { level: 3, label: 'Level 3 Referrals', commission: '1%', count: 0 },
        ].map(l => (
          <div key={l.level} className="bg-surface-2 rounded-xl p-4 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-full gradient-gold flex items-center justify-center font-display font-bold text-sm text-primary-foreground">
                {l.level}
              </div>
              <div>
                <p className="text-sm font-semibold text-foreground">{l.label}</p>
                <p className="text-xs text-muted-foreground">Commission: {l.commission}</p>
              </div>
            </div>
            <span className="font-display text-lg font-bold text-foreground">{l.count}</span>
          </div>
        ))}
      </div>
    </div>
  );
};

export default PromotionPage;
