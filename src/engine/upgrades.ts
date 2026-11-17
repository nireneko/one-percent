import type { UpgradeId } from './types';

export const UPGRADE_IDS: readonly UpgradeId[] = [
  'damage',
  'fireRate',
  'critChance',
  'critDamage',
  'coinDrop',
  'coinPurity',
  'shopDiscount',
  'overclockPower',
];

export const UPGRADE_LABELS: Record<UpgradeId, string> = {
  damage: 'Daño +1%',
  fireRate: 'Cadencia +1%',
  critChance: 'Prob. Crítico',
  critDamage: 'Daño Crítico',
  coinDrop: 'Drop Monedas',
  coinPurity: 'Pureza Moneda',
  shopDiscount: 'Descuento Tienda',
  overclockPower: 'Pot. Overclock',
};

const UPGRADE_SET = new Set<UpgradeId>(UPGRADE_IDS);

export function isValidUpgradeId(id: string): id is UpgradeId {
  return UPGRADE_SET.has(id as UpgradeId);
}
