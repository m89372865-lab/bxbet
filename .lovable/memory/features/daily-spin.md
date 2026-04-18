---
name: Daily Spin Reward
description: 24h spin wheel at /spin with admin-configurable reward tiers stored in settings/spin
type: feature
---
- Route: `/spin` (`SpinPage.tsx`); service `src/lib/spinService.ts`.
- Config doc: `settings/spin` — `{ enabled, cooldownHours, rewards: SpinReward[] }`. Each reward: `{ id, label, amount, weight, color }`.
- Cooldown enforced server-side via Firestore transaction reading `users/{uid}.lastSpinAt`. Balance credited atomically with `increment(amount)`.
- Spin history logged to `spinHistory` collection (per-user, real-time via `onUserSpinHistory`).
- Admin tab "Spin" in `AdminPage.tsx`: toggle enabled, set cooldown hours, add/edit/delete reward tiers (label/amount/weight/color).
- Wheel UI: conic-gradient segments, 5-turn CSS rotate animation lands on chosen segment.
