# Architecture & Core Math

**1%** runs a deterministic `120 Hz` simulation in the browser paired with an Astro 7 Node SSR backend backed by SQLite WAL for private rooms and verified leaderboards.

## System Overview

```text
Browser (GameIsland.astro)
  ├── GameLoop (120 Hz fixed dt, seeded PRNG, FormulaEngine)
  ├── CanvasRenderer (2D particles, cube, crit colors)
  └── POST /api/runs ──▶ RunVerifier (HMAC token + SHA-256 digest + HP bound)
                              └──▶ SQLite WAL (rooms, runs)
```

## Core Formulas (`src/engine/FormulaEngine.ts`)

| Mechanic | Formula / Rule | Notes |
|----------|----------------|-------|
| **Cube HP** | `8 * 1.039^(level - 1)` (`* 3` on final boss) | `sprint_300` target: `300`; `full_1000` target: `1000` |
| **Upgrade Cap** | `upgradeLevel <= currentCubeLevel` | Enforced across `x1`, `x10`, `x25`, and `MAX` via `getEffectiveBulkCount` |
| **Upgrade Cost** | `10 * (1.03^L / 1.005^discount) * ((1.03^k - 1) / 0.03)` | `shopDiscount` uses `1.005^d` so high-level costs never collapse to 10 |
| **Damage** | `1.01^damage * weapon.damageMult * prestigeMult * crit * fracture` | `katana` adds `+0.2%` cube max HP; `railgun` transfers `100%` overkill |
| **Tiered Crits** | `prob = 0.01 * critChance`, `mult = baseCrit * 1.01^critDamage * 2^(tier - 1)` | Overflow past `100%` upgrades crit tiers (`Gold` → `Red` → `Purple` → `Cyan`) |
| **Coin Drop** | `prob = 0.5 + 0.01 * coinDrop + bonusProb` | `rollCoinDrops` grants `floor(prob)` guaranteed + fractional roll |
| **Coin Value** | `1.01^(level - 1) * 1.005^purity * sqrt(prestigeMult) * weapon.coinMult` | `rifle` (`0.35`) and `shotgun` (`0.22`) normalize multi-hit coin output |
| **Prestige (Overclock)** | `prestigeMult = 1.18^charges * (1 + 0.05 * overclockPower)` | Requires `+20` levels above previous prestige; preserves `overclockPower` and `ownedPassives` (with levels) |

## Verification & Persistence

1. On load, `GameIsland.astro` requests `/api/runs/token` to obtain an HMAC-signed `runToken` bound to `mode`, `seed`, and `issuedAt` (4-hour window).
2. On victory, the client computes a canonical SHA-256 digest (`computeClientRunDigest`) over telemetry (`mode`, `roomCode`, `playerName`, `seed`, `timeMs`, `peakDps`, `prestiges`, `weaponUsed`, `passives`, `finalLevel`, `totalDamage`).
3. `validateRunSubmission` in `src/engine/RunVerifier.ts` rejects tampered digests, impossible times (`< 10s` Sprint / `< 30s` Marathon), invalid passives/weapons, or `totalDamage < getCumulativeHp(mode) * 0.9`.
4. Verified runs are persisted in `src/db/runs.ts` and queried via composite indexes `idx_leaderboard_global` and `idx_leaderboard_room`.

## Verification Checklist

- [ ] `npm test` passes all unit and SQLite integration tests.
- [ ] `npm run check` reports 0 errors.
- [ ] `npm run build` produces the SSR server bundle without warnings.
