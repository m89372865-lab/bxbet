import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { Gamepad2, Wallet, Users, TrendingUp, Trophy, Star, Plane, Gift } from 'lucide-react';
import { Button } from '@/components/ui/button';

const HomePage = () => {
  const { user } = useAuth();
  const navigate = useNavigate();

  return (
    <div className="pb-20 px-4 pt-4 max-w-lg mx-auto">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <h1 className="font-display text-2xl font-bold gradient-gold-text">BX BET</h1>
        <div className="bg-surface-2 rounded-full px-4 py-2 flex items-center gap-2">
          <Wallet className="h-4 w-4 text-gold" />
          <span className="font-display text-sm text-gold">৳{user?.balance?.toFixed(2) || '0.00'}</span>
        </div>
      </div>

      {/* Banner */}
      <div className="gradient-gold rounded-xl p-5 mb-6 relative overflow-hidden">
        <div className="relative z-10">
          <h2 className="font-display text-xl font-bold text-primary-foreground mb-1">Win Go</h2>
          <p className="text-primary-foreground/80 text-sm mb-3">Color Prediction Game</p>
          <Button variant="default" size="sm" onClick={() => navigate('/game')} className="bg-background text-foreground hover:bg-background/90">
            Play Now
          </Button>
        </div>
        <Trophy className="absolute right-4 top-4 h-20 w-20 text-primary-foreground/10" />
      </div>

      {/* Aviator Banner */}
      <div className="rounded-xl p-5 mb-6 relative overflow-hidden border border-gold/30"
           style={{ background: 'linear-gradient(135deg, hsl(0 70% 25%), hsl(222 47% 10%))' }}>
        <div className="relative z-10">
          <h2 className="font-display text-xl font-bold text-gold mb-1 flex items-center gap-2">
            <Plane className="h-5 w-5" /> Aviator
          </h2>
          <p className="text-foreground/80 text-sm mb-3">Crash game • Cashout before it explodes</p>
          <Button variant="gold" size="sm" onClick={() => navigate('/aviator')}>
            Fly Now
          </Button>
        </div>
        <Plane className="absolute right-4 top-4 h-20 w-20 text-gold/10" fill="currentColor" />
      </div>

      {/* Daily Spin Banner */}
      <button
        onClick={() => navigate('/spin')}
        className="w-full rounded-xl p-4 mb-6 relative overflow-hidden border border-neon-violet/40 text-left"
        style={{ background: 'linear-gradient(135deg, hsl(270 60% 25%), hsl(222 47% 10%))' }}
      >
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-display text-base font-bold text-neon-violet flex items-center gap-2">
              <Gift className="h-4 w-4" /> Daily Spin
            </h2>
            <p className="text-foreground/80 text-xs mt-1">Free reward every 24 hours</p>
          </div>
          <Gift className="h-12 w-12 text-neon-violet/30" />
        </div>
      </button>

      {/* Quick Actions */}
      <div className="grid grid-cols-4 gap-3 mb-6">
        {[
          { icon: Gamepad2, label: 'Win Go', path: '/game', color: 'text-neon-green' },
          { icon: Plane, label: 'Aviator', path: '/aviator', color: 'text-gold' },
          { icon: Gift, label: 'Spin', path: '/spin', color: 'text-neon-violet' },
          { icon: Users, label: 'Invite', path: '/promotion', color: 'text-neon-violet' },
        ].map(item => (
          <button
            key={item.path}
            onClick={() => navigate(item.path)}
            className="bg-surface-2 rounded-xl p-3 flex flex-col items-center gap-2 hover:bg-surface-3 transition-colors"
          >
            <item.icon className={`h-5 w-5 ${item.color}`} />
            <span className="text-[11px] text-foreground font-medium">{item.label}</span>
          </button>
        ))}
      </div>

      {/* Stats */}
      <div className="bg-surface-2 rounded-xl p-4 mb-6">
        <h3 className="font-display text-sm font-semibold text-gold mb-3 flex items-center gap-2">
          <TrendingUp className="h-4 w-4" /> Today's Stats
        </h3>
        <div className="grid grid-cols-3 gap-3 text-center">
          <div>
            <p className="font-display text-lg font-bold text-foreground">1.2K</p>
            <p className="text-[10px] text-muted-foreground">Players</p>
          </div>
          <div>
            <p className="font-display text-lg font-bold text-neon-green">৳45K</p>
            <p className="text-[10px] text-muted-foreground">Won Today</p>
          </div>
          <div>
            <p className="font-display text-lg font-bold text-gold">320</p>
            <p className="text-[10px] text-muted-foreground">Games</p>
          </div>
        </div>
      </div>

      {/* Winners */}
      <div className="bg-surface-2 rounded-xl p-4">
        <h3 className="font-display text-sm font-semibold text-gold mb-3 flex items-center gap-2">
          <Star className="h-4 w-4" /> Recent Winners
        </h3>
        {[
          { phone: '017***456', amount: '৳2,500' },
          { phone: '019***789', amount: '৳1,800' },
          { phone: '015***321', amount: '৳3,200' },
        ].map((w, i) => (
          <div key={i} className="flex items-center justify-between py-2 border-b border-border last:border-0">
            <span className="text-sm text-muted-foreground">{w.phone}</span>
            <span className="text-sm font-semibold text-neon-green">{w.amount}</span>
          </div>
        ))}
      </div>
    </div>
  );
};

export default HomePage;
