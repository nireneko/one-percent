import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const read = (rel: string) => readFileSync(resolve(process.cwd(), rel), 'utf8');

describe('WCAG 2.2 AA & Focus Cockpit structural guarantees', () => {
  it('allows pinch-to-zoom in BaseLayout.astro (WCAG 1.4.4)', () => {
    const html = read('src/layouts/BaseLayout.astro');
    expect(html).not.toContain('user-scalable=no');
    expect(html).not.toContain('maximum-scale=1.0');
  });

  it('defines global :focus-visible outline and prefers-reduced-motion in global.css (WCAG 2.4.7, 2.3.3)', () => {
    const css = read('src/styles/global.css');
    expect(css).toContain(':focus-visible');
    expect(css).toContain('prefers-reduced-motion: reduce');
  });

  it('wraps active room view in a <main> landmark and announces copy status (WCAG 4.1.2, 4.1.3)', () => {
    const roomPage = read('src/pages/r/[code].astro');
    expect(roomPage).toContain('<main class="flex h-dvh flex-col overflow-hidden">');
    const roomHeader = read('src/components/RoomHeader.astro');
    expect(roomHeader).toContain('aria-live="polite"');
  });

  it('provides accessible search label, aria-current on filters, and focus restoration in leaderboard.astro', () => {
    const lb = read('src/pages/leaderboard.astro');
    expect(lb).toContain('for="room-search-input"');
    expect(lb).toContain('aria-current=');
    expect(lb).not.toContain('text-slate-500');
    expect(lb).toContain('lastFocusedTrigger');
  });

  it('implements Option A1 Two-Zone Focus Cockpit with a single prestige button and mid-run restart in GameIsland.astro', () => {
    const island = read('src/components/GameIsland.astro');
    expect(island).not.toContain('<aside');
    expect(island).toContain('data-hud-restart-btn');
    expect(island).toContain('data-arsenal-hotbar');
    expect(island).toContain('data-weapon-unlock-live');
    const prestigeBtnMatches = island.match(/<button[^>]*data-prestige-btn/g) ?? [];
    expect(prestigeBtnMatches.length).toBe(1);
  });

  it('enforces WCAG 2.2 AA contrast, keyboard canvas operability, dialog semantics, and stable DOM updates in GameIsland.astro', () => {
    const island = read('src/components/GameIsland.astro');
    expect(island).not.toContain('disabled:opacity-45');
    expect(island).not.toContain('disabled:opacity-50');
    expect(island).not.toContain('text-slate-500');
    expect(island).toContain('role="progressbar"');
    expect(island).toContain('role="tablist"');
    expect(island).toContain('tabindex="0"');
    const dialogMatches = island.match(/role="dialog"/g) ?? [];
    expect(dialogMatches.length).toBe(3);
    expect(island).toContain('buildPassivesDomSignature');
    expect(island).toContain('computeNewlyUnlockedWeapons');
    expect(island).toContain('formatUpgradeStatPreview');
    expect(island).toContain('isDraftInputGuardActive');
  });

  it('places a 2-column passive grid on desktop to prevent vertical scroll and anchors Timer + DPS on the right panel without layout jitter', () => {
    const island = read('src/components/GameIsland.astro');
    expect(island).toContain('data-passives-upgrade-list');
    expect(island).toMatch(/class="[^"]*lg:grid-cols-2[^"]*"[^>]*data-passives-upgrade-list/);
    const rightPanelIndex = island.indexOf('ZONE 2:');
    const timerIndex = island.indexOf('data-ui-timer');
    const dpsIndex = island.indexOf('data-ui-dps');
    expect(rightPanelIndex).toBeGreaterThan(0);
    expect(timerIndex).toBeGreaterThan(rightPanelIndex);
    expect(dpsIndex).toBeGreaterThan(rightPanelIndex);
    expect(island).toContain('data-command-telemetry-header');
    expect(island).not.toMatch(/<div[^>]*data-command-telemetry-header[^>]*flex-wrap/);
  });
});
