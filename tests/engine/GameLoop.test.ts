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
    for (let i = 0; i < 12; i++) {
      loop.buyUpgrade('damage', 25);
      loop.buyUpgrade('fireRate', 25);
    }

    for (let i = 0; i < 600; i++) {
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

  it('carries 100% overkill damage across consecutive levels when Railgun is equipped', () => {
    const loop = new GameLoop({ mode: 'sprint_300', seed: 42 });
    loop.grantDebugCoinsForTest(1e20);
    for (let i = 0; i < 20; i++) {
      loop.buyUpgrade('damage', 25);
      loop.buyUpgrade('fireRate', 25);
    }
    for (let i = 0; i < 4000; i++) {
      loop.step(0.05);
      if (loop.getSnapshot().pendingDraft) {
        loop.selectPassiveDraft(loop.getSnapshot().pendingDraft!.choices[0].id);
      }
      if (loop.getSnapshot().level >= 210) break;
    }
    expect(loop.getSnapshot().level).toBeGreaterThanOrEqual(210);
    loop.equipWeapon('railgun');
    const levelBefore = loop.getSnapshot().level;
    loop.triggerManualClick();
    // A single massive Railgun shot should overkill multiple levels in one hit
    expect(loop.getSnapshot().level - levelBefore).toBeGreaterThan(1);
  });

  it('resets run progress on Prestige while keeping Overclock charges & multiplier', () => {
    const loop = new GameLoop({ mode: 'sprint_300', seed: 100 });
    loop.grantDebugCoinsForTest(1e15);
    for (let i = 0; i < 14; i++) {
      loop.buyUpgrade('damage', 25);
      loop.buyUpgrade('fireRate', 25);
    }
    for (let i = 0; i < 1000; i++) {
      loop.step(0.05);
      if (loop.getSnapshot().pendingDraft) {
        loop.selectPassiveDraft(loop.getSnapshot().pendingDraft!.choices[0].id);
      }
      if (loop.getSnapshot().level >= 40) break;
    }

    const beforePrestige = loop.getSnapshot();
    expect(beforePrestige.level).toBeGreaterThanOrEqual(40);
    const prestiged = loop.triggerPrestige();
    expect(prestiged).toBe(true);

    const after = loop.getSnapshot();
    expect(after.level).toBe(1);
    expect(after.coins).toBe(0);
    expect(after.prestiges).toBe(1);
    expect(after.overclockCharges).toBeGreaterThanOrEqual(4);
    expect(after.prestigeMultiplier).toBeGreaterThan(1.0);
  });
});
