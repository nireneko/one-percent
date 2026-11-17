import type { RngFn } from './prng';
import type { CritRoll, GameMode } from './types';

const RATE = 1.01;
const BASE_HP = 20;
const BASE_UPGRADE_COST = 10;

export function getModeTargetLevel(mode: GameMode): number {
  return mode === 'sprint_300' ? 300 : 1000;
}

export function getCubeMaxHp(level: number, mode: GameMode): number {
  const target = getModeTargetLevel(mode);
  const base = BASE_HP * RATE ** (Math.max(1, level) - 1);
  return level === target ? base * 3 : base;
}

export function getCumulativeHp(mode: GameMode): number {
  const n = getModeTargetLevel(mode);
  return BASE_HP * ((RATE ** n - 1) / 0.01);
}

export function getUpgradeCost(currentLevel: number, count: number, discountLevel: number): number {
  if (count <= 0) return 0;
  const firstCost = BASE_UPGRADE_COST * (RATE ** currentLevel / RATE ** discountLevel);
  return firstCost * ((RATE ** count - 1) / 0.01);
}

export function getMaxAffordableCount(
  currentLevel: number,
  coins: number,
  discountLevel: number
): number {
  const firstCost = BASE_UPGRADE_COST * (RATE ** currentLevel / RATE ** discountLevel);
  if (coins < firstCost || firstCost <= 0) return 0;

  const ratio = 1 + (coins * 0.01) / firstCost;
  let k = Math.floor(Math.log(ratio) / Math.log(RATE));
  if (k < 0) k = 0;

  // Guard against floating-point rounding near exact boundaries
  while (getUpgradeCost(currentLevel, k + 1, discountLevel) <= coins + 1e-9) {
    k++;
  }
  while (k > 0 && getUpgradeCost(currentLevel, k, discountLevel) > coins + 1e-9) {
    k--;
  }
  return k;
}

export function getCoinDropProbability(coinDropLevel: number, bonusProb = 0): number {
  return 0.5 + 0.01 * coinDropLevel + bonusProb;
}

export function rollCoinDrops(probability: number, rng: RngFn): number {
  if (probability <= 0) return 0;
  const guaranteed = Math.floor(probability);
  const fractional = probability - guaranteed;
  return guaranteed + (rng() < fractional ? 1 : 0);
}

export function getCoinValue(
  level: number,
  purityLevel: number,
  prestigeMultiplier: number,
  weaponCoinMult = 1
): number {
  return 1.0 * RATE ** (Math.max(1, level) - 1) * RATE ** purityLevel * prestigeMultiplier * weaponCoinMult;
}

export function getCritProbability(critChanceLevel: number): number {
  return 0.01 * critChanceLevel;
}

export function getCritMultiplier(critDamageLevel: number, weaponBaseCritMult = 2.0): number {
  return weaponBaseCritMult * RATE ** critDamageLevel;
}

const CRIT_TIER_METADATA: Record<number, { label: string; color: string }> = {
  0: { label: 'Normal', color: '#FFFFFF' },
  1: { label: 'Crítico', color: '#FFD700' },
  2: { label: 'Súper Crítico', color: '#FF3333' },
  3: { label: 'Híper Crítico', color: '#B026FF' },
};

export function resolveCritTier(
  critProbability: number,
  critDamageLevel: number,
  rng: RngFn,
  weaponBaseCritMult = 2.0
): CritRoll {
  if (critProbability <= 0) {
    return { tier: 0, label: 'Normal', color: '#FFFFFF', multiplier: 1.0 };
  }

  const baseTier = Math.floor(critProbability);
  const fractional = critProbability - baseTier;
  const tier = rng() < fractional ? baseTier + 1 : baseTier;

  if (tier <= 0) {
    return { tier: 0, label: 'Normal', color: '#FFFFFF', multiplier: 1.0 };
  }

  const mCrit = getCritMultiplier(critDamageLevel, weaponBaseCritMult);
  const multiplier = mCrit * 2 ** (tier - 1);
  const meta = CRIT_TIER_METADATA[tier] ?? {
    label: 'Crítico Singularidad',
    color: '#00F0FF',
  };

  return {
    tier,
    label: meta.label,
    color: meta.color,
    multiplier,
  };
}

export function calculatePrestigeGain(
  currentLevel: number,
  maxHistoricalLevel: number,
  prevPrestigeLevel: number
): {
  canPrestige: boolean;
  recordCharges: number;
  repeatCharges: number;
  totalGain: number;
} {
  const canPrestige = currentLevel - prevPrestigeLevel >= 20;
  const recordLevels = Math.max(0, currentLevel - maxHistoricalLevel);
  const repeatLevels = Math.min(currentLevel, maxHistoricalLevel);

  const recordCharges = Math.floor(recordLevels / 10);
  const repeatCharges = Math.floor(repeatLevels / 40);

  return {
    canPrestige,
    recordCharges,
    repeatCharges,
    totalGain: recordCharges + repeatCharges,
  };
}

export function getPrestigeMultiplier(totalCharges: number, overclockPowerLevel = 0): number {
  const effectiveCharges = totalCharges * (1 + 0.05 * overclockPowerLevel);
  return RATE ** effectiveCharges;
}
