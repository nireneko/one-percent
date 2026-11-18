import { describe, expect, it, vi } from 'vitest';
import { CanvasRenderer } from '../../src/engine/CanvasRenderer';
import type { EngineVisualEvent, GameSnapshot } from '../../src/engine/types';

function createMockCanvas() {
  const calls: Array<{ method: string; args: unknown[] }> = [];
  const gradientMock = {
    addColorStop: vi.fn(),
  };

  const ctx = new Proxy({} as CanvasRenderingContext2D, {
    get(_target, prop: string) {
      if (prop === 'createRadialGradient' || prop === 'createLinearGradient') {
        return (...args: unknown[]) => {
          calls.push({ method: prop, args });
          return gradientMock;
        };
      }
      return (...args: unknown[]) => {
        calls.push({ method: prop, args });
      };
    },
    set(target, prop: string, value: unknown) {
      (target as unknown as Record<string, unknown>)[prop] = value;
      calls.push({ method: `set:${prop}`, args: [value] });
      return true;
    },
  });

  const canvas = {
    getContext: () => ctx,
    getBoundingClientRect: () => ({ width: 480, height: 320 }),
    parentElement: null,
    width: 480,
    height: 320,
  } as unknown as HTMLCanvasElement;

  // Stub ResizeObserver and window for Node environment
  (globalThis as Record<string, unknown>).window = { devicePixelRatio: 1 };
  (globalThis as Record<string, unknown>).ResizeObserver = class {
    observe() {}
    disconnect() {}
  };

  return { canvas, calls };
}

function createBaseSnapshot(overrides: Partial<GameSnapshot> = {}): GameSnapshot {
  return {
    mode: 'sprint_300',
    targetLevel: 300,
    seed: 12345,
    level: 42,
    maxHistoricalLevel: 42,
    prevPrestigeLevel: 20,
    cubeHp: 350,
    cubeMaxHp: 1000,
    isFinalBoss: false,
    coins: 500,
    totalCoinsEarned: 1500,
    totalDamage: 5000,
    elapsedMs: 12000,
    currentDps: 250,
    peakDps: 400,
    prestiges: 1,
    overclockCharges: 4,
    prestigeMultiplier: 1.4,
    canPrestige: true,
    pendingPrestigeGain: { recordCharges: 2, repeatCharges: 1, totalGain: 3 },
    equippedWeapon: 'railgun',
    unlockedWeapons: ['pistol', 'rifle', 'shotgun', 'katana', 'railgun'],
    upgrades: {
      damage: 10,
      fireRate: 5,
      critChance: 10,
      critDamage: 5,
      coinDrop: 5,
      coinPurity: 5,
      shopDiscount: 2,
      overclockPower: 1,
    },
    ownedPassives: [],
    pendingDraft: null,
    geodeReady: false,
    fracturedRemaining: 0,
    singularityStoredDamage: 0,
    laserStacks: 0,
    victory: false,
    visualEvents: [],
    ...overrides,
  };
}

describe('CanvasRenderer — Cube & Passive Visual FX Pipeline', () => {
  it('ingests all 8 passive events (including geode_shatter, nanobots, and echo) into active flashes and particles', () => {
    const { canvas } = createMockCanvas();
    const renderer = new CanvasRenderer(canvas);

    const events: EngineVisualEvent[] = [
      { type: 'meteor' },
      { type: 'lightning' },
      { type: 'seismic' },
      { type: 'singularity' },
      { type: 'laser' },
      { type: 'geode_shatter' },
      {
        type: 'hit',
        damage: 120,
        critTier: 1,
        color: '#34d399',
        coinsDropped: 2,
        source: 'passive',
        passiveId: 'nanobots',
        xOffset: 10,
        yOffset: -8,
      },
      {
        type: 'hit',
        damage: 340,
        critTier: 2,
        color: '#22d3ee',
        coinsDropped: 0,
        source: 'echo',
        xOffset: -12,
        yOffset: 6,
      },
    ];

    renderer.ingestEvents(events);
    const debug = renderer.getVisualDebugState();

    expect(debug.activeFlashTypes).toEqual(
      expect.arrayContaining([
        'meteor',
        'lightning',
        'seismic',
        'singularity',
        'laser',
        'geode_shatter',
        'nanobots',
        'echo',
      ])
    );
    expect(debug.particleCount).toBeGreaterThanOrEqual(12);
    expect(debug.floatingTextCount).toBe(2);
  });

  it('renders layered cyberpunk cube chassis, damage fractures, and passive auras without throwing', () => {
    const { canvas, calls } = createMockCanvas();
    const renderer = new CanvasRenderer(canvas);

    const snapshot = createBaseSnapshot({
      cubeHp: 220,
      cubeMaxHp: 1000,
      fracturedRemaining: 1.5,
      singularityStoredDamage: 4500,
      laserStacks: 18,
      geodeReady: true,
      ownedPassives: [
        { id: 'nanobots', level: 8 },
        { id: 'echo', level: 5 },
        { id: 'laser', level: 10 },
        { id: 'singularity', level: 4 },
        { id: 'seismic', level: 6 },
        { id: 'geode', level: 3 },
      ],
    });

    renderer.ingestEvents([
      { type: 'meteor' },
      { type: 'lightning' },
      { type: 'geode_shatter' },
    ]);

    renderer.render(snapshot, 0.016);

    const strokeStyles = calls
      .filter((c) => c.method === 'set:strokeStyle')
      .map((c) => String(c.args[0]));
    const fillStyles = calls
      .filter((c) => c.method === 'set:fillStyle')
      .map((c) => String(c.args[0]));
    const fillTexts = calls
      .filter((c) => c.method === 'fillText')
      .map((c) => String(c.args[0]));

    // Verifies level label is rendered inside the cube core
    expect(fillTexts).toContain('NV 42');
    // Verifies nanobots (#34d399), echo (#22d3ee), and geode_shatter (#a3e635) visuals are drawn
    const allColors = [...strokeStyles, ...fillStyles];
    expect(allColors.some((c) => c.includes('#34d399'))).toBe(true);
    expect(allColors.some((c) => c.includes('#22d3ee'))).toBe(true);
    expect(allColors.some((c) => c.includes('#a3e635'))).toBe(true);
  });

  it('clears flashes, shake, and particles immediately when prefers-reduced-motion is enabled', () => {
    const { canvas } = createMockCanvas();
    const renderer = new CanvasRenderer(canvas);

    renderer.ingestEvents([{ type: 'meteor' }, { type: 'geode_shatter' }]);
    expect(renderer.getVisualDebugState().activeFlashTypes.length).toBeGreaterThan(0);

    renderer.setReducedMotion(true);
    expect(renderer.getVisualDebugState().activeFlashTypes).toHaveLength(0);
    expect(renderer.getVisualDebugState().particleCount).toBe(0);
  });
});
