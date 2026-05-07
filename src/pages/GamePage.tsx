import { useState, useEffect, useCallback, useRef } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Timer, History, ListOrdered, ChevronRight, ChevronDown } from 'lucide-react';
import { toast } from 'sonner';
import { useSoundEffects } from '@/hooks/useSoundEffects';
import {
  addGameResult,
  onGameResults,
  placeBetAtomic,
  getBetsByPeriod,
  updateBet,
  onUserBets,
  getAdminSettings,
} from '@/lib/firebaseService';

type GameMode = '30s' | '1m';
type BetType = 'color' | 'number' | 'size';

interface GameResult {
  id?: string;
  period: string;
  number: number;
  color: string;
  size: string;
  timestamp: number;
}

interface Bet {
  id?: string;
  period: string;
  type: BetType;
  value: string;
  amount: number;
  result?: 'win' | 'lose' | null;
  payout?: number;
  userId?: string;
}

const getColor = (n: number) => {
  if (n === 0 || n === 5) return 'violet';
  if ([1, 3, 7, 9].includes(n)) return 'green';
  return 'red';
};

const getSize = (n: number) => (n >= 5 ? 'Big' : 'Small');

const colorDotClass = (color: string) => {
  if (color === 'green') return 'bg-neon-green';
  if (color === 'red') return 'bg-neon-red';
  return 'bg-neon-violet';
};

const GamePage = () => {
  const { user, firebaseUser, updateBalance } = useAuth();
  const navigate = useNavigate();
  const [mode, setMode] = useState<GameMode>('1m');
  const [timeLeft, setTimeLeft] = useState(60);
  const [period, setPeriod] = useState('');
  const [betAmount, setBetAmount] = useState('10');
  const [selectedBet, setSelectedBet] = useState<{ type: BetType; value: string } | null>(null);
  const [history, setHistory] = useState<GameResult[]>([]);
  const [myBets, setMyBets] = useState<Bet[]>([]);
  const [activeTab, setActiveTab] = useState<'history' | 'mybets'>('history');
  const [isBettingOpen, setIsBettingOpen] = useState(true);
  const [showAllHistory, setShowAllHistory] = useState(false);
  const periodRef = useRef('');
  const processedPeriodsRef = useRef<Set<string>>(new Set());

  const { playTick, playResult, playWin } = useSoundEffects();
  const duration = mode === '30s' ? 30 : 60;
  const [winPopup, setWinPopup] = useState<{ amount: number; period: string; type: BetType; value: string; betId: string } | null>(null);
  const winTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Global synchronized period derived purely from server clock (Date.now()).
  // Every client sees the same period + timeLeft. Rounds auto-loop forever.
  // UTC-synchronized period:
  // 1m  => YYYYMMDD + "10001" + minutes_of_day
  // 30s => YYYYMMDD + "30001" + half_minutes_of_day
  const computeRound = useCallback((dur: number) => {
    const now = Date.now();
    const roundIndex = Math.floor(now / (dur * 1000));
    const roundStartMs = roundIndex * dur * 1000;
    const elapsed = Math.floor((now - roundStartMs) / 1000);
    const remaining = Math.max(1, dur - elapsed);
    const start = new Date(roundStartMs);
    const dateStr = `${start.getUTCFullYear()}${String(start.getUTCMonth() + 1).padStart(2, '0')}${String(start.getUTCDate()).padStart(2, '0')}`;
    const secondsOfDay = start.getUTCHours() * 3600 + start.getUTCMinutes() * 60 + start.getUTCSeconds();
    const slot = dur === 30 ? Math.floor(secondsOfDay / 30) : Math.floor(secondsOfDay / 60);
    const prefix = dur === 30 ? '30001' : '10001';
    const periodStr = `${dateStr}${prefix}${slot}`;
    return { periodStr, remaining, roundIndex };
  }, []);

  // Deterministic pseudo-random number 0-9 from period (same period => same result)
  const deterministicNumber = useCallback((periodStr: string) => {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < periodStr.length; i++) {
      h ^= periodStr.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    return h % 10;
  }, []);

  // Real-time game history listener — separate per mode (30s vs 1m)
  useEffect(() => {
    setHistory([]);
    const unsub = onGameResults(10, (results) => {
      setHistory(results.map(r => ({
        ...r,
        timestamp: r.createdAt?.toMillis?.() || r.timestamp || Date.now(),
      })));
    }, mode);
    return () => unsub();
  }, [mode]);

  // Real-time user bets listener (also triggers win popup + sound)
  const seenWinIdsRef = useRef<Set<string>>(new Set());
  const initialBetsLoadedRef = useRef(false);
  useEffect(() => {
    if (!firebaseUser) return;
    const unsub = onUserBets(firebaseUser.uid, (bets) => {
      const normalized = bets.map(b => ({ ...b, result: b.result || null }));
      setMyBets(normalized);

      if (!initialBetsLoadedRef.current) {
        normalized.forEach(b => { if (b.id && b.result === 'win') seenWinIdsRef.current.add(b.id); });
        initialBetsLoadedRef.current = true;
        return;
      }

      for (const b of normalized) {
        if (b.id && b.result === 'win' && !seenWinIdsRef.current.has(b.id)) {
          seenWinIdsRef.current.add(b.id);
          const amount = b.payout || 0;
          setWinPopup({ amount, period: b.period, type: b.type, value: b.value, betId: b.id });
          playWin();
          if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
            try { navigator.vibrate?.([80, 40, 120]); } catch {}
          }
          if (winTimerRef.current) clearTimeout(winTimerRef.current);
          winTimerRef.current = setTimeout(() => setWinPopup(null), 4000);
        } else if (b.id && b.result === 'lose') {
          seenWinIdsRef.current.add(b.id);
        }
      }
    });
    return () => unsub();
  }, [firebaseUser, playWin]);

  // Hybrid result logic
  const calculateResult = useCallback(async (forPeriod: string): Promise<number> => {
    const adminSettings = await getAdminSettings();
    if (adminSettings.manualResult !== undefined && adminSettings.manualResult !== null && adminSettings.manualResult !== '') {
      const result = parseInt(adminSettings.manualResult);
      const { updateAdminSettings } = await import('@/lib/firebaseService');
      await updateAdminSettings({ manualResult: null });
      return result;
    }

    const periodBets = await getBetsByPeriod(forPeriod);
    const autoProfit = adminSettings.autoProfit === true;

    if (autoProfit && periodBets.length > 0) {
      let minPayout = Infinity;
      let bestNumber = 0;
      for (let n = 0; n <= 9; n++) {
        let totalPayout = 0;
        const color = getColor(n);
        const size = getSize(n);
        for (const bet of periodBets) {
          let won = false;
          if (bet.type === 'color' && bet.value === color) won = true;
          if (bet.type === 'number' && bet.value === String(n)) won = true;
          if (bet.type === 'size' && bet.value === size) won = true;
          if (won) {
            const multiplier = bet.type === 'number' ? 9 : bet.value === 'violet' ? 4.5 : 2;
            totalPayout += (bet.amount || 0) * multiplier;
          }
        }
        if (totalPayout < minPayout) {
          minPayout = totalPayout;
          bestNumber = n;
        }
      }
      return bestNumber;
    }

    return deterministicNumber(forPeriod);
  }, [deterministicNumber]);

  const processResult = useCallback(async (endedPeriod: string, forMode: GameMode) => {
    const key = `${forMode}:${endedPeriod}`;
    if (processedPeriodsRef.current.has(key)) return;
    processedPeriodsRef.current.add(key);

    const resultNumber = await calculateResult(endedPeriod);
    const gameResult: GameResult = {
      period: endedPeriod,
      number: resultNumber,
      color: getColor(resultNumber),
      size: getSize(resultNumber),
      timestamp: Date.now(),
    };

    // addGameResult uses deterministic id + transaction => only one client wins the write
    const wrote = await addGameResult(gameResult, forMode);
    if (wrote === false) return; // another client already finalized this period

    const periodBets = await getBetsByPeriod(endedPeriod);
    for (const bet of periodBets) {
      let won = false;
      if (bet.type === 'color' && bet.value === gameResult.color) won = true;
      if (bet.type === 'number' && bet.value === String(gameResult.number)) won = true;
      if (bet.type === 'size' && bet.value === gameResult.size) won = true;

      const multiplier = bet.type === 'number' ? 9 : bet.value === 'violet' ? 4.5 : 2;
      const payout = won ? (bet.amount || 0) * multiplier : 0;

      await updateBet(bet.id, { result: won ? 'win' : 'lose', payout });
      if (won && bet.userId) {
        const { updateUserBalance } = await import('@/lib/firebaseService');
        await updateUserBalance(bet.userId, payout);
      }
    }
  }, [calculateResult]);

  // ============= DUAL BACKGROUND ENGINE =============
  // Two independent engines (30s & 1m) run simultaneously regardless of which
  // tab the user is viewing. They auto-finalize periods + persist history.
  // Only the active mode drives UI (timer / period / betting open).
  useEffect(() => {
    const state: Record<GameMode, { lastSecond: number; lastPeriod: string }> = {
      '1m': { lastSecond: -1, lastPeriod: '' },
      '30s': { lastSecond: -1, lastPeriod: '' },
    };

    const runEngine = (engineMode: GameMode) => {
      const dur = engineMode === '30s' ? 30 : 60;
      const { periodStr, remaining } = computeRound(dur);
      const s = state[engineMode];

      if (periodStr !== s.lastPeriod) {
        if (s.lastPeriod) {
          if (engineMode === mode) playResult();
          processResult(s.lastPeriod, engineMode);
        }
        s.lastPeriod = periodStr;
        if (engineMode === mode) {
          setPeriod(periodStr);
          periodRef.current = periodStr;
          setSelectedBet(null);
          setIsBettingOpen(true);
        }
      }

      if (remaining !== s.lastSecond) {
        s.lastSecond = remaining;
        if (engineMode === mode) {
          setTimeLeft(remaining);
          if (remaining <= 5 && remaining > 0) playTick();
          if (remaining <= 5) setIsBettingOpen(false);
        }
      }
    };

    const tick = () => { runEngine('1m'); runEngine('30s'); };
    tick();
    const interval = setInterval(tick, 250);
    return () => clearInterval(interval);
  }, [mode, computeRound, processResult, playTick, playResult]);

  const [isPlacingBet, setIsPlacingBet] = useState(false);
  const placeBet = async () => {
    if (isPlacingBet) return;
    if (!selectedBet || !user || !firebaseUser) return;
    if (!isBettingOpen) { toast.error('Betting closed! Wait for next round'); return; }
    const amount = parseInt(betAmount);
    if (isNaN(amount) || amount < 1 || amount > 1000) { toast.error('Bet amount: ৳1 - ৳1,000'); return; }
    if (user.balance < amount) { toast.error('Insufficient balance'); return; }

    setIsPlacingBet(true);
    try {
      const requestId = (crypto as any).randomUUID ? crypto.randomUUID() : `${firebaseUser.uid}-${Date.now()}-${Math.random()}`;
      const res = await placeBetAtomic({
        userId: firebaseUser.uid,
        period,
        type: selectedBet.type,
        value: selectedBet.value,
        amount,
        requestId,
      });
      if (!res.ok) {
        if (res.reason === 'INSUFFICIENT_BALANCE') toast.error('Insufficient balance');
        else if (res.reason === 'DUPLICATE') { /* silently ignore */ }
        else toast.error('Bet failed. Try again');
        return;
      }
      setSelectedBet(null);
      toast.success(`Bet placed: ${selectedBet.value} - ৳${amount}`);
    } finally {
      setIsPlacingBet(false);
    }
  };

  const displayedHistory = showAllHistory ? history : history.slice(0, 10);

  return (
    <div className="pb-20 px-4 pt-4 max-w-lg mx-auto">
      <div className="flex items-center justify-between mb-4">
        <h1 className="font-display text-lg font-bold gradient-gold-text">Win Go</h1>
        <div className="bg-surface-2 rounded-full px-3 py-1 text-sm font-display text-gold">
          ৳{user?.balance?.toFixed(2) || '0.00'}
        </div>
      </div>

      <div className="flex gap-2 mb-4">
        {(['30s', '1m'] as GameMode[]).map(m => (
          <button key={m} onClick={() => setMode(m)} className={`flex-1 py-2 rounded-lg font-display text-sm font-semibold transition-all ${mode === m ? 'gradient-gold text-primary-foreground' : 'bg-surface-2 text-muted-foreground'}`}>
            {m === '30s' ? '30 Sec' : '1 Min'}
          </button>
        ))}
      </div>

      <div className="bg-surface-2 rounded-xl p-4 mb-4 text-center">
        <p className="text-xs text-muted-foreground mb-1">Period: {period}</p>
        <div className={`font-display text-4xl font-bold ${timeLeft <= 5 ? 'text-neon-red animate-countdown' : 'text-gold'}`}>
          <Timer className="inline h-6 w-6 mr-2" />
          {String(Math.floor(timeLeft / 60)).padStart(2, '0')}:{String(timeLeft % 60).padStart(2, '0')}
        </div>
        {!isBettingOpen && <p className="text-neon-red text-xs mt-1 font-semibold">Betting Closed</p>}
      </div>

      <div className="grid grid-cols-3 gap-2 mb-3">
        <Button variant="green" className="h-12" onClick={() => setSelectedBet({ type: 'color', value: 'green' })} disabled={!isBettingOpen}>Join Green</Button>
        <Button variant="violet" className="h-12" onClick={() => setSelectedBet({ type: 'color', value: 'violet' })} disabled={!isBettingOpen}>Join Violet</Button>
        <Button variant="red" className="h-12" onClick={() => setSelectedBet({ type: 'color', value: 'red' })} disabled={!isBettingOpen}>Join Red</Button>
      </div>

      <div className="grid grid-cols-5 gap-2 mb-3">
        {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => (
          <button key={n} onClick={() => setSelectedBet({ type: 'number', value: String(n) })} disabled={!isBettingOpen}
            className={`h-12 rounded-lg font-display font-bold text-lg transition-all border-2 ${selectedBet?.value === String(n) ? 'border-gold glow-gold' : 'border-transparent'} ${colorDotClass(getColor(n))} text-primary-foreground disabled:opacity-50`}>
            {n}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-2 gap-2 mb-4">
        <Button variant="outline" className="h-11 border-gold text-gold hover:bg-surface-3" onClick={() => setSelectedBet({ type: 'size', value: 'Big' })} disabled={!isBettingOpen}>Big (5-9)</Button>
        <Button variant="outline" className="h-11 border-gold text-gold hover:bg-surface-3" onClick={() => setSelectedBet({ type: 'size', value: 'Small' })} disabled={!isBettingOpen}>Small (0-4)</Button>
      </div>

      {selectedBet && (
        <div className="bg-surface-2 rounded-xl p-4 mb-4 animate-slide-up">
          <p className="text-sm text-muted-foreground mb-2">
            Selected: <span className="text-gold font-semibold">{selectedBet.value}</span>
          </p>
          <div className="flex gap-2 mb-3">
            {[10, 50, 100, 500].map(v => (
              <button key={v} onClick={() => setBetAmount(String(v))} className={`flex-1 py-2 rounded-lg text-xs font-semibold transition-all ${betAmount === String(v) ? 'gradient-gold text-primary-foreground' : 'bg-surface-3 text-muted-foreground'}`}>
                ৳{v}
              </button>
            ))}
          </div>
          <div className="flex gap-2">
            <Input value={betAmount} onChange={e => setBetAmount(e.target.value)} className="bg-surface-3 border-border" placeholder="Amount" />
            <Button variant="gold" onClick={placeBet} disabled={isPlacingBet} className="px-6">{isPlacingBet ? '...' : 'Confirm'}</Button>
          </div>
        </div>
      )}

      <div className="flex gap-2 mb-3">
        <button onClick={() => setActiveTab('history')} className={`flex items-center gap-1 flex-1 py-2 rounded-lg text-sm font-semibold text-center justify-center ${activeTab === 'history' ? 'gradient-gold text-primary-foreground' : 'bg-surface-2 text-muted-foreground'}`}>
          <History className="h-4 w-4" /> History
        </button>
        <button onClick={() => setActiveTab('mybets')} className={`flex items-center gap-1 flex-1 py-2 rounded-lg text-sm font-semibold text-center justify-center ${activeTab === 'mybets' ? 'gradient-gold text-primary-foreground' : 'bg-surface-2 text-muted-foreground'}`}>
          <ListOrdered className="h-4 w-4" /> My Bets
        </button>
      </div>

      {activeTab === 'history' && (
        <div className="bg-surface-2 rounded-xl overflow-hidden">
          <div className="grid grid-cols-4 gap-1 p-3 text-xs text-muted-foreground font-semibold border-b border-border">
            <span>Period</span><span className="text-center">Number</span><span className="text-center">Color</span><span className="text-center">Size</span>
          </div>
          {history.length === 0 ? (
            <p className="text-center text-muted-foreground text-sm py-6">No results yet</p>
          ) : (
            <>
              {displayedHistory.map((r, i) => (
                <div key={i} className="grid grid-cols-4 gap-1 p-3 text-xs border-b border-border last:border-0">
                  <span className="text-muted-foreground truncate">{r.period.slice(-6)}</span>
                  <span className="text-center font-display font-bold text-foreground">{r.number}</span>
                  <div className="flex justify-center"><span className={`h-4 w-4 rounded-full ${colorDotClass(r.color)}`} /></div>
                  <span className="text-center text-foreground">{r.size}</span>
                </div>
              ))}
              {!showAllHistory && history.length > 10 && (
                <button onClick={() => setShowAllHistory(true)} className="w-full py-3 text-xs text-gold font-semibold flex items-center justify-center gap-1 hover:bg-surface-3 transition-colors">
                  Show More ({history.length - 10} more) <ChevronDown className="h-3 w-3" />
                </button>
              )}
              {showAllHistory && (
                <div className="flex">
                  <button onClick={() => setShowAllHistory(false)} className="flex-1 py-3 text-xs text-muted-foreground font-semibold flex items-center justify-center gap-1 hover:bg-surface-3 transition-colors">
                    Show Less
                  </button>
                  <button onClick={() => navigate('/game-history')} className="flex-1 py-3 text-xs text-gold font-semibold flex items-center justify-center gap-1 hover:bg-surface-3 transition-colors">
                    Full History <ChevronRight className="h-3 w-3" />
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {activeTab === 'mybets' && (
        <div className="bg-surface-2 rounded-xl overflow-hidden">
          {myBets.length === 0 ? (
            <p className="text-center text-muted-foreground text-sm py-6">No bets placed</p>
          ) : (
            myBets.slice(0, 20).map((b, i) => (
              <div key={i} className="flex items-center justify-between p-3 border-b border-border last:border-0">
                <div>
                  <p className="text-xs text-muted-foreground">{b.period.slice(-6)}</p>
                  <p className="text-sm font-semibold text-foreground capitalize">{b.value} • ৳{b.amount}</p>
                </div>
                <span className={`text-xs font-semibold px-2 py-1 rounded ${!b.result ? 'bg-surface-3 text-gold' : b.result === 'win' ? 'bg-neon-green/20 text-neon-green' : 'bg-neon-red/20 text-neon-red'}`}>
                  {!b.result ? 'Pending' : b.result === 'win' ? `+৳${b.payout}` : 'Lost'}
                </span>
              </div>
            ))
          )}
        </div>
      )}
      {winPopup && (
        <div
          className="fixed inset-0 z-[120] flex items-center justify-center px-6 bg-black/60 backdrop-blur-sm animate-fade-in"
          onClick={() => { if (winTimerRef.current) clearTimeout(winTimerRef.current); setWinPopup(null); }}
        >
          {/* Coin shower */}
          <div className="absolute inset-0 overflow-hidden pointer-events-none">
            {Array.from({ length: 14 }).map((_, i) => (
              <span
                key={i}
                className="absolute text-2xl animate-slide-up"
                style={{
                  left: `${(i * 7 + 5) % 95}%`,
                  top: `-10%`,
                  animation: `slide-up 1.6s ease-in ${(i % 7) * 0.15}s infinite`,
                }}
              >🪙</span>
            ))}
          </div>
          <div
            className="relative bg-surface-2 border-2 border-gold rounded-2xl px-6 py-6 text-center glow-gold animate-scale-in max-w-xs w-full"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              aria-label="Close"
              onClick={() => { if (winTimerRef.current) clearTimeout(winTimerRef.current); setWinPopup(null); }}
              className="absolute top-2 right-3 text-muted-foreground hover:text-foreground text-lg"
            >×</button>
            <p className="text-4xl mb-2">🎉</p>
            <p className="font-display text-lg font-bold gradient-gold-text">Congratulations! You Win 🎉</p>
            <p className="text-2xl font-display font-bold text-gold mt-2">৳{winPopup.amount}</p>
            <div className="mt-4 space-y-1 text-xs text-muted-foreground text-left bg-surface-3 rounded-lg p-3">
              <div className="flex justify-between"><span>Period</span><span className="text-foreground font-semibold">{winPopup.period.slice(-8)}</span></div>
              <div className="flex justify-between"><span>Bet Type</span><span className="text-foreground font-semibold capitalize">{winPopup.type}</span></div>
              <div className="flex justify-between"><span>Bet On</span><span className="text-foreground font-semibold capitalize">{winPopup.value}</span></div>
              <div className="flex justify-between"><span>Bet ID</span><span className="text-foreground font-semibold">{winPopup.betId.slice(-8)}</span></div>
              <div className="flex justify-between"><span>New Balance</span><span className="text-gold font-semibold">৳{user?.balance?.toFixed(2) || '0.00'}</span></div>
            </div>
            <Button
              variant="gold"
              className="w-full mt-4"
              onClick={() => { if (winTimerRef.current) clearTimeout(winTimerRef.current); setWinPopup(null); }}
            >Awesome!</Button>
          </div>
        </div>
      )}
    </div>
  );
};

export default GamePage;
