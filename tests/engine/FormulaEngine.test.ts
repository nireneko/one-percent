import { describe, expect, it } from 'vitest';
import {
  calculatePrestigeGain,
  getCoinDropProbability,
  getCoinValue,
  getCritMultiplier,
  getCritProbability,
  getCubeMaxHp,
  getCumulativeHp,
  getMaxAffordableCount,
  getModeTargetLevel,
  getPrestigeMultiplier,
  getUpgradeCost,
  resolveCritTier,
  rollCoinDrops,
} from '../../src/engine/FormulaEngine';

describe('FormulaEngine — 1% Rule & Modes', () => {
  it('returns target levels 300 for sprint_300 and 1000 for full_1000', () => {
    expect(getModeTargetLevel('sprint_300')).toBe(300);
    expect(getModeTargetLevel('full_1000')).toBe(1000);
  });

  it('computes cube HP as 20 * 1.01^(n-1) with 3x final boss multiplier', () => {
    expect(getCubeMaxHp(1, 'sprint_300')).toBeCloseTo(20, 6);
    expect(getCubeMaxHp(2, 'sprint_300')).toBeCloseTo(20.2, 6);
    // Level 300 final boss in sprint: 20 * 1.01^299 * 3 (~1175.05)
    expect(getCubeMaxHp(300, 'sprint_300')).toBeCloseTo(20 * 1.01 ** 299 * 3, 2);
    // Level 300 in full_1000 is NOT the final boss
    expect(getCubeMaxHp(300, 'full_1000')).toBeCloseTo(20 * 1.01 ** 299, 2);
    // Level 1000 final boss in full_1000: 20 * 1.01^999 * 3 (~1,245,156)
    expect(getCubeMaxHp(1000, 'full_1000')).toBeCloseTo(20 * 1.01 ** 999 * 3, 0);
  });

  it('matches cumulative HP totals from PRD (~37,576 Sprint and ~41,916,300 Full)', () => {
    expect(Math.floor(getCumulativeHp('sprint_300'))).toBe(37576);
    expect(Math.abs(getCumulativeHp('full_1000') - 41916300)).toBeLessThan(20);
  });
});

describe('FormulaEngine — Bulk Upgrade Costs & Shop Discount', () => {
  it('calculates geometric series cost starting at 10 coins and +1% per level', () => {
    expect(getUpgradeCost(0, 1, 0)).toBeCloseTo(10, 6);
    expect(getUpgradeCost(1, 1, 0)).toBeCloseTo(10.1, 6);
    expect(getUpgradeCost(0, 10, 0)).toBeCloseTo(10 * ((1.01 ** 10 - 1) / 0.01), 6);
  });

  it('applies shop discount divisor 1.01^d', () => {
    const full = getUpgradeCost(10, 5, 0);
    const discounted = getUpgradeCost(10, 5, 20);
    expect(discounted).toBeCloseTo(full / 1.01 ** 20, 6);
  });

  it('computes max affordable levels accurately', () => {
    const costFor15 = getUpgradeCost(5, 15, 3);
    expect(getMaxAffordableCount(5, costFor15, 3)).toBe(15);
    expect(getMaxAffordableCount(5, costFor15 - 0.01, 3)).toBe(14);
    expect(getMaxAffordableCount(0, 9.99, 0)).toBe(0);
  });
});

describe('FormulaEngine — Coin Drop Overflow & Coin Value', () => {
  it('starts coin drop at 50% and overflows guaranteed coins above 100%', () => {
    expect(getCoinDropProbability(0)).toBeCloseTo(0.5, 6);
    expect(getCoinDropProbability(50)).toBeCloseTo(1.0, 6);
    expect(getCoinDropProbability(175)).toBeCloseTo(2.25, 6);

    // 2.25 -> 2 guaranteed + 25% chance for 3rd
    expect(rollCoinDrops(2.25, () => 0.1)).toBe(3);
    expect(rollCoinDrops(2.25, () => 0.5)).toBe(2);
  });

  it('computes coin value with level, purity, prestige, and weapon multiplier', () => {
    const val = getCoinValue(10, 5, 1.5, 1.25);
    expect(val).toBeCloseTo(1.0 * 1.01 ** 9 * 1.01 ** 5 * 1.5 * 1.25, 6);
  });
});

describe('FormulaEngine — Tiered Crit Overflow', () => {
  it('scales crit probability +1% additive and multiplier 2.0 * 1.01^d', () => {
    expect(getCritProbability(0)).toBe(0);
    expect(getCritProbability(150)).toBeCloseTo(1.5, 6);
    expect(getCritMultiplier(0)).toBeCloseTo(2.0, 6);
    expect(getCritMultiplier(10, 3.0)).toBeCloseTo(3.0 * 1.01 ** 10, 6);
  });

  it('resolves Tier 0..4+ colors and multipliers accurately', () => {
    const t0 = resolveCritTier(0.4, 0, () => 0.8);
    expect(t0).toMatchObject({ tier: 0, color: '#FFFFFF', multiplier: 1.0 });

    const t1 = resolveCritTier(0.4, 0, () => 0.2);
    expect(t1).toMatchObject({ tier: 1, color: '#FFD700', multiplier: 2.0 });

    // 150% crit -> 50% Tier 2 (#FF3333, M*2), 50% Tier 1
    const t2 = resolveCritTier(1.5, 0, () => 0.2);
    expect(t2).toMatchObject({ tier: 2, color: '#FF3333', multiplier: 4.0 });

    // 250% crit -> 50% Tier 3 (#B026FF, M*4)
    const t3 = resolveCritTier(2.5, 0, () => 0.2);
    expect(t3).toMatchObject({ tier: 3, color: '#B026FF', multiplier: 8.0 });

    // 350% crit -> 50% Tier 4 (#00F0FF, M*8)
    const t4 = resolveCritTier(3.5, 0, () => 0.2);
    expect(t4).toMatchObject({ tier: 4, color: '#00F0FF', multiplier: 16.0 });
  });
});

describe('FormulaEngine — Balanced Prestige Overclock', () => {
  it('enforces +20 levels above immediate previous prestige', () => {
    expect(calculatePrestigeGain(19, 0, 0).canPrestige).toBe(false);
    expect(calculatePrestigeGain(20, 0, 0).canPrestige).toBe(true);
    expect(calculatePrestigeGain(65, 100, 50).canPrestige).toBe(false);
    expect(calculatePrestigeGain(70, 100, 50).canPrestige).toBe(true);
  });

  it('awards 100% record charges per 10 new levels and 25% repeat charges per 40 old levels', () => {
    const first = calculatePrestigeGain(100, 0, 0);
    expect(first).toEqual({
      canPrestige: true,
      recordCharges: 10,
      repeatCharges: 0,
      totalGain: 10,
    });

    // Historical max was 100, prev prestige 60, now at 140 -> 40 new levels (4 record) + 100 old levels (2 repeat)
    const second = calculatePrestigeGain(140, 100, 60);
    expect(second).toEqual({
      canPrestige: true,
      recordCharges: 4,
      repeatCharges: 2,
      totalGain: 6,
    });
  });

  it('computes prestige multiplier 1.01^B_total with optional Overclock Power node', () => {
    expect(getPrestigeMultiplier(110, 0)).toBeCloseTo(1.01 ** 110, 6);
    expect(getPrestigeMultiplier(160, 0)).toBeCloseTo(1.01 ** 160, 6);
    expect(getPrestigeMultiplier(160, 10)).toBeGreaterThan(getPrestigeMultiplier(160, 0));
  });
});
