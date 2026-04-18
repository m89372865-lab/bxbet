import { useCallback, useEffect, useRef } from 'react';

const createBeep = (frequency: number, duration: number, volume = 0.3, type: OscillatorType = 'sine') => {
  try {
    const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.frequency.value = frequency;
    osc.type = type;
    gain.gain.value = volume;
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
    osc.start(ctx.currentTime);
    osc.stop(ctx.currentTime + duration);
  } catch {}
};

export const useSoundEffects = () => {
  const lastTickRef = useRef(0);

  const playTick = useCallback(() => {
    const now = Date.now();
    if (now - lastTickRef.current < 800) return;
    lastTickRef.current = now;
    createBeep(800, 0.15, 0.25);
  }, []);

  const playResult = useCallback(() => {
    createBeep(523, 0.15, 0.3);
    setTimeout(() => createBeep(659, 0.15, 0.3), 150);
    setTimeout(() => createBeep(784, 0.25, 0.3), 300);
  }, []);

  return { playTick, playResult };
};

// =================== Aviator engine + crash sounds ===================
export const useAviatorSounds = (flying: boolean, crashed: boolean, multiplier: number) => {
  const ctxRef = useRef<AudioContext | null>(null);
  const oscRef = useRef<OscillatorNode | null>(null);
  const gainRef = useRef<GainNode | null>(null);
  const lastCrashRef = useRef(false);

  // Engine loop while flying
  useEffect(() => {
    if (!flying) {
      if (oscRef.current) {
        try { oscRef.current.stop(); } catch {}
        oscRef.current = null;
      }
      if (ctxRef.current) {
        try { ctxRef.current.close(); } catch {}
        ctxRef.current = null;
      }
      return;
    }
    try {
      const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.value = 80;
      gain.gain.value = 0.05;
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      ctxRef.current = ctx;
      oscRef.current = osc;
      gainRef.current = gain;
    } catch {}
    return () => {
      if (oscRef.current) { try { oscRef.current.stop(); } catch {} }
      if (ctxRef.current) { try { ctxRef.current.close(); } catch {} }
      oscRef.current = null;
      ctxRef.current = null;
    };
  }, [flying]);

  // Rising tension based on multiplier
  useEffect(() => {
    if (!flying || !oscRef.current || !gainRef.current || !ctxRef.current) return;
    try {
      const freq = Math.min(80 + multiplier * 30, 600);
      oscRef.current.frequency.setValueAtTime(freq, ctxRef.current.currentTime);
      gainRef.current.gain.setValueAtTime(Math.min(0.05 + multiplier * 0.01, 0.18), ctxRef.current.currentTime);
    } catch {}
  }, [multiplier, flying]);

  // Crash explosion (one-shot)
  useEffect(() => {
    if (crashed && !lastCrashRef.current) {
      try {
        createBeep(120, 0.4, 0.4, 'sawtooth');
        setTimeout(() => createBeep(60, 0.6, 0.35, 'square'), 100);
      } catch {}
    }
    lastCrashRef.current = crashed;
  }, [crashed]);
};
