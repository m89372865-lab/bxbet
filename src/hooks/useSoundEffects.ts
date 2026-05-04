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

