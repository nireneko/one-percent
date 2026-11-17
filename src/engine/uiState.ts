import {
  getCoinPurityMultiplier,
  getEffectiveBulkCount,
  getShopDiscountDivisor,
  getUpgradeCost,
} from './FormulaEngine';
import type { BulkAmount, OwnedPassive, UpgradeId, WeaponId } from './types';

export interface UpgradeDisplayState {
  atCap: boolean;
  count: number;
  cost: number;
  affordable: boolean;
}

export function getUpgradeDisplayState(
  currentLevel: number,
  coins: number,
  discount: number,
  pack: BulkAmount,
  maxLevelCap: number
): UpgradeDisplayState {
  const remaining = Math.max(0, maxLevelCap - currentLevel);
  if (remaining <= 0) {
    return { atCap: true, count: 0, cost: 0, affordable: false };
  }
  const effective = getEffectiveBulkCount(currentLevel, coins, discount, pack, maxLevelCap);
  const count = pack === 'MAX' ? Math.max(1, effective) : Math.min(pack, remaining);
  const cost = getUpgradeCost(currentLevel, count, discount);
  return {
    atCap: false,
    count,
    cost,
    affordable: effective > 0,
  };
}

export function formatUpgradeStatValue(id: UpgradeId, level: number): string {
  switch (id) {
    case 'damage':
    case 'fireRate':
      return `${(1.01 ** level).toFixed(2)}x`;
    case 'critChance':
      return `${level}%`;
    case 'critDamage':
      return `${(2 * 1.01 ** level).toFixed(2)}x`;
    case 'coinDrop':
      return `${50 + level}%`;
    case 'coinPurity':
      return `${getCoinPurityMultiplier(level).toFixed(2)}x`;
    case 'shopDiscount':
      return `/${getShopDiscountDivisor(level).toFixed(2)}`;
    case 'overclockPower':
      return `+${level * 5}%`;
  }
}

export function formatUpgradeStatPreview(
  id: UpgradeId,
  currentLevel: number,
  nextCount: number,
  atCap: boolean
): string {
  const current = formatUpgradeStatValue(id, currentLevel);
  if (atCap || nextCount <= 0) {
    return current;
  }
  const next = formatUpgradeStatValue(id, currentLevel + nextCount);
  if (next === current) {
    return current;
  }
  return `${current} → ${next}`;
}

export function computeNewlyUnlockedWeapons(
  unlockedWeapons: readonly WeaponId[],
  equippedWeapon: WeaponId,
  seenWeapons: ReadonlySet<WeaponId>
): { newlyUnlocked: WeaponId[]; nextSeen: Set<WeaponId> } {
  const nextSeen = new Set<WeaponId>(seenWeapons);
  nextSeen.add(equippedWeapon);

  const newlyUnlocked = unlockedWeapons.filter((w) => !nextSeen.has(w));
  return { newlyUnlocked, nextSeen };
}

export function isDraftInputGuardActive(
  openedAtMs: number,
  nowMs: number,
  guardMs = 280
): boolean {
  if (openedAtMs <= 0) return false;
  return nowMs - openedAtMs < guardMs;
}

export function buildPassivesDomSignature(ownedPassives: readonly OwnedPassive[]): string {
  return ownedPassives.map((p) => p.id).join(',');
}
