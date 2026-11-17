import { describe, expect, it } from 'vitest';
import { GameLoop } from '../../src/engine/GameLoop';
import { PASSIVES, rollPassiveDraft } from '../../src/engine/passives';
import { createRng } from '../../src/engine/prng';
import { getUnlockedWeapons } from '../../src/engine/weapons';

describe('Weapons & Seeded Passive Draft', () => {
  it('unlocks weapons at compressed Sprint thresholds vs Standard Marathon thresholds', () => {
    expect(getUnlockedWeapons(34, 'sprint_300').map((w) => w.id)).toEqual(['pistol']);
    expect(getUnlockedWeapons(35, 'sprint_300').map((w) => w.id)).toEqual(['pistol', 'rifle']);
    expect(getUnlockedWeapons(210, 'sprint_300').map((w) => w.id)).toEqual([
      'pistol',
      'rifle',
      'shotgun',
      'katana',
      'railgun',
    ]);

    expect(getUnlockedWeapons(49, 'full_1000').map((w) => w.id)).toEqual(['pistol']);
    expect(getUnlockedWeapons(550, 'full_1000').map((w) => w.id)).toEqual([
      'pistol',
      'rifle',
      'shotgun',
      'katana',
      'railgun',
    ]);
  });

  it('produces identical 3-card passive drafts for identical room seeds', () => {
    expect(PASSIVES).toHaveLength(8);
    const draftA = rollPassiveDraft([], createRng(4829));
    const draftB = rollPassiveDraft([], createRng(4829));
    expect(draftA).toHaveLength(3);
    expect(draftA.map((p) => p.id)).toEqual(draftB.map((p) => p.id));

    const draftC = rollPassiveDraft([], createRng(9999));
    expect(draftC).toHaveLength(3);
    expect(new Set(draftC.map((p) => p.id)).size).toBe(3);
  });
});

describe('GameLoop — Deterministic 120-Tick Simulation', () => {
  it('progresses levels, coins, and early-game +2.5 hits/s hold burst deterministically', () => {
    const loopA = new GameLoop({ mode: 'sprint_300', seed: 12345 });
    const loopB = new GameLoop({ mode: 'sprint_300', seed: 12345 });

    loopA.setHoldingCube(true);
    loopB.setHoldingCube(true);

    for (let i = 0; i < 60; i++) {
      loopA.step(0.1);
      loopB.step(0.1);
    }

    expect(loopA.getSnapshot().level).toBe(loopB.getSnapshot().level);
    expect(loopA.getSnapshot().coins).toBeCloseTo(loopB.getSnapshot().coins, 6);
    expect(loopA.getSnapshot().totalDamage).toBeGreaterThan(0);
    expect(loopA.getSnapshot().level).toBeGreaterThan(1);
  });

  it('opens a 3-card passive draft every 20 levels and resumes on selection', () => {
    const loop = new GameLoop({ mode: 'sprint_300', seed: 777 });
    loop.grantDebugCoinsForTest(1e15);
    loop.setHoldingCube(true);

    for (let i = 0; i < 1200; i++) {
      loop.buyUpgrade('damage', 'MAX');
      loop.buyUpgrade('fireRate', 'MAX');
      loop.step(0.05);
      if (loop.getSnapshot().pendingDraft) break;
    }

    const snap = loop.getSnapshot();
    expect(snap.pendingDraft).not.toBeNull();
    expect(snap.pendingDraft?.choices).toHaveLength(3);
    expect(snap.level).toBeGreaterThanOrEqual(20);

    const chosenId = snap.pendingDraft!.choices[0].id;
    loop.selectPassiveDraft(chosenId);
    expect(loop.getSnapshot().pendingDraft).toBeNull();
    expect(loop.getSnapshot().ownedPassives.some((p) => p.id === chosenId)).toBe(true);
  });

  it('enforces upgrade level <= cube level across x1, x10, x25, and MAX bulk purchases', () => {
    const loop = new GameLoop({ mode: 'sprint_300', seed: 99 });
    loop.grantDebugCoinsForTest(1e15);
    loop.setHoldingCube(true);

    // Advance to level >= 22
    for (let i = 0; i < 2500; i++) {
      loop.buyUpgrade('damage', 'MAX');
      loop.buyUpgrade('fireRate', 'MAX');
      loop.step(0.05);
      if (loop.getSnapshot().pendingDraft) {
        loop.selectPassiveDraft(loop.getSnapshot().pendingDraft!.choices[0].id);
      }
      if (loop.getSnapshot().level >= 22) break;
    }

    const lvl = loop.getSnapshot().level;
    expect(lvl).toBeGreaterThanOrEqual(22);

    // Buying x10, x25, MAX must clamp at snap.level and never exceed it
    loop.buyUpgrade('critChance', 10);
    loop.buyUpgrade('critChance', 25);
    loop.buyUpgrade('critChance', 'MAX');
    loop.buyUpgrade('critChance', 1);
    expect(loop.getSnapshot().upgrades.critChance).toBe(lvl);

    const passiveId = loop.getSnapshot().ownedPassives[0].id;
    loop.buyPassiveUpgrade(passiveId, 10);
    loop.buyPassiveUpgrade(passiveId, 25);
    loop.buyPassiveUpgrade(passiveId, 'MAX');
    expect(loop.getSnapshot().ownedPassives[0].level).toBe(lvl);
  });

  it('carries 100% overkill damage across consecutive levels when Railgun is equipped', () => {
    const loop = new GameLoop({ mode: 'sprint_300', seed: 42 });
    loop.grantDebugCoinsForTest(1e25);
    loop.setHoldingCube(true);

    const advanceTo = (target: number) => {
      for (let i = 0; i < 6000; i++) {
        const s = loop.getSnapshot();
        if (s.level >= 140 && s.equippedWeapon !== 'katana') loop.equipWeapon('katana');
        else if (s.level >= 80 && s.equippedWeapon === 'rifle') loop.equipWeapon('shotgun');
        else if (s.level >= 35 && s.equippedWeapon === 'pistol') loop.equipWeapon('rifle');

        loop.buyUpgrade('damage', 'MAX');
        loop.buyUpgrade('fireRate', 'MAX');
        loop.buyUpgrade('critChance', 'MAX');
        loop.buyUpgrade('critDamage', 'MAX');
        loop.buyUpgrade('overclockPower', 'MAX');
        loop.step(0.05);
        if (loop.getSnapshot().pendingDraft) {
          loop.selectPassiveDraft(loop.getSnapshot().pendingDraft!.choices[0].id);
        }
        if (loop.getSnapshot().level >= target) break;
      }
    };

    // Prestige once at 60 with Overclock Power to build Prestige scaling, then reach 210
    advanceTo(60);
    expect(loop.triggerPrestige()).toBe(true);
    loop.grantDebugCoinsForTest(1e25);
    advanceTo(210);

    expect(loop.getSnapshot().level).toBeGreaterThanOrEqual(210);
    loop.equipWeapon('railgun');
    const levelBefore = loop.getSnapshot().level;
    loop.triggerManualClick();
    // A single massive Railgun shot should overkill multiple levels in one hit
    expect(loop.getSnapshot().level - levelBefore).toBeGreaterThan(1);
  });

  it('resets run progress on Prestige while keeping Overclock charges, multiplier, and passives with levels', () => {
    const loop = new GameLoop({ mode: 'sprint_300', seed: 100 });
    loop.grantDebugCoinsForTest(1e18);
    loop.setHoldingCube(true);

    for (let i = 0; i < 3000; i++) {
      if (loop.getSnapshot().level >= 35) loop.equipWeapon('rifle');
      loop.buyUpgrade('damage', 'MAX');
      loop.buyUpgrade('fireRate', 'MAX');
      loop.buyUpgrade('critChance', 'MAX');
      loop.step(0.05);
      if (loop.getSnapshot().pendingDraft) {
        loop.selectPassiveDraft(loop.getSnapshot().pendingDraft!.choices[0].id);
      }
      if (loop.getSnapshot().level >= 40) break;
    }

    const before = loop.getSnapshot();
    expect(before.level).toBeGreaterThanOrEqual(40);
    expect(before.ownedPassives.length).toBeGreaterThanOrEqual(1);
    const firstPassive = before.ownedPassives[0];
    loop.buyPassiveUpgrade(firstPassive.id, 10);
    const upgradedPassiveLevel = loop.getSnapshot().ownedPassives[0].level;
    expect(upgradedPassiveLevel).toBeGreaterThan(0);

    const prestiged = loop.triggerPrestige();
    expect(prestiged).toBe(true);

    const after = loop.getSnapshot();
    expect(after.level).toBe(1);
    expect(after.coins).toBe(0);
    expect(after.prestiges).toBe(1);
    expect(after.overclockCharges).toBeGreaterThanOrEqual(4);
    expect(after.prestigeMultiplier).toBeGreaterThan(1.0);
    expect(after.ownedPassives).toContainEqual({ id: firstPassive.id, level: upgradedPassiveLevel });
    // Preserved passive above current cube level (1) cannot be upgraded further until cube level exceeds it
    expect(loop.buyPassiveUpgrade(firstPassive.id, 1)).toBe(0);

    // Reaching level 20 again after Prestige triggers a fresh passive draft for remaining passives
    loop.grantDebugCoinsForTest(1e18);
    for (let i = 0; i < 1200; i++) {
      loop.buyUpgrade('damage', 'MAX');
      loop.buyUpgrade('fireRate', 'MAX');
      loop.step(0.05);
      if (loop.getSnapshot().pendingDraft) break;
    }
    const secondDraft = loop.getSnapshot().pendingDraft;
    expect(secondDraft).not.toBeNull();
    expect(secondDraft!.triggerLevel).toBe(20);
    expect(secondDraft!.choices.some((c) => c.id === firstPassive.id)).toBe(false);
    expect(loop.selectPassiveDraft(secondDraft!.choices[0].id)).toBe(true);
    expect(loop.getSnapshot().pendingDraft).toBeNull();
  });
});
