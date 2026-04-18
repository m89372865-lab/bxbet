import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Plane, ArrowLeft, History as HistoryIcon, ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';
import { useAviatorSounds } from '@/hooks/useSoundEffects';
import {
  AviatorRound,
  onCurrentRound,
  tryAdvanceRound,
  multiplierAt,
  placeAviatorBet,
  cashoutAviatorBet,
  onUserAviatorBets,
  onAviatorHistory,
  tryProcessAutoCashouts,
  AviatorBet,
} from '@/lib/aviatorService';

const AviatorPage = () => {
  const { user, firebaseUser, updateBalance } = useAuth();
  const navigate = useNavigate();

  const [round, setRound] = useState<AviatorRound | null>(null);
  const [now, setNow] = useState(Date.now());
  const [history, setHistory] = useState<any[]>([]);
  const [myBets, setMyBets] = useState<AviatorBet[]>([]);
  const [betAmount, setBetAmount] = useState('10');
  const [autoCashout, setAutoCashout] = useState('');
  const [showProof, setShowProof] = useState(false);

  const advanceLockRef = useRef(0);
  const autoCashoutLockRef = useRef(0);

  // Subscribe to round
  useEffect(() => onCurrentRound(setRound), []);
  useEffect(() => onAviatorHistory(20, setHistory), []);
  useEffect(() => {
    if (!firebaseUser) return;
    return onUserAviatorBets(firebaseUser.uid, setMyBets);
  }, [firebaseUser]);

  // Bootstrap if no round exists
  useEffect(() => {
    if (round === null) {
      tryAdvanceRound().catch(() => {});
    }
  }, [round]);

  // Tick clock
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 50);
    return () => clearInterval(id);
  }, []);

  // Phase transitions: any client can advance, but heavily throttled
  // to avoid Firestore failed-precondition flood from many clients racing.
  // Only attempt when a transition is actually due, with 1.5s cooldown +
  // small random jitter so clients don't all fire at once.
  useEffect(() => {
    if (!round) return;
    const t = Date.now();
    if (t - advanceLockRef.current < 1500) return;

    const dueForPhaseChange =
      (round.phase === 'waiting' && t >= round.startAt) ||
      (round.phase === 'crashed' && t >= round.nextRoundAt) ||
      (round.phase === 'flying' && t >= round.startAt + 200); // give crash a chance

    if (!dueForPhaseChange) return;

    advanceLockRef.current = t + Math.floor(Math.random() * 400); // jitter
    tryAdvanceRound().catch(() => {}); // ignore precondition conflicts (another client won)
  }, [round, now]);

  // Derive state
  const phase = round?.phase ?? 'waiting';
  const flying = phase === 'flying';
  const crashed = phase === 'crashed';
  const waiting = phase === 'waiting';

  let multiplier = 1.00;
  if (flying && round) multiplier = multiplierAt(now - round.startAt);
  else if (crashed && round?.crash) multiplier = round.crash;

  const countdownMs = waiting && round ? Math.max(0, round.startAt - now) : 0;

  // Auto-cashout processor (throttled)
  useEffect(() => {
    if (!flying || !round) return;
    const t = Date.now();
    if (t - autoCashoutLockRef.current < 250) return;
    autoCashoutLockRef.current = t;
    tryProcessAutoCashouts(round.id, multiplier).catch(() => {});
  }, [multiplier, flying, round]);

  // Sounds
  useAviatorSounds(flying, crashed, multiplier);

  // Find my pending bet for current round
  const myActiveBet = myBets.find(b => round && b.roundId === round.id && !b.cashedOut && b.result === null);

  const handleBet = async () => {
    if (!round || !user || !firebaseUser) return;
    if (!waiting) {
      toast.error('Wait for the next round');
      return;
    }
    if (myActiveBet) {
      toast.error('You already placed a bet');
      return;
    }
    const amt = parseInt(betAmount);
    if (isNaN(amt) || amt < 1 || amt > 1000) {
      toast.error('Bet amount: ৳1 - ৳1,000');
      return;
    }
    if (user.balance < amt) {
      toast.error('Insufficient balance');
      return;
    }
    const auto = autoCashout ? parseFloat(autoCashout) : null;
    if (auto !== null && (isNaN(auto) || auto <= 1)) {
      toast.error('Auto cashout must be > 1.00x');
      return;
    }
    updateBalance(-amt);
    try {
      await placeAviatorBet({
        roundId: round.id,
        roundNo: round.roundNo,
        userId: firebaseUser.uid,
        amount: amt,
        autoCashout: auto,
        cashedOut: false,
        result: null,
        payout: 0,
      });
      toast.success(`Bet placed: ৳${amt}`);
    } catch (e) {
      updateBalance(amt);
      toast.error('Failed to place bet');
    }
  };

  const handleCashout = async () => {
    if (!myActiveBet || !flying || !firebaseUser) return;
    try {
      await cashoutAviatorBet(myActiveBet.id!, firebaseUser.uid, multiplier);
      const win = Math.floor(myActiveBet.amount * multiplier);
      updateBalance(win);
      toast.success(`Cashed out at ${multiplier.toFixed(2)}x → +৳${win}`);
    } catch {
      toast.error('Cashout failed');
    }
  };

  // Plane position 0 → 1
  const planePos = flying ? Math.min(1, (now - (round?.startAt ?? now)) / 8000) : crashed ? 1 : 0;

  return (
    <div className="pb-20 px-4 pt-4 max-w-lg mx-auto">
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <button onClick={() => navigate('/')} className="text-muted-foreground"><ArrowLeft className="h-5 w-5" /></button>
        <h1 className="font-display text-lg font-bold gradient-gold-text flex items-center gap-2">
          <Plane className="h-5 w-5 text-gold" /> AVIATOR
        </h1>
        <div className="bg-surface-2 rounded-full px-3 py-1 text-sm font-display text-gold">
          ৳{user?.balance?.toFixed(2) || '0.00'}
        </div>
      </div>

      {/* Recent crashes strip */}
      <div className="flex gap-1 overflow-x-auto mb-3 pb-1">
        {history.slice(0, 15).map((h) => (
          <span
            key={h.id}
            className={`text-xs font-display font-bold px-2 py-1 rounded ${
              h.crash >= 2 ? 'bg-neon-green/20 text-neon-green' :
              h.crash >= 1.5 ? 'bg-gold/20 text-gold' :
              'bg-neon-red/20 text-neon-red'
            }`}
          >
            {h.crash?.toFixed(2)}x
          </span>
        ))}
      </div>

      {/* Game canvas */}
      <div className="relative h-64 rounded-xl overflow-hidden mb-4 border border-border"
           style={{ background: 'radial-gradient(ellipse at bottom, hsl(222 50% 14%) 0%, hsl(var(--background)) 80%)' }}>
        {/* Stars / grid */}
        <div className="absolute inset-0 opacity-40"
             style={{
               backgroundImage: 'linear-gradient(hsl(var(--border)) 1px, transparent 1px), linear-gradient(90deg, hsl(var(--border)) 1px, transparent 1px)',
               backgroundSize: '40px 40px',
             }}
        />

        {/* Trail */}
        {(flying || crashed) && (
          <svg className="absolute inset-0 w-full h-full" preserveAspectRatio="none" viewBox="0 0 100 100">
            <path
              d={`M 0 100 Q ${planePos * 50} ${100 - planePos * 80}, ${planePos * 100} ${100 - planePos * 90}`}
              stroke={crashed ? 'hsl(var(--neon-red))' : 'hsl(var(--gold))'}
              strokeWidth="0.6"
              fill="none"
              strokeLinecap="round"
            />
          </svg>
        )}

        {/* Plane */}
        <div
          className="absolute transition-none"
          style={{
            left: `${planePos * 80}%`,
            bottom: `${planePos * 70}%`,
            transform: crashed ? 'rotate(45deg) scale(0.6)' : `rotate(${-15 - planePos * 10}deg)`,
            opacity: crashed ? 0.3 : 1,
          }}
        >
          <Plane className={`h-10 w-10 ${crashed ? 'text-neon-red' : 'text-gold'}`} fill="currentColor" />
        </div>

        {/* Centered multiplier */}
        <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
          {waiting && (
            <>
              <p className="text-xs text-muted-foreground mb-2 font-display">NEXT ROUND</p>
              <p className="font-display text-5xl font-bold text-gold">
                {(countdownMs / 1000).toFixed(1)}s
              </p>
              <p className="text-xs text-muted-foreground mt-2">Place your bet!</p>
            </>
          )}
          {flying && (
            <p className="font-display text-6xl font-extrabold text-gold drop-shadow-[0_0_20px_hsl(var(--gold))]">
              {multiplier.toFixed(2)}x
            </p>
          )}
          {crashed && (
            <>
              <p className="font-display text-2xl text-neon-red mb-1">CRASHED</p>
              <p className="font-display text-5xl font-extrabold text-neon-red">
                {multiplier.toFixed(2)}x
              </p>
            </>
          )}
        </div>

        {/* Round info */}
        <div className="absolute top-2 left-2 text-[10px] text-muted-foreground font-display">
          #{round?.roundNo ?? '...'}
        </div>
        <button
          onClick={() => setShowProof(s => !s)}
          className="absolute top-2 right-2 text-[10px] text-muted-foreground font-display flex items-center gap-1 bg-surface-2/60 px-2 py-1 rounded"
        >
          <ShieldCheck className="h-3 w-3" /> Fair
        </button>
      </div>

      {/* Provably fair drawer */}
      {showProof && round && (
        <div className="bg-surface-2 rounded-xl p-3 mb-4 text-[11px] space-y-1 break-all">
          <p><span className="text-muted-foreground">Seed Hash (pre-commit):</span> <span className="text-gold">{round.serverSeedHash}</span></p>
          <p><span className="text-muted-foreground">Public Salt:</span> <span className="text-foreground">{round.publicSalt}</span></p>
          {round.serverSeed && (
            <p><span className="text-muted-foreground">Revealed Seed:</span> <span className="text-neon-green">{round.serverSeed}</span></p>
          )}
          <p className="text-muted-foreground">Verify: SHA256(seed:salt) == hash</p>
        </div>
      )}

      {/* Bet panel */}
      <div className="bg-surface-2 rounded-xl p-4 mb-4">
        {myActiveBet ? (
          flying ? (
            <Button variant="gold" className="w-full h-14 text-lg" onClick={handleCashout}>
              CASHOUT ৳{Math.floor(myActiveBet.amount * multiplier)} ({multiplier.toFixed(2)}x)
            </Button>
          ) : (
            <Button variant="outline" className="w-full h-14 border-gold text-gold" disabled>
              Bet placed: ৳{myActiveBet.amount} {myActiveBet.autoCashout ? `@ ${myActiveBet.autoCashout}x auto` : ''}
            </Button>
          )
        ) : (
          <>
            <div className="flex gap-2 mb-2">
              {[10, 50, 100, 500].map(v => (
                <button key={v} onClick={() => setBetAmount(String(v))}
                  className={`flex-1 py-2 rounded-lg text-xs font-semibold transition-all ${betAmount === String(v) ? 'gradient-gold text-primary-foreground' : 'bg-surface-3 text-muted-foreground'}`}>
                  ৳{v}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-2 mb-2">
              <div>
                <label className="text-[10px] text-muted-foreground">Bet (৳)</label>
                <Input value={betAmount} onChange={e => setBetAmount(e.target.value)} className="bg-surface-3 border-border" />
              </div>
              <div>
                <label className="text-[10px] text-muted-foreground">Auto Cashout (x)</label>
                <Input value={autoCashout} onChange={e => setAutoCashout(e.target.value)} placeholder="optional" className="bg-surface-3 border-border" />
              </div>
            </div>
            <Button variant="gold" className="w-full h-12" onClick={handleBet} disabled={!waiting}>
              {waiting ? 'PLACE BET' : 'Wait for next round'}
            </Button>
          </>
        )}
      </div>

      {/* My bets */}
      <div className="bg-surface-2 rounded-xl overflow-hidden">
        <div className="p-3 border-b border-border flex items-center gap-2">
          <HistoryIcon className="h-4 w-4 text-gold" />
          <h3 className="text-sm font-semibold text-foreground">My Bets</h3>
        </div>
        {myBets.length === 0 ? (
          <p className="text-center text-muted-foreground text-sm py-6">No bets yet</p>
        ) : myBets.slice(0, 10).map(b => (
          <div key={b.id} className="flex items-center justify-between p-3 border-b border-border last:border-0">
            <div>
              <p className="text-xs text-muted-foreground">Round #{b.roundNo}</p>
              <p className="text-sm text-foreground">৳{b.amount}{b.autoCashout ? ` • auto ${b.autoCashout}x` : ''}</p>
            </div>
            <span className={`text-xs font-semibold px-2 py-1 rounded ${
              b.result === null ? 'bg-surface-3 text-gold' :
              b.result === 'win' ? 'bg-neon-green/20 text-neon-green' :
              'bg-neon-red/20 text-neon-red'
            }`}>
              {b.result === null ? 'Active' : b.result === 'win' ? `+৳${b.payout} (${b.cashoutAt?.toFixed(2)}x)` : 'Lost'}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
};

export default AviatorPage;
