import { useEffect, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/button';
import { 
  Copy, Users, Gift, TrendingUp, Share2, 
  Wallet, Award, CheckCircle2, ShieldCheck, Zap 
} from 'lucide-react';
import { toast } from 'sonner';
import { getUserProfile } from '@/lib/firebaseService';

const PromotionPage = () => {
  const { user, firebaseUser } = useAuth();
  const [stats, setStats] = useState({
    totalInvites: 0,
    activeUsers: 0,
    totalCommission: 0,
    recentEarnings: []
  });

  useEffect(() => {
    if (firebaseUser) {
      getUserProfile(firebaseUser.uid).then(profile => {
        if (profile?.referralStats) {
          setStats(prev => ({ ...prev, ...profile.referralStats }));
        }
      });
    }
  }, [firebaseUser]);

  const copyInviteCode = () => {
    if (user?.inviteCode) {
      navigator.clipboard.writeText(user.inviteCode);
      toast.success('Invite Code copied to clipboard!');
    }
  };

  return (
    <div className="pb-24 px-4 pt-6 max-w-lg mx-auto bg-background min-h-screen">
      {/* Header Section */}
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-2">
          <div className="bg-gold/20 p-2 rounded-lg">
            <Award className="h-6 w-6 text-gold" />
          </div>
          <div>
            <h1 className="font-display text-xl font-bold text-foreground">Partner Program</h1>
            <p className="text-[10px] text-gold font-bold uppercase tracking-widest animate-pulse">Up to 40% Commission</p>
          </div>
        </div>
        <div className="bg-surface-2 border border-gold/30 rounded-full px-4 py-1 flex items-center gap-2 shadow-sm">
            <Wallet className="h-3 w-3 text-gold" />
            <span className="text-xs font-bold text-gold">৳{user?.balance?.toFixed(2) || '0.00'}</span>
        </div>
      </div>

      {/* Hero Invitation Card */}
      <div className="relative overflow-hidden bg-gradient-to-br from-surface-2 to-background border border-gold/20 rounded-3xl p-6 mb-8 shadow-2xl shadow-gold/10">
        <div className="absolute -top-10 -right-10 w-40 h-40 bg-gold/5 rounded-full blur-3xl" />
        
        <div className="relative z-10">
            <div className="flex justify-between items-start mb-6">
                <div>
                    <p className="text-xs text-muted-foreground font-medium mb-1">YOUR REFERRAL CODE</p>
                    <h2 className="font-display text-4xl font-black text-gold tracking-tighter">
                        {user?.inviteCode || '------'}
                    </h2>
                </div>
                <div className="bg-gold text-black text-[10px] font-black px-3 py-1 rounded-full shadow-lg">
                    40% ACTIVE
                </div>
            </div>
            
            <Button 
                variant="gold" 
                className="w-full h-14 rounded-2xl font-bold gap-3 text-lg hover:scale-[1.02] active:scale-95 transition-all shadow-xl shadow-gold/20" 
                onClick={copyInviteCode}
            >
                <Copy className="h-5 w-5" /> COPY INVITE CODE
            </Button>
            
            <div className="flex items-center gap-2 mt-4 justify-center">
                <ShieldCheck className="h-3 w-3 text-neon-green" />
                <p className="text-[10px] text-muted-foreground font-medium">Verified Affiliate Partner Program</p>
            </div>
        </div>
      </div>

      {/* High-Impact Stats */}
      <div className="grid grid-cols-3 gap-3 mb-8">
        {[
          { icon: Users, label: 'Total Team', value: stats.totalInvites, color: 'text-blue-400' },
          { icon: Zap, label: 'Depositors', value: stats.activeUsers, color: 'text-neon-green' },
          { icon: TrendingUp, label: 'Total Profit', value: `৳${stats.totalCommission}`, color: 'text-gold' },
        ].map((s, i) => (
          <div key={i} className="bg-surface-1 border border-border/40 rounded-2xl p-4 text-center">
            <s.icon className={`h-5 w-5 mx-auto mb-2 ${s.color}`} />
            <p className="font-display text-xl font-bold text-foreground mb-0.5">{s.value}</p>
            <p className="text-[9px] text-muted-foreground font-bold uppercase">{s.label}</p>
          </div>
        ))}
      </div>

      {/* How It Works Section - NEW FEATURE */}
      <div className="mb-8">
        <h3 className="font-display text-sm font-bold text-gold mb-4 flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4" /> EARNING GUIDE
        </h3>
        <div className="space-y-3">
            {[
                { step: "01", title: "Invite Friends", desc: "Share your code with friends and family." },
                { step: "02", title: "They Deposit", desc: "When they deposit ৳100 or more in their account." },
                { step: "03", title: "Get 40% Bonus", desc: "Instantly receive commission in your wallet!" },
            ].map((item, idx) => (
                <div key={idx} className="flex gap-4 p-4 bg-surface-2/50 border border-border/30 rounded-2xl">
                    <span className="font-display text-2xl font-black text-gold/20">{item.step}</span>
                    <div>
                        <p className="text-sm font-bold text-foreground">{item.title}</p>
                        <p className="text-xs text-muted-foreground">{item.desc}</p>
                    </div>
                </div>
            ))}
        </div>
      </div>

      {/* Promotion Rules / Benefits - NEW FEATURE */}
      <div className="bg-gradient-to-r from-neon-green/10 to-transparent border-l-4 border-neon-green rounded-r-2xl p-5 mb-8">
        <div className="flex items-center gap-3 mb-2">
            <Gift className="h-5 w-5 text-neon-green" />
            <h4 className="font-bold text-sm text-foreground">Direct Deposit Benefit</h4>
        </div>
        <p className="text-xs text-muted-foreground leading-relaxed">
            আপনার রেফারেল কোড ব্যবহার করে কেউ একাউন্ট খুলে যতবার ডিপোজিট করবে, আপনি ততবার **৪০% পর্যন্ত** কমিশন পাবেন। কোনো লিমিট নেই, যত বেশি রেফার, তত বেশি ইনকাম!
        </p>
      </div>

      {/* Footer Info */}
      <p className="text-[10px] text-center text-muted-foreground opacity-50 px-8">
        Terms & Conditions apply. Commission rates are subject to platform policy changes.
      </p>
    </div>
  );
};

export default PromotionPage;
      
