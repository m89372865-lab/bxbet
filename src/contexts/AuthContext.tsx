import { useEffect, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/button';
import { 
  Copy, Users, Gift, TrendingUp, 
  Wallet, Award, CheckCircle2, ShieldCheck, Zap, History 
} from 'lucide-react';
import { toast } from 'sonner';
import { getUserProfile } from '@/lib/firebaseService';

const PromotionPage = () => {
  const { user, firebaseUser } = useAuth();
  const [stats, setStats] = useState({
    totalInvites: 0,
    activeUsers: 0,
    totalCommission: 0,
  });

  // ডাটাবেস থেকে রিয়েল-টাইম স্ট্যাটাস লোড করা
  useEffect(() => {
    if (firebaseUser) {
      getUserProfile(firebaseUser.uid).then(profile => {
        if (profile?.referralStats) {
          setStats(profile.referralStats);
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
      {/* Header - ব্যালেন্স সহ */}
      <div className="flex items-center justify-between mb-8">
        <div className="flex items-center gap-2">
          <div className="bg-gold/20 p-2 rounded-xl">
            <Award className="h-6 w-6 text-gold" />
          </div>
          <div>
            <h1 className="font-display text-xl font-bold text-foreground">Affiliate Center</h1>
            <p className="text-[10px] text-gold font-bold uppercase tracking-widest">30% Instant Commission</p>
          </div>
        </div>
        <div className="bg-surface-2 border border-gold/30 rounded-full px-4 py-1.5 flex items-center gap-2 shadow-inner">
            <Wallet className="h-3.5 w-3.5 text-gold" />
            <span className="text-xs font-bold text-gold">৳{user?.balance?.toFixed(2) || '0.00'}</span>
        </div>
      </div>

      {/* Main Invitation Card - শুধু ইনভাইট কোড */}
      <div className="relative overflow-hidden bg-gradient-to-br from-surface-2 to-background border border-gold/20 rounded-[2.5rem] p-8 mb-8 shadow-2xl">
        <div className="absolute top-0 right-0 p-6 opacity-5">
            <Zap className="h-32 w-32 text-gold" />
        </div>
        
        <div className="relative z-10 text-center">
            <p className="text-[10px] text-muted-foreground font-bold mb-3 tracking-[0.2em] uppercase">Your Exclusive Invite Code</p>
            <div className="bg-background/40 backdrop-blur-md border border-white/5 rounded-2xl py-6 px-4 mb-6">
                <h2 className="font-display text-5xl font-black text-gold tracking-tighter">
                    {user?.inviteCode || [span_0](start_span)'------'}[span_0](end_span)
                </h2>
            </div>
            
            <Button 
                variant="gold" 
                className="w-full h-14 rounded-2xl font-bold gap-3 text-lg shadow-xl shadow-gold/20 hover:scale-[1.01] active:scale-95 transition-all" 
                onClick={copyInviteCode}
            >
                <Copy className="h-5 w-5" /> COPY INVITE CODE
            </Button>
            
            <div className="flex items-center justify-center gap-2 mt-4">
                <ShieldCheck className="h-3 w-3 text-neon-green" />
                <p className="text-[10px] text-muted-foreground font-medium italic">Referral partner verified</p>
            </div>
        </div>
      </div>

      {/* Real-time Stats Grid */}
      <div className="grid grid-cols-3 gap-3 mb-8">
        {[
          [span_1](start_span){ icon: Users, label: 'Total Team', value: stats.totalInvites },[span_1](end_span)
          [span_2](start_span){ icon: Zap, label: 'Active Refs', value: stats.activeUsers },[span_2](end_span)
          [span_3](start_span){ icon: TrendingUp, label: 'Earned', value: `৳${stats.totalCommission}` },[span_3](end_span)
        ].map((s, i) => (
          <div key={i} className="bg-surface-1 border border-border/40 rounded-2xl p-4 text-center hover:border-gold/30 transition-colors">
            <div className="w-10 h-10 bg-gold/5 rounded-full flex items-center justify-center mx-auto mb-2">
                <s.icon className="h-5 w-5 text-gold" />
            </div>
            <p className="font-display text-lg font-bold text-foreground mb-0.5">{s.value}</p>
            [span_4](start_span)<p className="text-[9px] text-muted-foreground font-bold uppercase tracking-tight">{s.label}</p>[span_4](end_span)
          </div>
        ))}
      </div>

      {/* How It Works - নতুন ফিচার */}
      <div className="mb-8 bg-surface-2/30 rounded-3xl p-6 border border-border/20">
        <h3 className="font-display text-sm font-bold text-gold mb-5 flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4" /> EARNING STEPS
        </h3>
        <div className="space-y-6">
            {[
                { step: "01", title: "Share Code", desc: "আপনার ইনভাইট কোড বন্ধুদের সাথে শেয়ার করুন।" },
                { step: "02", title: "They Deposit", desc: "তারা একাউন্ট খুলে যেকোনো অংক ডিপোজিট করলেই হবে।" },
                { step: "03", title: "Get 30% Cash", desc: "ডিপোজিটের ৩০% টাকা সরাসরি আপনার ব্যালেন্সে যোগ হবে।" },
            ].map((item, idx) => (
                <div key={idx} className="flex gap-4 items-start">
                    <span className="font-display text-xl font-black text-gold/20 leading-none">{item.step}</span>
                    <div>
                        <p className="text-sm font-bold text-foreground leading-tight mb-1">{item.title}</p>
                        <p className="text-xs text-muted-foreground leading-snug">{item.desc}</p>
                    </div>
                </div>
            ))}
        </div>
      </div>

      {/* Recent History Placeholder - নতুন ফিচার */}
      <div className="mb-8">
        <div className="flex items-center justify-between mb-4">
            <h3 className="font-display text-sm font-bold text-gold flex items-center gap-2">
                <History className="h-4 w-4" /> RECENT COMMISSIONS
            </h3>
            <span className="text-[10px] text-muted-foreground">View All</span>
        </div>
        <div className="bg-surface-2 border border-border/20 rounded-2xl p-8 text-center">
            <p className="text-xs text-muted-foreground italic">কোনো রিসেন্ট কমিশন হিস্ট্রি পাওয়া যায়নি</p>
        </div>
      </div>

      {/* Bonus Rule Banner */}
      <div className="bg-gradient-to-r from-neon-green/10 to-transparent border-l-4 border-neon-green rounded-r-2xl p-5 mb-4">
        <p className="text-xs text-foreground font-bold mb-1">💡 Pro Affiliate Tip:</p>
        <p className="text-[11px] text-muted-foreground leading-relaxed">
            আপনার রেফারেল যতবার ডিপোজিট করবে, আপনি প্রতিবারই কমিশন পাবেন। বড় টিম তৈরি করুন আর ঘরে বসে আয় করুন!
        </p>
      </div>
    </div>
  );
};

export default PromotionPage;
        
