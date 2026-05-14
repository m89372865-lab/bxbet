import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/button';
import { ArrowLeft, Gift, Clock, History as HistoryIcon, Sparkles } from 'lucide-react';
import { toast } from 'sonner';
import {
  SpinConfig, SpinReward, onSpinConfig, performSpin, onUserSpinHistory,
} from '@/lib/spinService';
import { getUserProfile } from '@/lib/firebaseService';

const colorMap: Record<string, string> = {
  'gold': '#FFD700',
  'neon-green': '#39FF14',
  'neon-violet': '#8A2BE2',
  'neon-red': '#FF3131',
};

const SpinPage = () => {
  const { user, firebaseUser } = useAuth();
  const navigate = useNavigate();

  const [cfg, setCfg] = useState<SpinConfig | null>(null);
  const [history, setHistory] = useState<any[]>([]);
  const [lastSpinAt, setLastSpinAt] = useState<number>(0);
  const [now, setNow] = useState(Date.now());
  const [spinning, setSpinning] = useState(false);
  const [angle, setAngle] = useState(0);
  const [result, setResult] = useState<SpinReward | null>(null);
  const wheelRef = useRef<HTMLDivElement>(null);

  useEffect(() => onSpinConfig(setCfg), []);

  useEffect(() => {
    if (!firebaseUser) return;
    return onUserSpinHistory(firebaseUser.uid, setHistory);
  }, [firebaseUser]);

  useEffect(() => {
    if (!firebaseUser) return;
    getUserProfile(firebaseUser.uid).then(p => setLastSpinAt(p?.lastSpinAt ?? 0));
  }, [firebaseUser, spinning]);

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const cooldownMs = (cfg?.cooldownHours ?? 24) * 3600 * 1000;
  const remainingMs = Math.max(0, lastSpinAt + cooldownMs - now);
  const canSpin = !!cfg?.enabled && remainingMs <= 0 && !spinning;

  const segments = useMemo(() => cfg?.rewards ?? [], [cfg]);
  const segAngle = segments.length ? 360 / segments.length : 0;

  const fmtCountdown = (ms: number) => {
    const s = Math.ceil(ms / 1000);
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const sec = s % 60;
    return `${h}h ${m}m ${sec}s`;
  };

  const handleSpin = async () => {
    if (!firebaseUser || !cfg || !canSpin) return;
    setSpinning(true);
    setResult(null);
    try {
      const reward = await performSpin(firebaseUser.uid, cfg);
      const idx = segments.findIndex(s => s.id === reward.id);
      const targetSeg = idx >= 0 ? idx : 0;
      
      // ৫ বার পুরো ঘুরে তারপর নির্দিষ্ট প্রাইজ পয়েন্টে থামবে
      const extraSpins = 360 * 8; 
      const stopAt = (360 - (targetSeg * segAngle + segAngle / 2));
      const finalAngle = extraSpins + stopAt;
      
      setAngle(prev => prev + finalAngle);

      setTimeout(() => {
        setResult(reward);
        setSpinning(false);
        if (reward.amount > 0) {
            toast.success(`অভিনন্দন! আপনি জিতেছেন ৳${reward.amount}!`, {
                icon: <Sparkles className="text-gold" />
            });
        } else {
            toast.info(reward.label);
        }
      }, 4200);
    } catch (e: any) {
      setSpinning(false);
      toast.error(e.message || 'Spin failed');
    }
  };

  const conic = useMemo(() => {
    if (!segments.length) return '';
    let acc = 0;
    const stops = segments.map((s) => {
      const start = acc;
      acc += segAngle;
      const c = colorMap[s.color] || colorMap.gold;
      return `${c} ${start}deg ${acc}deg`;
    }).join(', ');
    return `conic-gradient(${stops})`;
  }, [segments, segAngle]);

  return (
    <div className="pb-20 px-4 pt-4 max-w-lg mx-auto bg-background min-h-screen">
      <div className="flex items-center justify-between mb-8">
        <button onClick={() => navigate('/')} className="p-2 hover:bg-surface-2 rounded-full transition-colors">
            <ArrowLeft className="h-6 w-6 text-muted-foreground" />
        </button>
        <h1 className="font-display text-xl font-bold gradient-gold-text flex items-center gap-2 tracking-wider">
          <Gift className="h-6 w-6 text-gold animate-bounce" /> DAILY SPIN
        </h1>
        <div className="bg-surface-2 border border-gold/20 rounded-full px-4 py-1.5 text-sm font-display text-gold shadow-lg shadow-gold/10">
          ৳{user?.balance?.toFixed(2) || '0.00'}
        </div>
      </div>

      {!cfg?.enabled && (
        <div className="bg-neon-red/10 border border-neon-red/30 text-neon-red text-sm rounded-xl p-4 mb-6 text-center animate-pulse">
          Daily Spin is currently disabled by admin.
        </div>
      )}

      {/* Wheel Section */}
      <div className="relative aspect-square max-w-[320px] mx-auto mb-10">
        {/* Pointer */}
        <div className="absolute top-0 left-1/2 -translate-x-1/2 -translate-y-4 z-30">
          <div className="w-0 h-0 border-l-[18px] border-l-transparent border-r-[18px] border-r-transparent border-t-[30px] border-t-gold drop-shadow-[0_4px_10px_rgba(255,215,0,0.5)]" />
        </div>

        {/* The Wheel */}
        <div
          className="absolute inset-0 rounded-full border-[6px] border-gold shadow-[0_0_50px_rgba(255,215,0,0.2)] transition-transform duration-[4000ms] cubic-bezier(0.15, 0, 0.15, 1) overflow-hidden"
          style={{
            background: conic || 'hsl(var(--surface-2))',
            transform: `rotate(${angle}deg)`,
          }}
        >
          {/* Segment labels */}
          {segments.map((s, i) => {
            const a = i * segAngle + segAngle / 2;
            return (
              <div
                key={s.id}
                className="absolute top-1/2 left-1/2 origin-left h-px w-1/2"
                style={{ transform: `rotate(${a - 90}deg)` }}
              >
                <span 
                    className="absolute right-4 top-1/2 -translate-y-1/2 text-[10px] font-black text-black uppercase tracking-tighter"
                    style={{ transform: 'rotate(90deg)' }}
                >
                  {s.label}
                </span>
              </div>
            );
          })}
        </div>

        {/* Center Hub */}
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-20 h-20 rounded-full bg-background border-4 border-gold flex items-center justify-center z-20 shadow-[0_0_20px_rgba(255,215,0,0.4)]">
          <div className="absolute inset-0 rounded-full animate-ping bg-gold/10" />
          <Gift className="h-8 w-8 text-gold" />
        </div>
      </div>

      {/* Result Display */}
      <div className={`transition-all duration-500 transform ${result && !spinning ? 'scale-100 opacity-100' : 'scale-90 opacity-0'} text-center mb-6`}>
          <p className="text-sm text-muted-foreground font-medium">You won</p>
          <p className="font-display text-4xl font-black text-gold drop-shadow-sm">{result?.label}</p>
      </div>

      <Button
        variant="gold"
        className="w-full h-16 text-xl font-bold rounded-2xl shadow-xl shadow-gold/20 hover:scale-[1.02] active:scale-95 transition-all"
        onClick={handleSpin}
        disabled={!canSpin}
      >
        {spinning ? (
          <span className="flex items-center gap-2 animate-pulse">SPINNING...</span>
        ) : !cfg?.enabled ? (
          'DISABLED'
        ) : remainingMs > 0 ? (
          <span className="flex items-center gap-2 text-base">
            <Clock className="h-5 w-5" /> NEXT SPIN IN {fmtCountdown(remainingMs)}
          </span>
        ) : 'SPIN NOW'}
      </Button>

      {/* History Section */}
      <div className="mt-10 bg-surface-1 rounded-2xl border border-border/50 overflow-hidden shadow-inner">
        <div className="p-4 border-b border-border bg-surface-2/50 flex items-center gap-2">
          <HistoryIcon className="h-5 w-5 text-gold" />
          <h3 className="font-bold text-foreground tracking-tight">Recent Activity</h3>
        </div>
        <div className="max-h-[250px] overflow-y-auto">
            {history.length === 0 ? (
            <p className="text-center text-muted-foreground text-sm py-10">No spins recorded yet</p>
            ) : history.map(h => (
            <div key={h.id} className="flex items-center justify-between p-4 border-b border-border/30 last:border-0 hover:bg-surface-2/30 transition-colors">
                <div className="flex flex-col">
                    <span className="text-sm font-semibold text-foreground">{h.label}</span>
                    <span className="text-[10px] text-muted-foreground uppercase">{new Date(h.createdAt).toLocaleDateString()}</span>
                </div>
                <span className={`text-sm font-bold ${h.amount > 0 ? 'text-neon-green' : 'text-muted-foreground'}`}>
                {h.amount > 0 ? `+৳${h.amount}` : 'Better luck next time'}
                </span>
            </div>
            ))}
        </div>
      </div>
    </div>
  );
};

export default SpinPage;
      
