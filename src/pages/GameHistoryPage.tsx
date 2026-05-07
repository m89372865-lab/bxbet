import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, History } from 'lucide-react';
import { onGameResults } from '@/lib/firebaseService';

interface GameResult {
  period: string;
  number: number;
  color: string;
  size: string;
}

const colorDotClass = (color: string) => {
  if (color === 'green') return 'bg-neon-green';
  if (color === 'red') return 'bg-neon-red';
  return 'bg-neon-violet';
};

type Mode = '30s' | '1m';

const GameHistoryPage = () => {
  const navigate = useNavigate();
  const [history, setHistory] = useState<GameResult[]>([]);
  const [mode, setMode] = useState<Mode>('1m');

  useEffect(() => {
    setHistory([]);
    const unsub = onGameResults(100, (results) => {
      setHistory(results);
    }, mode);
    return () => unsub();
  }, [mode]);

  return (
    <div className="min-h-screen px-4 pt-4 pb-6 max-w-lg mx-auto">
      <div className="flex items-center gap-3 mb-4">
        <button onClick={() => navigate(-1)} className="text-muted-foreground"><ArrowLeft className="h-5 w-5" /></button>
        <History className="h-5 w-5 text-gold" />
        <h1 className="font-display text-lg font-bold gradient-gold-text">Game History</h1>
      </div>

      <div className="flex gap-2 mb-4">
        {(['30s', '1m'] as Mode[]).map(m => (
          <button key={m} onClick={() => setMode(m)} className={`flex-1 py-2 rounded-lg font-display text-sm font-semibold transition-all ${mode === m ? 'gradient-gold text-primary-foreground' : 'bg-surface-2 text-muted-foreground'}`}>
            {m === '30s' ? '30 Sec' : '1 Min'}
          </button>
        ))}
      </div>

      <div className="bg-surface-2 rounded-xl overflow-hidden">
        <div className="grid grid-cols-4 gap-1 p-3 text-xs text-muted-foreground font-semibold border-b border-border">
          <span>Period</span><span className="text-center">Number</span><span className="text-center">Color</span><span className="text-center">Size</span>
        </div>
        {history.length === 0 ? (
          <p className="text-center text-muted-foreground text-sm py-10">No game results yet</p>
        ) : (
          history.map((r, i) => (
            <div key={i} className="grid grid-cols-4 gap-1 p-3 text-xs border-b border-border last:border-0">
              <span className="text-muted-foreground truncate">{r.period.slice(-6)}</span>
              <span className="text-center font-display font-bold text-foreground">{r.number}</span>
              <div className="flex justify-center"><span className={`h-4 w-4 rounded-full ${colorDotClass(r.color)}`} /></div>
              <span className="text-center text-foreground">{r.size}</span>
            </div>
          ))
        )}
      </div>
      <p className="text-center text-xs text-muted-foreground mt-3">Showing last {history.length} results ({mode === '30s' ? '30 Sec' : '1 Min'})</p>
    </div>
  );
};

export default GameHistoryPage;
