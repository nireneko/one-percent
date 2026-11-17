# ADR 0001: Deterministic Client Engine and Run Verification

- **Status:** Accepted
- **Date:** 2026-11-17

## Context

An incremental speedrun game requires crisp `120 Hz` responsiveness for manual clicks, touch-hold bursts, particle feedback, and sub-second cube breaks, while still supporting competitive leaderboards and private seeded rooms.

## Decision

Run the full simulation (`GameLoop`, `FormulaEngine`, `prng`) deterministically in the browser using fixed `1/120s` timesteps (`clampedDt <= 0.25s`) and seeded PRNG (`deriveSeed(seed, level)` for passive drafts), and validate submitted runs server-side in `RunVerifier.ts` using:

1. An HMAC-SHA256 `runToken` issued at run start bound to `(mode, seed, issuedAt)`.
2. A canonical SHA-256 `digest` over the final run telemetry.
3. Physical plausibility bounds: minimum completion times (`10_000 ms` Sprint / `30_000 ms` Marathon), valid weapon/passive IDs, and `totalDamage >= getCumulativeHp(mode) * 0.9`.

## Consequences

- **Positive:** Zero network latency during gameplay, deterministic seeded passive drafts for fair room races, and lightweight stateless server verification.
- **Negative:** Client-side state is not re-simulated tick-by-tick on the server; `getCumulativeHp` in `FormulaEngine.ts` must stay synchronized with cube HP math so `RunVerifier` thresholds remain accurate.
