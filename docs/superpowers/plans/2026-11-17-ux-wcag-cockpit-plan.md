# Focus Cockpit UX & WCAG 2.2 AA Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Transform the One Percent game interface into the Option A1 Two-Zone Focus Cockpit and achieve full WCAG 2.2 Level AA compliance across all pages and interactive components.

**Architecture:** Extract pure UI state helpers (`src/engine/uiState.ts`) for upgrade stat previews, weapon unlock notification tracking, and draft modal input guarding; add `prefers-reduced-motion` support to `CanvasRenderer.ts` and `global.css`; update `BaseLayout.astro`, `RoomHeader.astro`, `r/[code].astro`, and `leaderboard.astro` for WCAG 2.2 AA compliance; and refactor `GameIsland.astro` into a 2-zone Focus Cockpit with in-place DOM updates that preserve keyboard focus and pointer click reliability.

**Tech Stack:** Astro 7, TypeScript, Tailwind CSS v4, HTML5 Canvas 2D, Vitest.

**Spec:** `docs/superpowers/specs/2026-11-17-ux-wcag-cockpit-design.md`

## Global Constraints

- Never change core game math, PRNG, weapon balance, upgrade formulas (`FormulaEngine.ts`), or server-side run verification (`RunVerifier.ts`).
- Remove `maximum-scale=1.0, user-scalable=no` from `src/layouts/BaseLayout.astro` (WCAG 1.4.4).
- Ensure ≥ 4.5:1 text contrast across all UI states; never use `disabled:opacity-45` or `disabled:opacity-50` on cards containing required cost or unlock level text.
- Never overwrite `innerHTML` on 20Hz coin ticks in `renderPassivesList` or `renderArsenal`.
- Ensure all interactive targets are at least 24×24 CSS px (`min-h-7` / `min-w-7` or larger).
- Respect `prefers-reduced-motion: reduce` in `global.css` and `CanvasRenderer.ts`.

## Review Focus

1. **Rapid coin changes during click/focus on Passive Upgrades:** Updating coins 20 times/sec must not recreate `<button data-passive-up>` elements; only when owned passive IDs change may the container rebuild its children.
2. **Newly unlocked weapon alert lifecycle:** When `snap.level` reaches a weapon's unlock threshold (`35/80/140/210` in `sprint_300`), the weapon slot shows `★ NUEVA` until the player equips that weapon (or restarts the run), and does not re-trigger after already being acknowledged.
3. **Accidental Passive Draft selection at level 20/40/60:** Clicking or pressing `1–3` within `280ms` of the draft modal opening must be ignored by `isDraftInputGuardActive`.
4. **Sustained keyboard attack hold on Canvas:** Holding `Space` or `Enter` on the arena must call `setHoldingCube(true)` on initial `keydown` without re-triggering `triggerManualClick()` on OS key-repeat events, and release `setHoldingCube(false)` on `keyup` or `blur`.
5. **Upgrade preview at level cap:** When `currentLevel >= snap.level` (`atCap: true`), `formatUpgradeStatPreview` must return only the current stat (`1.04x`) rather than a misleading arrow (`1.04x → 1.04x`).

---

### Task 1: UI State Helpers & Reduced-Motion Canvas Renderer

**Files:**
- Create: `src/engine/uiState.ts`
- Modify: `src/engine/CanvasRenderer.ts:34-185, 283-332`
- Test: `tests/engine/uiState.test.ts`

**Interfaces:**
- Consumes: `UpgradeId`, `WeaponId`, `GameMode`, `BulkAmount`, `OwnedPassive` from `src/engine/types.ts`; `getCoinPurityMultiplier`, `getEffectiveBulkCount`, `getShopDiscountDivisor`, `getUpgradeCost` from `src/engine/FormulaEngine.ts`
- Produces:
  - `getUpgradeDisplayState(currentLevel: number, coins: number, discount: number, pack: BulkAmount, maxLevelCap: number): { atCap: boolean; count: number; cost: number; affordable: boolean }`
  - `formatUpgradeStatValue(id: UpgradeId, level: number): string`
  - `formatUpgradeStatPreview(id: UpgradeId, currentLevel: number, nextCount: number, atCap: boolean): string`
  - `computeNewlyUnlockedWeapons(unlockedWeapons: WeaponId[], equippedWeapon: WeaponId, seenWeapons: ReadonlySet<WeaponId>): { newlyUnlocked: WeaponId[]; nextSeen: Set<WeaponId> }`
  - `isDraftInputGuardActive(openedAtMs: number, nowMs: number, guardMs?: number): boolean`
  - `buildPassivesDomSignature(ownedPassives: OwnedPassive[]): string`
  - `CanvasRenderer.setReducedMotion(reduced: boolean): void`

- [ ] **Step 1: Write the failing test in `tests/engine/uiState.test.ts`**

```typescript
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
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/engine/uiState.test.ts`
Expected: FAIL with cannot find module `../../src/engine/uiState`

- [ ] **Step 3: Implement `src/engine/uiState.ts` and `prefers-reduced-motion` in `src/engine/CanvasRenderer.ts`**

Create `src/engine/uiState.ts` exporting `getUpgradeDisplayState`, `formatUpgradeStatValue`, `formatUpgradeStatPreview`, `computeNewlyUnlockedWeapons`, `isDraftInputGuardActive`, and `buildPassivesDomSignature`. Update `src/engine/CanvasRenderer.ts` to detect `window.matchMedia?.('(prefers-reduced-motion: reduce)')` and expose `setReducedMotion(reduced: boolean)`: when reduced motion is active, skip camera shake (`cubeShake = 0`), skip continuous rotation (`angle = 0`), skip full-screen flashes in `ingestEvents`/`renderFlashes`, and limit hit particles to at most 1 subtle indicator.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/engine/uiState.test.ts`
Expected: PASS (5 passed)

- [ ] **Step 5: Commit**

```bash
git add src/engine/uiState.ts src/engine/CanvasRenderer.ts tests/engine/uiState.test.ts
git commit -m "feat(ui): add focus cockpit UI state helpers and reduced-motion renderer support"
```

---

### Task 2: Global WCAG 2.2 AA Foundations (`BaseLayout`, `global.css`, `RoomHeader`, `r/[code]`, `leaderboard`)

**Files:**
- Modify: `src/layouts/BaseLayout.astro:24-28`
- Modify: `src/styles/global.css:1-21`
- Modify: `src/components/RoomHeader.astro:22-80`
- Modify: `src/pages/r/[code].astro:45-64`
- Modify: `src/pages/leaderboard.astro:138-343, 375-470`
- Test: `tests/ui/wcag-cockpit.test.ts`

**Interfaces:**
- Consumes: `src/layouts/BaseLayout.astro`, `src/styles/global.css`, `src/components/RoomHeader.astro`, `src/pages/r/[code].astro`, `src/pages/leaderboard.astro`
- Produces: WCAG 2.2 AA compliant shell, global `:focus-visible` styles, `<main>` landmark in room pages, accessible search form & modal focus management in `leaderboard.astro`, and `aria-live` status in `RoomHeader.astro`.

- [ ] **Step 1: Write the failing test in `tests/ui/wcag-cockpit.test.ts`**

```typescript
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
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/ui/wcag-cockpit.test.ts`
Expected: FAIL on `user-scalable=no` in `BaseLayout.astro`

- [ ] **Step 3: Update `BaseLayout.astro`, `global.css`, `RoomHeader.astro`, `r/[code].astro`, and `leaderboard.astro`**

1. In `src/layouts/BaseLayout.astro:27`, set `<meta name="viewport" content="width=device-width, initial-scale=1.0" />`.
2. In `src/styles/global.css`, add high-contrast `:focus-visible` outline (`outline: 2px solid #22d3ee; outline-offset: 2px;`) and `@media (prefers-reduced-motion: reduce)` rules disabling smooth transitions/animations.
3. In `src/pages/r/[code].astro:46`, change the outer `<div class="flex h-dvh flex-col overflow-hidden">` to `<main class="flex h-dvh flex-col overflow-hidden">` (and close with `</main>`).
4. In `src/components/RoomHeader.astro`, ensure minimum `min-h-7` target sizes (`py-1.5 px-2.5`), replace `text-slate-400` where needed, and add `aria-live="polite"` on `[data-copy-room-url]`.
5. In `src/pages/leaderboard.astro`:
   - Add `aria-current={activeTab === ... ? 'page' : undefined}` on mode tabs and `aria-current={activePeriod === tab.id ? 'page' : undefined}` on period tabs.
   - Add `<label for="room-search-input" class="sr-only">Buscar sala por código o nombre</label>` and `id="room-search-input"` on the search input; remove `focus:outline-none` so `:focus-visible` applies.
   - Replace `text-slate-500` with `text-slate-400` (`#94a3b8` on `#020617` = 7.3:1 contrast).
   - Enlarge `[data-close-run-modal]` to `min-h-8 min-w-8` (`32×32px`), track `lastFocusedTrigger`, move focus to the close button on `openModal()`, trap `Tab` inside `#run-build-modal`, and restore focus to `lastFocusedTrigger` on `closeModal()`.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/ui/wcag-cockpit.test.ts`
Expected: PASS (4 passed)

- [ ] **Step 5: Commit**

```bash
git add src/layouts/BaseLayout.astro src/styles/global.css src/components/RoomHeader.astro src/pages/r/\[code\].astro src/pages/leaderboard.astro tests/ui/wcag-cockpit.test.ts
git commit -m "feat(a11y): apply WCAG 2.2 AA foundations to layout, rooms, and leaderboard"
```

---

### Task 3: Two-Zone Focus Cockpit (`Option A1`) in `GameIsland.astro`

**Files:**
- Modify: `src/components/GameIsland.astro`
- Modify: `tests/ui/wcag-cockpit.test.ts`

**Interfaces:**
- Consumes: `getUpgradeDisplayState`, `formatUpgradeStatPreview`, `computeNewlyUnlockedWeapons`, `isDraftInputGuardActive`, `buildPassivesDomSignature` from `src/engine/uiState.ts`
- Produces: Updated `src/components/GameIsland.astro` implementing the Option A1 Two-Zone Focus Cockpit and full WCAG 2.2 AA compliance.

- [ ] **Step 1: Add failing tests for `GameIsland.astro` Cockpit & WCAG 2.2 AA in `tests/ui/wcag-cockpit.test.ts`**

Append test cases to `tests/ui/wcag-cockpit.test.ts` asserting:
1. Two-zone layout (`lg:grid-cols-[1.35fr_1fr]` or `lg:grid-cols-[1fr_430px]`) with no hidden desktop `<aside>` left column; single `[data-prestige-btn]` button in the template (count === 1); mid-run restart button `[data-hud-restart-btn]`; and top-bar Nickname input `#player-nick` + `Top` link visible on mobile and desktop.
2. Arena HUD contains `[data-ui-timer]`, `[data-ui-dps]`, `[data-ui-peak-dps]`, `role="progressbar"` on HP bar, keyboard-focusable `<canvas data-arena-canvas tabindex="0"`, and bottom 5-slot Weapon Arsenal Hotbar `[data-arsenal-hotbar]` + live region `[data-weapon-unlock-live]`.
3. Zero `disabled:opacity-45`, `disabled:opacity-50`, or `text-slate-500` in `GameIsland.astro`, and all 3 modals have `role="dialog"` and `aria-modal="true"`.
4. Uses `buildPassivesDomSignature`, `computeNewlyUnlockedWeapons`, `formatUpgradeStatPreview`, and `isDraftInputGuardActive` from `../engine/uiState`.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/ui/wcag-cockpit.test.ts`
Expected: FAIL on `GameIsland.astro` assertions

- [ ] **Step 3: Refactor `src/components/GameIsland.astro` to the Option A1 Two-Zone Focus Cockpit**

Implement in `src/components/GameIsland.astro`:
- **Top Utility Bar:** Brand `1%`, inline `<label for="player-nick">` + `<input id="player-nick" data-player-nick>` visible on all viewports, `[data-ui-seed-label]`, `[data-hud-restart-btn]` (`↺ Reiniciar` + shortcut `[R]`), mode buttons with `aria-pressed` and `min-h-7`, `+ Sala` button (`min-h-7`), and `Top` link visible on all viewports.
- **2-Zone Main Workspace (`lg:grid-cols-[1fr_430px] xl:grid-cols-[1.35fr_1fr]`):**
  - **Zone 1 (Combat Arena):**
    - Top Arena HUD above the cube: `[data-ui-level]`, `[data-ui-cube-title]`, prominent speedrun timer `[data-ui-timer]`, `[data-ui-dps]`, `[data-ui-peak-dps]`, `[data-ui-cube-hp]`, `role="progressbar"` HP bar (`[data-ui-hp-bar-track]`), and `[data-ui-passive-badges]`.
    - Interactive `<canvas data-arena-canvas tabindex="0" role="application" aria-label="Arena de combate: haz clic o mantén Espacio o Enter para atacar al cubo">`, wired for both pointer and keyboard hold (`Space`/`Enter` `keydown`/`keyup`/`blur` -> `loop.setHoldingCube`).
    - Bottom **Arsenal Hotbar (`[data-arsenal-hotbar]`)** with 5 weapon buttons (`grid-cols-5`) on desktop + compact mobile active-weapon/unlock bar and mobile `Arsenal` tab panel (`[data-mobile-arsenal-list]`). Update weapon slot states in-place without recreating DOM nodes on every tick; highlight newly unlocked weapons (`★ NUEVA` badge in amber) via `computeNewlyUnlockedWeapons` and announce in `[data-weapon-unlock-live]` (`aria-live="polite"`).
  - **Zone 2 (Right Command Panel — Option A1):**
    - Unified **Wallet & Single Prestige Header:** Large `◈ [data-ui-coins]` display + Overclock telemetry (`[data-ui-prestiges]`, `[data-ui-overclock-mult]`) + the **single** `[data-prestige-btn]` button.
    - Accessible **Bulk Selector** (`role="group" aria-label="Cantidad de compra en lote"`, `aria-pressed` on each `[data-bulk]` button).
    - **Upgrades Grid:** Uses `formatUpgradeStatPreview` to show `current → next` multiplier, and uses high-contrast `data-affordable` styling instead of `disabled:opacity-45`.
    - **Simultaneously Visible Passive Powers (`lg:block`):** Rebuilds DOM buttons only when `buildPassivesDomSignature(snap.ownedPassives)` changes, and updates levels, costs, and `disabled` state in-place on each tick so clicks and keyboard focus are never lost.
    - **Mobile Bottom Tablist (`role="tablist"`):** `role="tab"`, `aria-selected`, and `aria-controls` for `upgrades`, `arsenal` (with a pulsing `★` indicator when a new weapon is unlocked), and `passives`.
- **Modals (`[data-draft-modal]`, `[data-victory-modal]`, `[data-room-modal]`):**
  - Add `role="dialog"`, `aria-modal="true"`, `aria-labelledby`, focus trap, initial focus, `Escape` dismissal on Create Room modal, focus restoration, `min-h-8 min-w-8` close button with `aria-label`, `role="status"` / `role="alert"` on status messages, `has-[:focus-visible]:ring-2` on radio labels, and `isDraftInputGuardActive` (280ms guard) on the Passive Draft modal.

- [ ] **Step 4: Run full test suite and Astro check/build to verify everything passes**

Run: `npm test -- --run && npm run check && npm run build`
Expected: PASS (all unit + UI tests pass, 0 Astro check errors, clean production build)

- [ ] **Step 5: Commit**

```bash
git add src/components/GameIsland.astro tests/ui/wcag-cockpit.test.ts odd/tasks/ux-wcag-cockpit.md docs/superpowers/specs/2026-11-17-ux-wcag-cockpit-design.md docs/superpowers/plans/2026-11-17-ux-wcag-cockpit-plan.md
git commit -m "feat(ui): implement Option A1 two-zone focus cockpit and WCAG 2.2 AA compliance"
```
