import {
  calculatePrestigeGain,
  getCoinDropProbability,
  getCoinValue,
  getCritProbability,
  getCubeMaxHp,
  getEffectiveBulkCount,
  getModeTargetLevel,
  getPrestigeCoinMultiplier,
  getPrestigeMultiplier,
  getUpgradeCost,
  resolveCritTier,
  rollCoinDrops,
} from './FormulaEngine';
import { PASSIVES, rollPassiveDraft } from './passives';
import { createRng, deriveSeed, type RngFn } from './prng';
import type {
  BulkAmount,
  EngineVisualEvent,
  GameMode,
  GameSnapshot,
  OwnedPassive,
  PassiveId,
  PendingDraft,
  UpgradeId,
  WeaponId,
} from './types';
import { getUnlockedWeapons, getWeaponById, isWeaponUnlocked } from './weapons';

const FIXED_DT = 1 / 120;
const HOLD_ATTACK_RATE = 2.5;
const ECHO_DELAY_SECONDS = 0.15;

export interface GameLoopOptions {
  mode: GameMode;
  seed: number;
}

interface ScheduledEcho {
  remainingSec: number;
  weaponId: WeaponId;
}

export class GameLoop {
  private readonly mode: GameMode;
  private readonly targetLevel: number;
  private readonly seed: number;
  private rng: RngFn;

  private level = 1;
  private maxHistoricalLevel = 0;
  private prevPrestigeLevel = 0;
  private maxRunLevelReached = 1;
  private cubeMaxHp: number;
  private cubeHp: number;

  private coins = 0;
  private totalCoinsEarned = 0;
  private totalDamage = 0;
  private elapsedMs = 0;
  private victory = false;

  private prestiges = 0;
  private overclockCharges = 0;

  private equippedWeapon: WeaponId = 'pistol';
  private upgrades: Record<UpgradeId, number> = {
    damage: 0,
    fireRate: 0,
    critChance: 0,
    critDamage: 0,
    coinDrop: 0,
    coinPurity: 0,
    shopDiscount: 0,
    overclockPower: 0,
  };

  private ownedPassives = new Map<PassiveId, number>();
  private draftTriggeredLevels = new Set<number>();
  private pendingDraft: PendingDraft | null = null;

  private accumulatorSec = 0;
  private weaponCooldownSec = 0;
  private holdCooldownSec = 0;
  private holdingCube = false;

  private passiveTimers: Record<PassiveId, number> = {
    meteor: 8,
    lightning: 4,
    seismic: 1,
    nanobots: 0.5,
    singularity: 10,
    laser: 0.25,
    echo: 0,
    geode: 12,
  };

  private fracturedRemaining = 0;
  private singularityStoredDamage = 0;
  private laserStacks = 0;
  private geodeReady = false;
  private echoQueue: ScheduledEcho[] = [];

  private dpsWindow: Array<{ timeMs: number; damage: number }> = [];
  private currentDps = 0;
  private peakDps = 0;
  private visualEvents: EngineVisualEvent[] = [];

  constructor(options: GameLoopOptions) {
    this.mode = options.mode;
    this.targetLevel = getModeTargetLevel(options.mode);
    this.seed = options.seed;
    this.rng = createRng(options.seed);
    this.cubeMaxHp = getCubeMaxHp(1, this.mode);
    this.cubeHp = this.cubeMaxHp;
  }

  public grantDebugCoinsForTest(amount: number): void {
    this.coins += amount;
    this.totalCoinsEarned += amount;
  }

  public setHoldingCube(holding: boolean): void {
    this.holdingCube = holding;
  }

  public triggerManualClick(): void {
    if (this.victory || this.pendingDraft) return;
    this.executeWeaponAttack(this.equippedWeapon, 'manual', true);
  }

  public step(dtSeconds: number): void {
    if (this.victory || this.pendingDraft || dtSeconds <= 0) return;

    const clampedDt = Math.min(dtSeconds, 0.25);
    this.accumulatorSec += clampedDt;

    while (this.accumulatorSec >= FIXED_DT) {
      this.accumulatorSec -= FIXED_DT;
      if (this.victory || this.pendingDraft) break;
      this.tickFixed(FIXED_DT);
    }

    this.recomputeDps();
  }

  private tickFixed(dt: number): void {
    this.elapsedMs += dt * 1000;

    if (this.fracturedRemaining > 0) {
      this.fracturedRemaining = Math.max(0, this.fracturedRemaining - dt);
    }

    // Echo temporal delayed shots
    if (this.echoQueue.length > 0) {
      const remaining: ScheduledEcho[] = [];
      for (const item of this.echoQueue) {
        item.remainingSec -= dt;
        if (item.remainingSec <= 0) {
          this.executeWeaponAttack(item.weaponId, 'echo', false);
        } else {
          remaining.push(item);
        }
      }
      this.echoQueue = remaining;
    }

    // Automatic weapon fire
    const weapon = getWeaponById(this.equippedWeapon);
    const effectiveRate = weapon.fireRate * 1.01 ** this.upgrades.fireRate;
    const shotInterval = 1 / Math.max(0.1, effectiveRate);
    this.weaponCooldownSec -= dt;
    while (this.weaponCooldownSec <= 0 && !this.victory && !this.pendingDraft) {
      this.weaponCooldownSec += shotInterval;
      this.executeWeaponAttack(this.equippedWeapon, 'weapon', true);
    }

    // Manual touch-hold support burst (+2.5 hits/s)
    if (this.holdingCube) {
      const holdInterval = 1 / HOLD_ATTACK_RATE;
      this.holdCooldownSec -= dt;
      while (this.holdCooldownSec <= 0 && !this.victory && !this.pendingDraft) {
        this.holdCooldownSec += holdInterval;
        this.executeWeaponAttack(this.equippedWeapon, 'manual', false);
      }
    } else {
      this.holdCooldownSec = 0;
    }

    this.tickPassives(dt);
  }

  private tickPassives(dt: number): void {
    const baseDmg = this.getBaseAttackDamage();

    if (this.ownedPassives.has('meteor')) {
      const lvl = this.ownedPassives.get('meteor') ?? 0;
      this.passiveTimers.meteor -= dt;
      if (this.passiveTimers.meteor <= 0) {
        this.passiveTimers.meteor += 8;
        const dmg = baseDmg * 18 * 1.01 ** lvl;
        this.applyDamageHit(dmg, { source: 'passive', passiveId: 'meteor', coinBonusProb: 0, allowOverkill: false });
        this.visualEvents.push({ type: 'meteor' });
      }
    }

    if (this.ownedPassives.has('lightning')) {
      const lvl = this.ownedPassives.get('lightning') ?? 0;
      this.passiveTimers.lightning -= dt;
      if (this.passiveTimers.lightning <= 0) {
        this.passiveTimers.lightning += 4;
        const dmg = baseDmg * 4.5 * 1.01 ** lvl;
        for (let i = 0; i < 3; i++) {
          this.applyDamageHit(dmg, { source: 'passive', passiveId: 'lightning', coinBonusProb: 0, allowOverkill: false });
        }
        this.visualEvents.push({ type: 'lightning' });
      }
    }

    if (this.ownedPassives.has('seismic')) {
      const lvl = this.ownedPassives.get('seismic') ?? 0;
      this.passiveTimers.seismic -= dt;
      if (this.passiveTimers.seismic <= 0) {
        this.passiveTimers.seismic += 1;
        this.fracturedRemaining = 2.0;
        const dmg = baseDmg * 1.8 * 1.01 ** lvl;
        this.applyDamageHit(dmg, { source: 'passive', passiveId: 'seismic', coinBonusProb: 0, dropCoins: false, allowOverkill: false });
        this.visualEvents.push({ type: 'seismic' });
      }
    }

    if (this.ownedPassives.has('nanobots')) {
      const lvl = this.ownedPassives.get('nanobots') ?? 0;
      this.passiveTimers.nanobots -= dt;
      if (this.passiveTimers.nanobots <= 0) {
        this.passiveTimers.nanobots += 0.5;
        const dmg = baseDmg * 0.6 * 1.01 ** lvl;
        this.applyDamageHit(dmg, {
          source: 'passive',
          passiveId: 'nanobots',
          coinBonusProb: 0.5 + 0.01 * lvl,
          allowOverkill: false,
        });
      }
    }

    if (this.ownedPassives.has('singularity')) {
      const lvl = this.ownedPassives.get('singularity') ?? 0;
      this.passiveTimers.singularity -= dt;
      if (this.passiveTimers.singularity <= 0) {
        this.passiveTimers.singularity += 10;
        const blast = this.singularityStoredDamage * 1.01 ** lvl;
        this.singularityStoredDamage = 0;
        if (blast > 0) {
          this.applyDamageHit(blast, { source: 'passive', passiveId: 'singularity', coinBonusProb: 0, dropCoins: false, allowOverkill: false });
          this.visualEvents.push({ type: 'singularity' });
        }
      }
    }

    if (this.ownedPassives.has('laser')) {
      const lvl = this.ownedPassives.get('laser') ?? 0;
      this.passiveTimers.laser -= dt;
      if (this.passiveTimers.laser <= 0) {
        this.passiveTimers.laser += 0.25;
        const dmg = baseDmg * 0.45 * 1.01 ** lvl * 1.02 ** this.laserStacks;
        this.laserStacks++;
        this.applyDamageHit(dmg, { source: 'passive', passiveId: 'laser', coinBonusProb: 0, dropCoins: false, allowOverkill: false });
        this.visualEvents.push({ type: 'laser' });
      }
    }

    if (this.ownedPassives.has('geode') && !this.geodeReady) {
      const lvl = this.ownedPassives.get('geode') ?? 0;
      const interval = Math.max(4, 12 / 1.01 ** lvl);
      this.passiveTimers.geode -= dt;
      if (this.passiveTimers.geode <= 0) {
        this.passiveTimers.geode = interval;
        this.geodeReady = true;
      }
    }
  }

  private getPrestigeMultiplierValue(): number {
    return getPrestigeMultiplier(this.overclockCharges, this.upgrades.overclockPower);
  }

  private getBaseAttackDamage(): number {
    return 1.0 * 1.01 ** this.upgrades.damage * this.getPrestigeMultiplierValue();
  }

  private executeWeaponAttack(
    weaponId: WeaponId,
    source: 'weapon' | 'manual' | 'echo',
    canTriggerEcho: boolean
  ): void {
    const weapon = getWeaponById(weaponId);
    const baseDmg = this.getBaseAttackDamage() * weapon.damageMult;
    const hpBonus = weapon.maxHpPercentBonus > 0 ? this.cubeMaxHp * weapon.maxHpPercentBonus : 0;

    for (let i = 0; i < weapon.pellets; i++) {
      this.applyDamageHit(baseDmg + hpBonus, {
        source,
        weaponBaseCritMult: weapon.baseCritMult,
        weaponCoinMult: weapon.coinMult,
        coinBonusProb: 0,
        allowOverkill: weapon.overkillTransfer,
      });
    }

    if (canTriggerEcho && this.ownedPassives.has('echo')) {
      const echoLvl = this.ownedPassives.get('echo') ?? 0;
      const echoProb = 0.1 + 0.01 * echoLvl;
      if (this.rng() < echoProb) {
        this.echoQueue.push({ remainingSec: ECHO_DELAY_SECONDS, weaponId });
      }
    }
  }

  private applyDamageHit(
    rawDamage: number,
    opts: {
      source: 'weapon' | 'manual' | 'passive' | 'echo';
      passiveId?: PassiveId;
      weaponBaseCritMult?: number;
      weaponCoinMult?: number;
      coinBonusProb: number;
      dropCoins?: boolean;
      allowOverkill: boolean;
    }
  ): void {
    if (this.victory) return;

    const critProb = getCritProbability(this.upgrades.critChance);
    const critRoll = resolveCritTier(
      critProb,
      this.upgrades.critDamage,
      this.rng,
      opts.weaponBaseCritMult ?? 2.0
    );

    const fractureMult = this.fracturedRemaining > 0 ? 1.15 : 1.0;
    let finalDamage = rawDamage * critRoll.multiplier * fractureMult;

    if (this.ownedPassives.has('singularity') && opts.passiveId !== 'singularity') {
      this.singularityStoredDamage += finalDamage * 0.08;
    }

    // Coin drop roll (pure-damage passives skip per-hit drop rolls)
    let droppedCoinsCount = 0;
    if (opts.dropCoins !== false) {
      const coinProb = getCoinDropProbability(this.upgrades.coinDrop, opts.coinBonusProb);
      droppedCoinsCount = rollCoinDrops(coinProb, this.rng);
    }

    // Geode shatter on crit
    if (this.geodeReady && critRoll.tier >= 1) {
      const geodeLvl = this.ownedPassives.get('geode') ?? 0;
      droppedCoinsCount += Math.round(15 * 1.01 ** geodeLvl);
      this.geodeReady = false;
      this.visualEvents.push({ type: 'geode_shatter' });
    }

    const coinValue = getCoinValue(
      this.level,
      this.upgrades.coinPurity,
      getPrestigeCoinMultiplier(this.overclockCharges, this.upgrades.overclockPower),
      opts.weaponCoinMult ?? 1.0
    );
    const coinsGained = droppedCoinsCount * coinValue;
    this.coins += coinsGained;
    this.totalCoinsEarned += coinsGained;

    this.recordDamage(finalDamage);

    this.visualEvents.push({
      type: 'hit',
      damage: finalDamage,
      critTier: critRoll.tier,
      color: critRoll.color,
      coinsDropped: droppedCoinsCount,
      source: opts.source,
      passiveId: opts.passiveId,
      xOffset: (this.rng() - 0.5) * 90,
      yOffset: (this.rng() - 0.5) * 50,
    });

    // Apply damage with optional 100% overkill transfer across multiple levels (Railgun)
    let remainingDamage = finalDamage;
    while (remainingDamage > 0 && !this.victory) {
      if (remainingDamage < this.cubeHp) {
        this.cubeHp -= remainingDamage;
        remainingDamage = 0;
      } else {
        remainingDamage -= this.cubeHp;
        this.onCubeDestroyed();
        if (!opts.allowOverkill) {
          remainingDamage = 0;
        }
      }
    }
  }

  private onCubeDestroyed(): void {
    this.laserStacks = 0;
    if (this.level >= this.targetLevel) {
      this.cubeHp = 0;
      this.victory = true;
      return;
    }

    this.level += 1;
    this.maxRunLevelReached = Math.max(this.maxRunLevelReached, this.level);
    this.cubeMaxHp = getCubeMaxHp(this.level, this.mode);
    this.cubeHp = this.cubeMaxHp;
    this.visualEvents.push({ type: 'level_up', level: this.level });

    // Every 20 levels: 3-card passive draft (using deterministic room seed + level)
    if (this.level % 20 === 0 && !this.draftTriggeredLevels.has(this.level)) {
      const ownedIds = [...this.ownedPassives.keys()];
      if (ownedIds.length < PASSIVES.length) {
        this.draftTriggeredLevels.add(this.level);
        const draftRng = createRng(deriveSeed(this.seed, this.level));
        const choices = rollPassiveDraft(ownedIds, draftRng, 3);
        if (choices.length > 0) {
          this.pendingDraft = {
            triggerLevel: this.level,
            choices,
          };
        }
      }
    }
  }

  private recordDamage(amount: number): void {
    this.totalDamage += amount;
    this.dpsWindow.push({ timeMs: this.elapsedMs, damage: amount });
  }

  private recomputeDps(): void {
    const cutoff = this.elapsedMs - 1000;
    let sum = 0;
    const kept: Array<{ timeMs: number; damage: number }> = [];
    for (const entry of this.dpsWindow) {
      if (entry.timeMs >= cutoff) {
        kept.push(entry);
        sum += entry.damage;
      }
    }
    this.dpsWindow = kept;
    this.currentDps = sum;
    if (sum > this.peakDps) {
      this.peakDps = sum;
    }
  }

  public buyUpgrade(id: UpgradeId, bulk: BulkAmount): number {
    const current = this.upgrades[id];
    const discount = id === 'shopDiscount' ? 0 : this.upgrades.shopDiscount;
    const count = getEffectiveBulkCount(current, this.coins, discount, bulk, this.level);
    if (count <= 0) return 0;

    const cost = getUpgradeCost(current, count, discount);
    if (this.coins + 1e-9 < cost) return 0;

    this.coins = Math.max(0, this.coins - cost);
    this.upgrades[id] += count;
    return count;
  }

  public buyPassiveUpgrade(id: PassiveId, bulk: BulkAmount): number {
    const current = this.ownedPassives.get(id);
    if (current === undefined) return 0;

    const discount = this.upgrades.shopDiscount;
    const count = getEffectiveBulkCount(current, this.coins, discount, bulk, this.level);
    if (count <= 0) return 0;

    const cost = getUpgradeCost(current, count, discount);
    if (this.coins + 1e-9 < cost) return 0;

    this.coins = Math.max(0, this.coins - cost);
    this.ownedPassives.set(id, current + count);
    return count;
  }

  public equipWeapon(id: WeaponId): boolean {
    if (!isWeaponUnlocked(id, this.maxRunLevelReached, this.mode)) {
      return false;
    }
    this.equippedWeapon = id;
    return true;
  }

  public selectPassiveDraft(id: PassiveId): boolean {
    if (!this.pendingDraft) return false;
    const valid = this.pendingDraft.choices.some((c) => c.id === id);
    if (!valid) return false;

    this.ownedPassives.set(id, 0);
    this.pendingDraft = null;
    return true;
  }

  public triggerPrestige(): boolean {
    const gain = calculatePrestigeGain(
      this.level,
      this.maxHistoricalLevel,
      this.prevPrestigeLevel
    );
    if (!gain.canPrestige) return false;

    this.overclockCharges += gain.totalGain;
    this.prestiges += 1;
    this.prevPrestigeLevel = this.level;
    this.maxHistoricalLevel = Math.max(this.maxHistoricalLevel, this.level);

    // Reset current run loop state while preserving Overclock, Overclock Power & Passives (with levels)
    const savedOverclockPower = this.upgrades.overclockPower;
    this.level = 1;
    this.maxRunLevelReached = 1;
    this.cubeMaxHp = getCubeMaxHp(1, this.mode);
    this.cubeHp = this.cubeMaxHp;
    this.coins = 0;
    this.equippedWeapon = 'pistol';
    this.upgrades = {
      damage: 0,
      fireRate: 0,
      critChance: 0,
      critDamage: 0,
      coinDrop: 0,
      coinPurity: 0,
      shopDiscount: 0,
      overclockPower: savedOverclockPower,
    };
    this.draftTriggeredLevels.clear();
    this.pendingDraft = null;
    this.fracturedRemaining = 0;
    this.singularityStoredDamage = 0;
    this.laserStacks = 0;
    this.geodeReady = false;
    this.echoQueue = [];
    this.visualEvents.push({ type: 'prestige' });
    return true;
  }

  public drainVisualEvents(): EngineVisualEvent[] {
    const events = this.visualEvents;
    this.visualEvents = [];
    return events;
  }

  public getSnapshot(): GameSnapshot {
    const prestigeGain = calculatePrestigeGain(
      this.level,
      this.maxHistoricalLevel,
      this.prevPrestigeLevel
    );
    const ownedPassives: OwnedPassive[] = [...this.ownedPassives.entries()].map(([id, level]) => ({
      id,
      level,
    }));

    return {
      mode: this.mode,
      targetLevel: this.targetLevel,
      seed: this.seed,
      level: this.level,
      maxHistoricalLevel: this.maxHistoricalLevel,
      prevPrestigeLevel: this.prevPrestigeLevel,
      cubeHp: this.cubeHp,
      cubeMaxHp: this.cubeMaxHp,
      isFinalBoss: this.level === this.targetLevel,
      coins: this.coins,
      totalCoinsEarned: this.totalCoinsEarned,
      totalDamage: this.totalDamage,
      elapsedMs: Math.round(this.elapsedMs),
      currentDps: this.currentDps,
      peakDps: this.peakDps,
      prestiges: this.prestiges,
      overclockCharges: this.overclockCharges,
      prestigeMultiplier: this.getPrestigeMultiplierValue(),
      canPrestige: prestigeGain.canPrestige,
      pendingPrestigeGain: {
        recordCharges: prestigeGain.recordCharges,
        repeatCharges: prestigeGain.repeatCharges,
        totalGain: prestigeGain.totalGain,
      },
      equippedWeapon: this.equippedWeapon,
      unlockedWeapons: getUnlockedWeapons(this.maxRunLevelReached, this.mode).map((w) => w.id),
      upgrades: { ...this.upgrades },
      ownedPassives,
      pendingDraft: this.pendingDraft,
      geodeReady: this.geodeReady,
      fracturedRemaining: this.fracturedRemaining,
      singularityStoredDamage: this.singularityStoredDamage,
      laserStacks: this.laserStacks,
      victory: this.victory,
      visualEvents: [...this.visualEvents],
    };
  }
}
