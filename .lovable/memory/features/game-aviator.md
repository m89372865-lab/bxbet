---
name: Aviator Crash Game
description: Provably-fair Aviator at /aviator using Firestore aviator/current single-doc round, growth m=exp(0.06t), 7s bet phase, 4s crash phase
type: feature
---
- Route: `/aviator` (`AviatorPage.tsx`); service `src/lib/aviatorService.ts`.
- Single-doc round at `aviator/current`: phases waiting → flying → crashed.
- Provably fair: serverSeed kept in `aviator_secrets/current`, hash `SHA256(seed:salt)` pre-committed in round doc, seed revealed on crash.
- Multiplier formula: `m(t) = exp(0.06 * t_seconds)`. crashTime = ln(crash)/0.06.
- Distributed advancement: any client calls `tryAdvanceRound()` (Firestore transaction) every tick — only one wins.
- Bets: `aviatorBets` collection. Cashout via `runTransaction` increments user balance atomically.
- Auto-cashout: clients run `tryProcessAutoCashouts` while flying (throttled 250ms).
- Admin Aviator tab: `aviatorManualCrash` (one-shot) + `aviatorAutoProfit` toggle in `settings/admin`. Auto-profit crashes 1.00–1.30x when active bets exist.
- Sounds: engine sawtooth loop scaled by multiplier, crash explosion sweep — `useAviatorSounds` hook.
