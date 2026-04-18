import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/button';
import { ArrowLeft, Gift, Clock, History as HistoryIcon } from 'lucide-react';
import { toast } from 'sonner';
import {
  SpinConfig, SpinReward, onSpinConfig, performSpin, onUserSpinHistory,
} from '@/lib/spinService';
import { getUserProfile } from '@/lib/firebaseService';

const colorMap: Record<string, string> = {
  'gold': 'hsl(var(--gold))',
  'neon-green': 'hsl(var(--neon-green))',
  'neon-violet': 'hsl(var(--neon-violet))',
  'neon-red': 'hsl(var(--neon-red))',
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

  const segments = cfg?.rewards ?? [];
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
      // Find segment index, animate so it lands on it
      const idx = segments.findIndex(s => s.id === reward.id);
      const targetSeg = idx >= 0 ? idx : 0;
      // Spin 5 full turns then land on center of segment
      const finalAngle = 360 * 5 + (360 - (targetSeg * segAngle + segAngle / 2));
      setAngle(prev => prev + finalAngle);
      setTimeout(() => {
        setResult(reward);
        setSpinning(false);
        if (reward.amount > 0) toast.success(`You won ৳${reward.amount}!`);
        else toast.info(reward.label);
      }, 4200);
    } catch (e: any) {
      setSpinning(false);
      toast.error(e.message || 'Spin failed');
    }
  };

  // Build conic-gradient background for wheel
  const conic = useMemo(() => {
    if (!segments.length) return '';
    let acc = 0;
    const stops = segments.map((s, i) => {
      const start = acc;
      acc += segAngle;
      const c = colorMap[s.color] || colorMap.gold;
      return `${c} ${start}deg ${acc}deg`;
    }).join(', ');
    return `conic-gradient(${stops})`;
  }, [segments, segAngle]);

  return (
    <div className="pb-20 px-4 pt-4 max-w-lg mx-auto">
      <div className="flex items-center justify-between mb-4">
        <button onClick={() => navigate('/')} className="text-muted-foreground"><ArrowLeft className="h-5 w-5" /></button>
        <h1 className="font-display text-lg font-bold gradient-gold-text flex items-center gap-2">
          <Gift className="h-5 w-5 text-gold" /> DAILY SPIN
        </h1>
        <div className="bg-surface-2 rounded-full px-3 py-1 text-sm font-display text-gold">
          ৳{user?.balance?.toFixed(2) || '0.00'}
        </div>
      </div>

      {!cfg?.enabled && (
        <div className="bg-neon-red/10 border border-neon-red/30 text-neon-red text-sm rounded-lg p-3 mb-4 text-center">
          Daily Spin is currently disabled by admin.
        </div>
      )}

      {/* Wheel */}
      <div className="relative aspect-square max-w-sm mx-auto mb-6">
        {/* Pointer */}
        <div className="absolute top-0 left-1/2 -translate-x-1/2 -translate-y-1 z-20">
          <div className="w-0 h-0 border-l-[14px] border-l-transparent border-r-[14px] border-r-transparent border-t-[22px] border-t-gold drop-shadow-lg" />
        </div>

        <div
          ref={wheelRef}
          className="absolute inset-0 rounded-full border-4 border-gold shadow-[0_0_40px_hsl(var(--gold)/0.4)] transition-transform duration-[4000ms] ease-out"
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
                className="absolute top-1/2 left-1/2 origin-left"
                style={{
                  transform: `rotate(${a}deg) translateX(28%)`,
                }}
              >
                <span className="text-xs font-display font-bold text-background drop-shadow whitespace-nowrap">
                  {s.label}
                </span>
              </div>
            );
          })}
        </div>

        {/* Center hub */}
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-16 h-16 rounded-full bg-background border-4 border-gold flex items-center justify-center z-10">
          <Gift className="h-7 w-7 text-gold" />
        </div>
      </div>

      {result && !spinning && (
        <div className="text-center mb-4">
          <p className="text-xs text-muted-foreground">You got</p>
          <p className="font-display text-3xl font-bold text-gold">{result.label}</p>
        </div>
      )}

      <Button
        variant="gold"
        className="w-full h-14 text-lg mb-3"
        onClick={handleSpin}
        disabled={!canSpin}
      >
        {spinning ? 'Spinning...' :
         !cfg?.enabled ? 'Disabled' :
         remainingMs > 0 ? (
          <span className="flex items-center gap-2"><Clock className="h-4 w-4" /> {fmtCountdown(remainingMs)}</span>
         ) : 'SPIN NOW'}
      </Button>

      {/* History */}
      <div className="bg-surface-2 rounded-xl overflow-hidden">
        <div className="p-3 border-b border-border flex items-center gap-2">
          <HistoryIcon className="h-4 w-4 text-gold" />
          <h3 className="text-sm font-semibold text-foreground">Recent Spins</h3>
        </div>
        {history.length === 0 ? (
          <p className="text-center text-muted-foreground text-sm py-6">No spins yet</p>
        ) : history.map(h => (
          <div key={h.id} className="flex items-center justify-between p-3 border-b border-border last:border-0">
            <span className="text-sm text-foreground">{h.label}</span>
            <span className={`text-xs font-semibold ${h.amount > 0 ? 'text-neon-green' : 'text-muted-foreground'}`}>
              {h.amount > 0 ? `+৳${h.amount}` : '—'}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
};

export default SpinPage;
