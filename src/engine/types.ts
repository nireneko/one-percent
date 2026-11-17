export type GameMode = 'sprint_300' | 'full_1000';

export type WeaponId = 'pistol' | 'rifle' | 'shotgun' | 'katana' | 'railgun';

export type PassiveId =
  | 'meteor'
  | 'lightning'
  | 'seismic'
  | 'nanobots'
  | 'singularity'
  | 'laser'
  | 'echo'
  | 'geode';

export type UpgradeId =
  | 'damage'
  | 'fireRate'
  | 'critChance'
  | 'critDamage'
  | 'coinDrop'
  | 'coinPurity'
  | 'shopDiscount'
  | 'overclockPower';

export type BulkAmount = 1 | 10 | 25 | 'MAX';

export interface CritRoll {
  tier: number;
  label: string;
  color: string;
  multiplier: number;
}

export interface WeaponDefinition {
  id: WeaponId;
  name: string;
  shortDesc: string;
  unlockLevel: Record<GameMode, number>;
  damageMult: number;
  fireRate: number;
  pellets: number;
  baseCritMult: number;
  coinMult: number;
  maxHpPercentBonus: number;
  overkillTransfer: boolean;
  accentColor: string;
}

export interface PassiveDefinition {
  id: PassiveId;
  name: string;
  shortDesc: string;
  accentColor: string;
  intervalSeconds: number;
}

export interface OwnedPassive {
  id: PassiveId;
  level: number;
}

export interface PendingDraft {
  triggerLevel: number;
  choices: PassiveDefinition[];
}

export interface VisualHitEvent {
  type: 'hit';
  damage: number;
  critTier: number;
  color: string;
  coinsDropped: number;
  source: 'weapon' | 'manual' | 'passive' | 'echo';
  passiveId?: PassiveId;
  xOffset: number;
  yOffset: number;
}

export interface VisualFxEvent {
  type: 'meteor' | 'lightning' | 'seismic' | 'singularity' | 'laser' | 'geode_shatter' | 'level_up' | 'prestige';
  level?: number;
  xOffset?: number;
}

export type EngineVisualEvent = VisualHitEvent | VisualFxEvent;

export interface GameSnapshot {
  mode: GameMode;
  targetLevel: number;
  seed: number;
  level: number;
  maxHistoricalLevel: number;
  prevPrestigeLevel: number;
  cubeHp: number;
  cubeMaxHp: number;
  isFinalBoss: boolean;
  coins: number;
  totalCoinsEarned: number;
  totalDamage: number;
  elapsedMs: number;
  currentDps: number;
  peakDps: number;
  prestiges: number;
  overclockCharges: number;
  prestigeMultiplier: number;
  canPrestige: boolean;
  pendingPrestigeGain: {
    recordCharges: number;
    repeatCharges: number;
    totalGain: number;
  };
  equippedWeapon: WeaponId;
  unlockedWeapons: WeaponId[];
  upgrades: Record<UpgradeId, number>;
  ownedPassives: OwnedPassive[];
  pendingDraft: PendingDraft | null;
  geodeReady: boolean;
  fracturedRemaining: number;
  singularityStoredDamage: number;
  laserStacks: number;
  victory: boolean;
  visualEvents: EngineVisualEvent[];
}

export type LeaderboardPeriod = 'all' | 'weekly' | 'monthly';

export interface RunSubmissionInput {
  mode: GameMode;
  roomCode: string | null;
  playerName: string;
  seed: number;
  timeMs: number;
  peakDps: number;
  prestiges: number;
  weaponUsed: WeaponId;
  passives: readonly (PassiveId | OwnedPassive)[];
  upgrades?: Partial<Record<UpgradeId, number>>;
  finalLevel: number;
  totalDamage: number;
  digest: string;
  runToken?: string;
}
