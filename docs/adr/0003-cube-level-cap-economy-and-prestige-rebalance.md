# ADR 0003: Cube-Level Upgrade Cap, Economy, and Prestige Rebalance

- **Status:** Accepted
- **Date:** 2026-11-17

## Context

Playtesting revealed three systemic balance issues in the original `1.01`-everywhere formulas:

1. **Exponential economy exploit:** Coins are awarded per hit. Ignoring `damage` and stacking `coinDrop`, `coinPurity`, and `fireRate` allowed farming unbounded coins on low-level cubes, then dumping into `damage` to one-shot from cube 50 to 1000 in ~5 minutes.
2. **Irrelevant Prestige:** `1.01^charges` gave negligible gain (~12% at level 100), and clearing `ownedPassives` made resetting slower than pushing straight through.
3. **Compounding economy leaks:** `shopDiscount` (`1.015^L`) canceled out `COST_RATE` (`1.015^L`) at the level cap, `overclockPower` sat inside the `1.18` exponent (`1.18^(charges * (1 + 0.05 * lvl))`), `rifle`/`shotgun` gave `4x`/`6x` coin rolls, and pure-damage passives (`laser`, `seismic`, `singularity`) rolled coin drops.

## Decision

1. **Strict Cube-Level Cap:** Cap all upgrades and passive upgrades to `currentCubeLevel` via `getEffectiveBulkCount` across `x1`, `x10`, `x25`, and `MAX` purchases.
2. **Separated Scaling Rates:** Set `BASE_HP = 8`, `HP_RATE = 1.039`, `COST_RATE = 1.03`, `DISCOUNT_RATE = 1.005`, `PURITY_RATE = 1.005`, and `PRESTIGE_RATE = 1.18`.
3. **Prestige & Passives:** Preserve `ownedPassives` and their levels across Prestige (resetting `draftTriggeredLevels` so remaining passives can be drafted on subsequent runs), move `overclockPower` outside the exponent (`1.18^charges * (1 + 0.05 * overclockPower)`), and apply `Math.sqrt(prestigeMult)` to coin value.
4. **Normalized Coin Drops:** Set `coinMult` to `0.35` (`rifle`) and `0.22` (`shotgun`), and disable per-hit coin drops on pure-damage passives (`seismic`, `singularity`, `laser`).

## Consequences

- **Positive:** Prevents low-cube farming exploits, keeps upgrade costs proportional to income up to level 1000, and makes Prestige + kept passives essential for efficient ~10-minute `full_1000` runs (~20–25 min casual).
- **Negative:** Changing `HP_RATE` raised `getCumulativeHp`, requiring updated `totalDamage` fixtures in `RunVerifier.test.ts` and `sqlite-api.test.ts`.
