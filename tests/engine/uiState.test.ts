import { describe, expect, it } from 'vitest';
import {
  buildPassivesDomSignature,
  computeNewlyUnlockedWeapons,
  formatUpgradeStatPreview,
  formatUpgradeStatValue,
  getUpgradeDisplayState,
  isDraftInputGuardActive,
} from '../../src/engine/uiState';

describe('uiState helpers', () => {
  it('formats current → next upgrade stat preview and collapses at level cap', () => {
    expect(formatUpgradeStatValue('damage', 0)).toBe('1.00x');
    expect(formatUpgradeStatPreview('damage', 0, 1, false)).toBe('1.00x → 1.01x');
    expect(formatUpgradeStatPreview('critChance', 4, 10, false)).toBe('4% → 14%');
    expect(formatUpgradeStatPreview('damage', 5, 0, true)).toBe('1.05x');
  });

  it('tracks newly unlocked weapons until equipped', () => {
    const initialSeen = new Set<'pistol' | 'rifle' | 'shotgun' | 'katana' | 'railgun'>(['pistol']);
    const step1 = computeNewlyUnlockedWeapons(['pistol', 'rifle'], 'pistol', initialSeen);
    expect(step1.newlyUnlocked).toEqual(['rifle']);

    const step2 = computeNewlyUnlockedWeapons(['pistol', 'rifle'], 'rifle', step1.nextSeen);
    expect(step2.newlyUnlocked).toEqual([]);
    expect(step2.nextSeen.has('rifle')).toBe(true);
  });

  it('guards draft modal inputs for 280ms after opening', () => {
    expect(isDraftInputGuardActive(1000, 1150, 280)).toBe(true);
    expect(isDraftInputGuardActive(1000, 1280, 280)).toBe(false);
  });

  it('builds passive DOM signature from owned IDs only, ignoring coin/level ticks', () => {
    const sigA = buildPassivesDomSignature([{ id: 'static_arc', level: 1 }]);
    const sigB = buildPassivesDomSignature([{ id: 'static_arc', level: 9 }]);
    const sigC = buildPassivesDomSignature([
      { id: 'static_arc', level: 9 },
      { id: 'critical_echo', level: 1 },
    ]);
    expect(sigA).toBe(sigB);
    expect(sigA).not.toBe(sigC);
  });

  it('computes upgrade display state accurately for bulk purchases', () => {
    const state = getUpgradeDisplayState(0, 100, 0, 1, 10);
    expect(state.affordable).toBe(true);
    expect(state.count).toBe(1);
    expect(state.atCap).toBe(false);
  });
});
