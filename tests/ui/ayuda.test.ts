import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const read = (rel: string) => readFileSync(resolve(process.cwd(), rel), 'utf8');

describe('Help page (/ayuda) and navigation links', () => {
  it('covers objective, mechanics, crit overflow, prestige, weapons, upgrades, passives, rooms, and leaderboard', () => {
    const ayuda = read('src/pages/ayuda.astro');

    expect(ayuda).toContain("import BaseLayout from '../layouts/BaseLayout.astro';");
    expect(ayuda).toContain("import { UPGRADE_IDS, UPGRADE_LABELS } from '../engine/upgrades';");
    expect(ayuda).toContain("import { PASSIVES } from '../engine/passives';");
    expect(ayuda).toContain("import { WEAPONS } from '../engine/weapons';");

    for (const sectionId of [
      'id="objetivo"',
      'id="combate"',
      'id="criticos"',
      'id="prestigio"',
      'id="armas"',
      'id="mejoras"',
      'id="pasivas"',
      'id="grupos"',
      'id="leaderboard"',
    ]) {
      expect(ayuda).toContain(sectionId);
    }

    expect(ayuda).toContain('Sprint 300');
    expect(ayuda).toContain('Maratón 1000');
    expect(ayuda).toContain('Semilla Fija');
    expect(ayuda).toContain('Top 100 Global');
  });

  it('links to /ayuda from the arena, room header, and leaderboard', () => {
    expect(read('src/components/GameIsland.astro')).toContain('href="/ayuda"');
    expect(read('src/components/RoomHeader.astro')).toContain('href="/ayuda"');
    expect(read('src/pages/leaderboard.astro')).toContain('href="/ayuda"');
  });
});
