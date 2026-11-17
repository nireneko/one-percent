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
});
