import type { GameMode, WeaponDefinition, WeaponId } from './types';

export const WEAPONS: readonly WeaponDefinition[] = [
  {
    id: 'pistol',
    name: 'Pistola Táctica',
    shortDesc: 'Daño 1.0x · 1.0 disp/s · Equilibrada',
    unlockLevel: { sprint_300: 1, full_1000: 1 },
    damageMult: 1.0,
    fireRate: 1.0,
    pellets: 1,
    baseCritMult: 2.0,
    coinMult: 1.0,
    maxHpPercentBonus: 0,
    overkillTransfer: false,
    accentColor: '#94a3b8',
  },
  {
    id: 'rifle',
    name: 'Fusil de Asalto',
    shortDesc: 'Daño 0.35x · 4.0 disp/s · 4x impactos/monedas',
    unlockLevel: { sprint_300: 35, full_1000: 50 },
    damageMult: 0.35,
    fireRate: 4.0,
    pellets: 1,
    baseCritMult: 2.0,
    coinMult: 1.0,
    maxHpPercentBonus: 0,
    overkillTransfer: false,
    accentColor: '#38bdf8',
  },
  {
    id: 'shotgun',
    name: 'Escopeta de Fragmentos',
    shortDesc: '6 perdigones de 0.28x · Roll independiente',
    unlockLevel: { sprint_300: 80, full_1000: 150 },
    damageMult: 0.28,
    fireRate: 1.0,
    pellets: 6,
    baseCritMult: 2.0,
    coinMult: 1.0,
    maxHpPercentBonus: 0,
    overkillTransfer: false,
    accentColor: '#fb923c',
  },
  {
    id: 'katana',
    name: 'Katana Monomolecular',
    shortDesc: 'Daño 2.2x · Crítico 3.0x · +0.2% HP máx.',
    unlockLevel: { sprint_300: 140, full_1000: 300 },
    damageMult: 2.2,
    fireRate: 1.0,
    pellets: 1,
    baseCritMult: 3.0,
    coinMult: 1.0,
    maxHpPercentBonus: 0.002,
    overkillTransfer: false,
    accentColor: '#e879f9',
  },
  {
    id: 'railgun',
    name: 'Cañón de Riel "1%"',
    shortDesc: 'Daño 6.0x · +25% moneda · 100% Overkill',
    unlockLevel: { sprint_300: 210, full_1000: 550 },
    damageMult: 6.0,
    fireRate: 1.0,
    pellets: 1,
    baseCritMult: 2.0,
    coinMult: 1.25,
    maxHpPercentBonus: 0,
    overkillTransfer: true,
    accentColor: '#00f0ff',
  },
];

const WEAPON_MAP = new Map<WeaponId, WeaponDefinition>(WEAPONS.map((w) => [w.id, w]));

export function getWeaponById(id: WeaponId): WeaponDefinition {
  return WEAPON_MAP.get(id) ?? WEAPONS[0];
}

export function getUnlockedWeapons(maxLevelReached: number, mode: GameMode): WeaponDefinition[] {
  return WEAPONS.filter((w) => maxLevelReached >= w.unlockLevel[mode]);
}

export function isWeaponUnlocked(id: WeaponId, maxLevelReached: number, mode: GameMode): boolean {
  return maxLevelReached >= getWeaponById(id).unlockLevel[mode];
}
