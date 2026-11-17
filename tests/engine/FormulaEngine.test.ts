import { describe, expect, it } from 'vitest';
import {
  calculatePrestigeGain,
  getCoinDropProbability,
  getCoinPurityMultiplier,
  getCoinValue,
  getCritMultiplier,
  getCritProbability,
  getCubeMaxHp,
  getCumulativeHp,
  getEffectiveBulkCount,
  getMaxAffordableCount,
  getModeTargetLevel,
  getPrestigeCoinMultiplier,
  getPrestigeMultiplier,
  getShopDiscountDivisor,
  getUpgradeCost,
  resolveCritTier,
  rollCoinDrops,
} from '../../src/engine/FormulaEngine';

describe('FormulaEngine — 1% Rule & Modes', () => {
  it('returns target levels 300 for sprint_300 and 1000 for full_1000', () => {
    expect(getModeTargetLevel('sprint_300')).toBe(300);
    expect(getModeTargetLevel('full_1000')).toBe(1000);
  });

  it('computes cube HP as 8 * 1.039^(n-1) with 3x final boss multiplier', () => {
    expect(getCubeMaxHp(1, 'sprint_300')).toBeCloseTo(8, 6);
    expect(getCubeMaxHp(2, 'sprint_300')).toBeCloseTo(8 * 1.039, 6);
    expect(getCubeMaxHp(300, 'sprint_300')).toBeCloseTo(8 * 1.039 ** 299 * 3, 2);
    expect(getCubeMaxHp(300, 'full_1000')).toBeCloseTo(8 * 1.039 ** 299, 2);
    expect(getCubeMaxHp(1000, 'full_1000')).toBeCloseTo(8 * 1.039 ** 999 * 3, 0);
  });

  it('computes cumulative HP totals matching the geometric series', () => {
    expect(getCumulativeHp('sprint_300')).toBeCloseTo(8 * ((1.039 ** 300 - 1) / 0.039), 2);
    const expectedFull = 8 * ((1.039 ** 1000 - 1) / 0.039);
    expect(getCumulativeHp('full_1000') / expectedFull).toBeCloseTo(1, 10);
  });
});

describe('FormulaEngine — Bulk Upgrade Costs, Cap & Shop Discount', () => {
  it('calculates geometric series cost starting at 10 coins and +3% per level', () => {
    expect(getUpgradeCost(0, 1, 0)).toBeCloseTo(10, 6);
    expect(getUpgradeCost(1, 1, 0)).toBeCloseTo(10 * 1.03, 6);
    expect(getUpgradeCost(0, 10, 0)).toBeCloseTo(10 * ((1.03 ** 10 - 1) / 0.03), 6);
  });

  it('applies shop discount divisor 1.005^d without cancelling cost growth', () => {
    const full = getUpgradeCost(10, 5, 0);
    const discounted = getUpgradeCost(10, 5, 20);
    expect(discounted).toBeCloseTo(full / getShopDiscountDivisor(20), 6);
    expect(getShopDiscountDivisor(20)).toBeCloseTo(1.005 ** 20, 6);
  });

  it('computes max affordable levels accurately', () => {
    const costFor15 = getUpgradeCost(5, 15, 3);
    expect(getMaxAffordableCount(5, costFor15, 3)).toBe(15);
    expect(getMaxAffordableCount(5, costFor15 - 0.01, 3)).toBe(14);
    expect(getMaxAffordableCount(0, 9.99, 0)).toBe(0);
  });

  it('clamps bulk counts (1, 10, 25, MAX) to maxLevelCap', () => {
    expect(getEffectiveBulkCount(10, 1e9, 0, 1, 10)).toBe(0);
    expect(getEffectiveBulkCount(7, 1e9, 0, 10, 10)).toBe(3);
    expect(getEffectiveBulkCount(7, 1e9, 0, 25, 10)).toBe(3);
    expect(getEffectiveBulkCount(7, 1e9, 0, 'MAX', 10)).toBe(3);
    expect(getEffectiveBulkCount(15, 1e9, 0, 25, 10)).toBe(0);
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

  it('computes coin value with level, purity (1.005^p), prestige, and weapon multiplier', () => {
    const val = getCoinValue(10, 5, 1.5, 1.25);
    expect(val).toBeCloseTo(1.0 * 1.01 ** 9 * getCoinPurityMultiplier(5) * 1.5 * 1.25, 6);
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

  it('computes prestige multiplier 1.18^B_total * (1 + 0.05*OC) and softer coin multiplier', () => {
    expect(getPrestigeMultiplier(10, 0)).toBeCloseTo(1.18 ** 10, 6);
    expect(getPrestigeMultiplier(20, 0)).toBeCloseTo(1.18 ** 20, 6);
    expect(getPrestigeMultiplier(20, 10)).toBeCloseTo(1.18 ** 20 * 1.5, 6);
    expect(getPrestigeCoinMultiplier(20, 10)).toBeCloseTo(Math.sqrt(1.18 ** 20 * 1.5), 6);
  });
});
