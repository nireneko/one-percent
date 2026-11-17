# One Percent — Focus Cockpit UX & WCAG 2.2 AA Design Spec

- **Date:** 2026-11-17
- **Status:** Draft (Pending User Approval)
- **Selected Architecture:** Option A1 — Two-Zone Focus Cockpit (Combat Arena + Unified Right Command Panel with Simultaneous Upgrades & Passives on Desktop)

---

## 1. Intent & Why

During active gameplay in *One Percent*, the player's visual attention and pointer/keyboard focus stay locked inside the triangle between the **central cube** and the **right-hand upgrade panel** (the "red focus zone").

In the current 3-column layout:
- The **left sidebar** (Telemetry + Arsenal weapons `1–5` + Nickname) and the **top-right corner** (Coins `◈`) fall outside the player's peripheral/foveal focus.
- Players forget that weapons unlock at levels 35, 80, 140, and 210 (`sprint_300`) or 60, 160, 320, and 550 (`full_1000`), miss checking their current DPS or coin balance before buying upgrades, and encounter **3 duplicate Prestige buttons** competing across the screen.
- Furthermore, the interface must comply with **WCAG 2.2 Level AA** across desktop and mobile without sacrificing speedrun responsiveness.

---

## 2. Goals, Non-Goals & Anti-Goals

### Goals
1. **Eliminate Tunnel-Vision Blind Spots:** Bring all high-frequency gameplay information (Cube HP, Timer, DPS, Peak DPS, Weapon Arsenal `1–5`, Coins `◈`, Prestige `& Overclock`, Upgrades, and Passives) into the 2-zone focus area.
2. **Proactive Weapon Unlock Awareness:** Place the 5-slot Weapon Arsenal Hotbar directly at the bottom of the Combat Arena and highlight newly unlocked weapons with an unmistakable visual and screen-reader alert until the player acknowledges/equips them.
3. **Single Clear Prestige & Wallet Header:** Consolidate the 3 duplicate Prestige buttons into a single high-visibility Wallet (`◈ Coins`) + Prestige CTA banner at the top of the right-hand Command Panel, showing Overclock multiplier and prestige count inline.
4. **Full WCAG 2.2 AA Compliance:**
   - **1.4.4 Resize Text:** Remove `maximum-scale=1.0, user-scalable=no` from `BaseLayout.astro`.
   - **1.4.3 Contrast (Minimum) & 1.4.11 Non-text Contrast:** Ensure ≥ 4.5:1 contrast for all text (including helper copy, locked weapon requirements, and unaffordable upgrade costs—replacing `disabled:opacity-45` and `text-slate-500` with high-contrast muted tokens like `text-slate-300`/`text-slate-400` on `#07090e`/`#090d16`).
   - **2.1.1 Keyboard & 2.4.7 Focus Visible / 2.4.11 Focus Not Obscured:** Add global high-contrast `:focus-visible` rings, make the `<canvas>` keyboard-focusable with sustained `Space`/`Enter` hold (+2.5 hits/s), and stop destroying DOM nodes via `innerHTML` on 20Hz coin ticks in `renderPassivesList` and `renderArsenal`.
   - **2.1.2 / 2.4.3 Modal Focus Management:** Add `role="dialog"`, `aria-modal="true"`, `aria-labelledby`, focus trapping, initial focus placement, `Escape` key dismissal (where applicable), and focus restoration to all modals (`GameIsland.astro` and `leaderboard.astro`), plus a brief 280ms input guard on the Passive Draft modal so rapid cube clicks don't accidentally pick a card.
   - **2.5.8 Target Size (Minimum):** Ensure all interactive controls (close buttons, mode toggles, bulk selectors, header links) meet at least **24×24 CSS px** (targeting ≥ 32px where comfortable).
   - **3.3.2 Labels / 4.1.2 Name, Role, Value / 4.1.3 Status Messages:** Add proper `<main>` landmarks (`r/[code].astro`), `role="progressbar"` on the Cube HP bar, `aria-pressed` on toggle groups, `role="tablist"`/`role="tab"`/`role="tabpanel"` on mobile tabs, accessible labels on search/nickname inputs, and `aria-live` status regions for weapon unlocks, clipboard copy, and form feedback.
   - **2.3.3 / `prefers-reduced-motion`:** Respect `prefers-reduced-motion: reduce` in `global.css` and `CanvasRenderer.ts` (disabling full-screen flashes, camera shake, and heavy particle bursts while keeping clear hit indicators).

### Non-Goals
- Changing core game math, PRNG, weapon balance, upgrade formulas (`FormulaEngine.ts`), or server-side run verification (`RunVerifier.ts`).
- Changing the database schema or API endpoints (`/api/runs`, `/api/rooms`).

### Anti-Goals
- **Never break keyboard focus or drop pointer clicks** by replacing `innerHTML` every 50ms when coins change.
- **Never rely on low opacity (`opacity-45`)** to indicate unaffordable or locked states at the expense of text legibility (cost and unlock level must remain ≥ 4.5:1).
- **Never force desktop scrolling between Base Upgrades and Passives** when a compact simultaneous split view (`A1`) fits cleanly.

---

## 3. Approaches Considered

1. **Option A1 (Selected — Two-Zone Focus Cockpit with Simultaneous Upgrades + Passives on Desktop):**
   - Removes the left sidebar completely (`lg:grid-cols-[1.35fr_1fr]` or `lg:grid-cols-[1fr_420px]`).
   - **Zone 1 (Center/Left Combat Arena):** Top HUD strip inside the arena shows Cube Level, Boss badge, Speedrun Timer (`00:00.00`), Current DPS, Peak DPS, and the HP progressbar + active passive badges. Bottom of the arena houses the **5-Slot Weapon Hotbar (`[1]`–`[5]`)** with unlock alerts.
   - **Zone 2 (Right Command Panel):** Top Wallet & Single Prestige header (`◈ Coins` + `⚡ Prestigio [P]` + Prestiges/Overclock stats) → Bulk selector (`x1`, `x10`, `x25`, `MAX`) → Compact 2-column Base & Meta Upgrades grid (with current → next stat preview) → Simultaneously visible Passive Powers upgrade list directly below on desktop (and tabbed on mobile).
   - *Why chosen:* Keeps 100% of gameplay decisions inside the player's natural visual triangle and requires zero tab-switching on desktop.
2. **Option A2 (Two-Zone Focus Cockpit with Tabbed Right Panel on Desktop):**
   - Same 2-zone layout, but hides Passives behind a tab on desktop. Rejected because seeing both Base Upgrades and Passive Upgrades simultaneously is faster during speedruns.
3. **Option B (Everything in Right Panel) & Option C (Keep 3 Columns + Duplicate HUD):**
   - Rejected because Option B cramps the right column with 5 weapons + 8 upgrades + passives, and Option C keeps visual clutter and redundant panels on the left.

---

## 4. Detailed Architecture & Component Specification

### 4.1 Top Utility Bar (`src/components/GameIsland.astro` & `src/components/RoomHeader.astro`)
- **Left side:**
  - Brand link `1%` (`min-h-7 min-w-7` target size).
  - Editable **Nick** inline control (`<label for="player-nick">` + `<input id="player-nick" data-player-nick>`) accessible on both desktop and mobile.
  - Seed badge (`Seed #390872`).
  - **Mid-Run Restart Button (`[data-hud-restart-btn]`):** `↺ Reiniciar` (with keyboard shortcut `R`, guarded if typing in an input) so players can immediately restart a botched speedrun in both Solo and Room modes without reloading the page.
- **Right side:**
  - Mode switcher (`Sprint 300` / `Maratón 1000`) with `aria-pressed="true|false"` and ≥ 28px height (or Room record badge when in a room).
  - `+ Sala` modal trigger button (`min-h-[28px]`).
  - `Top` (`/leaderboard`) link visible on **both mobile and desktop** (`inline-flex min-h-[28px] items-center`).

### 4.2 Zone 1: Combat Arena (`src/components/GameIsland.astro` & `src/engine/CanvasRenderer.ts`)
- **Arena Telemetry Header (directly above the Cube HP Bar):**
  - Displays:
    - Level & Cube Title (`NV 4 / 300 · Cubo Nivel 4` or `JEFE FINAL · Nivel 300`).
    - Speedrun Timer (`⏱ 00:25.80`, high-contrast white `text-base sm:text-lg font-black tabular-nums`).
    - Combat Telemetry (`⚡ 142 DPS` in cyan-300 + `Pico 180` in slate-300).
    - Cube HP numbers (`9 / 9 HP`).
  - **Accessible HP Progress Bar:**
    - `<div role="progressbar" aria-label="Vida del cubo" aria-valuemin="0" aria-valuemax="100" aria-valuenow="100" data-ui-hp-bar-track>` wrapping the visual fill bar.
- **Interactive 2D Canvas (`[data-arena-canvas]`):**
  - Attributes: `tabindex="0"`, `role="application"`, `aria-label="Arena de combate: pulsa o mantén Espacio o Enter para atacar al cubo"`.
  - **Keyboard Hold Support:** `keydown` for `Space`/`Enter` triggers `loop.triggerManualClick()` on initial press (`!e.repeat`) and sets `loop.setHoldingCube(true)`; `keyup` and `blur` set `loop.setHoldingCube(false)` so keyboard players get the exact same +2.5 hits/s hold bonus as mouse/touch players.
  - **Control Hint:** Updated to `text-slate-300` (`#cbd5e1` on `#07090e` = 12.6:1 contrast) instead of `text-slate-500`.
- **Bottom Arsenal Hotbar (`[data-arsenal-hotbar]`):**
  - Docked at the bottom of the Arena on desktop (`hidden lg:block`) and also rendered in the Mobile `Arsenal` tab (plus a compact active-weapon pill/unlock indicator visible on mobile arena).
  - **5 Weapon Slots (`grid-cols-5 gap-1.5`):**
    - Created once in the DOM and updated in-place via data attributes (never overwritten with `innerHTML` during combat).
    - **Active state:** Cyan border (`border-cyan-400 bg-cyan-500/15`), badge `ACTIVA`, `aria-pressed="true"`.
    - **Unlocked & Ready state:** Slate-700 border, `text-slate-100`, badge `EQUIPAR`.
    - **Newly Unlocked Alert State:** When `snap.level` crosses a weapon's `unlockLevel[snap.mode]` and the player hasn't equipped it yet in this run, the slot highlights in amber (`border-amber-400 bg-amber-500/20 text-amber-100`) with a `★ NUEVA` badge and announces via an `aria-live="polite"` region: `"Nueva arma desbloqueada: [Nombre]. Pulsa [Tecla] para equipar."`
    - **Locked state:** Uses `bg-slate-950 border-slate-800 text-slate-300` (no `opacity-45`) with `disabled` and clear `🔒 Nv.35` badge in `text-slate-300` (contrast > 7:1).

### 4.3 Zone 2: Command Panel — Wallet, Prestige, Upgrades & Passives (`Option A1`)
- **Wallet & Single Prestige Header:**
  - Prominent **Coins display (`◈ 18.2`)** in `text-amber-300 text-base lg:text-lg font-extrabold tabular-nums` right where the player's eyes look before clicking an upgrade.
  - Inline **Overclock summary:** `Prestigios: 0 · OC: 1.00x`.
  - **Single Prestige Button (`[data-prestige-btn]`):** Replaces the 3 duplicate buttons. Shows `⚡ Prestigio (+X ⚡) [P]` when available (`snap.canPrestige`), or `⚡ Prestigio · Req. Nv.20` with ≥ 4.5:1 contrast (`disabled:bg-slate-900 disabled:text-slate-300 disabled:border-slate-700`, no low opacity).
- **Bulk Purchase Selector (`Lote: x1 | x10 | x25 | MAX`):**
  - Wrapped in `role="group" aria-label="Cantidad de compra en lote"`.
  - Each button has `aria-pressed="true|false"` and minimum `28×28px` hit target.
- **Upgrades Grid (Base 6 + Meta 2):**
  - Displays current stat AND next purchase preview when affordable/available (e.g., `1.00x → 1.01x` or `+1 · ◈ 10`).
  - **Accessible Unaffordable State:** Instead of `disabled:opacity-45`, uses distinct surface/border styling (`data-affordable="true|false"`) where unaffordable cards use `border-slate-800/90 bg-slate-950/90 text-slate-300` and cost in `text-amber-200/90` so all numbers maintain ≥ 4.5:1 contrast.
- **Simultaneous Passive Powers Section (`A1` on Desktop, Tabbed on Mobile):**
  - **DOM Stability Fix (CRITICAL UX + WCAG fix):** `renderPassivesList` only rebuilds DOM buttons when the list of owned passive IDs changes (`ownedIdsSig`). Levels, costs, and disabled/affordable states are updated **in-place** on existing `<button>` elements during `syncUi()`, preserving keyboard focus and ensuring pointer clicks never drop while coins are being earned.

### 4.4 Modals, Landmarks & Global WCAG 2.2 AA Polish
- **Passive 3-Card Draft Modal (`[data-draft-modal]`):**
  - Adds `role="dialog" aria-modal="true" aria-labelledby="draft-modal-title"`.
  - **280ms Input Guard:** When the modal opens on level 20/40/60..., clicks and `1–3` key presses are ignored for the first `280ms` (`draftOpenedAt = performance.now()`) so a player mashing click/keys in combat never picks a passive by accident.
  - Moves focus to the first draft card on open and traps `Tab` / `Shift+Tab` inside the modal.
- **Victory Modal (`[data-victory-modal]`), Create Room Modal (`[data-room-modal]`), and Leaderboard Build Modal (`#run-build-modal` in `leaderboard.astro`):**
  - Proper `role="dialog" aria-modal="true" aria-labelledby="..."`.
  - Focus moves inside on open, traps `Tab`, closes on `Escape` (for Room and Leaderboard modals), and restores focus to the trigger button on close.
  - Create Room close button (`[data-close-room-modal]`) enlarged to `h-8 w-8` (`32×32px`) with `aria-label="Cerrar modal de crear sala"`.
- **Landmarks & Forms (`r/[code].astro`, `leaderboard.astro`):**
  - Wrap room page content in `<main>` in `src/pages/r/[code].astro`.
  - Add `<label for="room-search-input" class="sr-only">Buscar sala por nombre o código</label>` in `src/pages/leaderboard.astro`.
  - Add `aria-current="page"` on active mode and period filter links in `src/pages/leaderboard.astro`.
- **Reduced Motion (`src/styles/global.css` & `src/engine/CanvasRenderer.ts`):**
  - `global.css`: Add `:focus-visible` high-contrast outline (`2px solid #22d3ee`, `outline-offset: 2px`) and `@media (prefers-reduced-motion: reduce)` rules.
  - `CanvasRenderer.ts`: Track `window.matchMedia('(prefers-reduced-motion: reduce)')`. When enabled, skip screen shake, disable full-canvas flashes (`prestige`, `lightning`, `singularity`, etc.), stop continuous cube rotation, and cap particle count to minimal non-flashing feedback.
