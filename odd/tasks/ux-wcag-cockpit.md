# One Percent — Focus Cockpit UX & WCAG 2.2 AA (ODD Feature Spec)
Branch: feat/ux-wcag-cockpit | Delivery: ask-on-risk | Runner: npm test -- --run

## Specs

- **S1 (User Request Verbatim — UX & WCAG 2.2 AA):** "Revisa la interfaz del juego y trata de que la UX sea buena y cumpla con estandares de accesibilidad "wcag 2.2 aa"."
- **S2 (User Request Verbatim — Focus Zone & Weapon/DPS/Coins Visibility):** "Busco una mejor experiencia de usuario, jugando me he dado cuenta que me centro principalmente en el area roja, de modo que el resto se ignora y me olvido de que hay distintas armas y revisar el DPS o las monedas conseguidas."
- **S3 (User Choice Verbatim — Architecture Selection):** "Me gusta la opción A." / "La opcion A1" / "lo apruebo, implementalo" — Implement Option A1 (Two-Zone Focus Cockpit):
  - Eliminate the left sidebar column; organize desktop into 2 zones (`Combat Arena` + `Right Command Panel`).
  - Place Cube Level, Speedrun Timer (`00:00.00`), Current DPS, Peak DPS, and accessible `role="progressbar"` HP bar directly above the cube in the Combat Arena.
  - Place a 5-slot Weapon Arsenal Hotbar (`[1]`–`[5]`) at the bottom of the Combat Arena (plus mobile Arsenal tab & unlock badge), with Newly Unlocked amber alert state (`★ NUEVA`) and `aria-live="polite"` announcement when crossing unlock levels (`35/80/140/210` in `sprint_300` or `60/160/320/550` in `full_1000`).
  - Place a unified Wallet (`◈ Coins`) + Single Prestige CTA (`⚡ Prestigio [P]`, Overclock multiplier, prestige count) header at the top of the Right Command Panel (replacing the 3 duplicate Prestige buttons), followed by Bulk selector (`x1`, `x10`, `x25`, `MAX`), Base/Meta Upgrades with current → next stat preview, and simultaneously visible Passive Powers below on desktop (tabbed on mobile).
  - Add top utility bar controls: inline Nickname input accessible on mobile & desktop, Seed badge, mid-run `↺ Reiniciar [R]` button, mode switches, `+ Sala`, and `Top` link visible on mobile & desktop.
- **S4 (WCAG 2.2 AA Technical Requirements):**
  - Remove `maximum-scale=1.0, user-scalable=no` from `src/layouts/BaseLayout.astro` (WCAG 1.4.4).
  - Ensure ≥ 4.5:1 text contrast across all UI states, replacing `disabled:opacity-45`/`disabled:opacity-50` and low-contrast `text-slate-500` copy with accessible high-contrast tokens (`text-slate-300`/`text-slate-400`/`text-amber-200`) (WCAG 1.4.3).
  - Provide visible `:focus-visible` outlines globally, keyboard-focusable `<canvas>` with sustained `Space`/`Enter` hold (`setHoldingCube(true/false)`), and stable DOM updates in `GameIsland.astro` that do not overwrite `innerHTML` on 20Hz coin ticks (WCAG 2.1.1, 2.4.7, 2.4.11).
  - Implement accessible modal dialogs (`role="dialog"`, `aria-modal="true"`, `aria-labelledby`, focus trap, initial focus, `Escape` close, focus restoration) and a `280ms` input guard on the Passive Draft modal; ensure all interactive targets are ≥ 24×24 CSS px; add `<main>` landmark on `src/pages/r/[code].astro`, search label and `aria-current="page"` on `src/pages/leaderboard.astro`, and `prefers-reduced-motion: reduce` support in `src/styles/global.css` and `src/engine/CanvasRenderer.ts`.

## Tasks

- [x] **T1** (S2, S3, S4) | Route: inline | Commit: `e4fdae4` | Risk: none (Medium: writer self-verification) | UI state helpers (`src/engine/uiState.ts`) + `CanvasRenderer.ts` reduced-motion support + unit tests (`tests/engine/uiState.test.ts` RED→GREEN 5/5)
- [x] **T2** (S1, S4) | Route: inline | Commit: `35865b7` | Risk: none (Medium: writer self-verification) | Global WCAG 2.2 AA foundations in `BaseLayout.astro`, `global.css`, `RoomHeader.astro`, `r/[code].astro`, and `leaderboard.astro` + accessibility verification tests (`tests/ui/wcag-cockpit.test.ts` RED→GREEN 4/4)
- [x] **T3** (S1, S2, S3, S4) | Route: inline | Commit: `5d7b66c` + refinement | Risk: none (Medium: writer self-verification) | Refactor `GameIsland.astro` to Option A1 Two-Zone Focus Cockpit with stable DOM updates, weapon unlock alerts, single Prestige/Wallet header, 2-column desktop Passives grid (zero scroll for all 8 passives), fixed-slot Timer + DPS in Right Command Panel header (zero layout jitter), keyboard hold, modal focus management, and 280ms draft guard + full test & build verification (`npm test -- --run` 46/46, `astro check` 0 errors, `astro build` exit 0)

## Log

- **L1 (2026-11-17):** "Revisa la interfaz del juego y trata de que la UX sea buena y cumpla con estandares de accesibilidad "wcag 2.2 aa"."
- **L2 (2026-11-17):** "Busco una mejor experiencia de usuario, jugando me he dado cuenta que me centro principalmente en el area roja, de modo que el resto se ignora y me olvido de que hay distintas armas y revisar el DPS o las monedas conseguidas."
- **L3 (2026-11-17):** "me gusta la opcion del navegador con bocetos interactivos." → "Me gusta la opción A." → "La opcion A1" → "lo apruebo, implementalo".
- **L4 (2026-11-17):** Implemented T1 (`e4fdae4`), T2 (`35865b7`), and T3; verified `vitest run` (7 files, 45 tests passing), `astro check` (0 errors, 0 warnings), and `astro build` (exit 0). Note: Engram mirror pending because `.engram/config.json` in workspace is missing `project_name`.
- **L5 (2026-11-18):** "La nueva interfaz tiene un ligero probema, cuando se desbloquean todas las pasivas aparece una barra de scroll, hay que ajustar ligeramente la interfaz . Adicionalmente, el tiempo y DPS hay que moverlo a la derecha ya que como el DPS se mueve, eso provoca que el tiempo de juego se esté moviendo constantemente y distraiga." — Converted desktop passives list to a 2-column grid (`lg:grid-cols-2`) so all 8 passives fit in 4 rows without vertical scroll, and moved Timer (`min-w-[98px]`) + DPS into the Right Command Panel header with Timer anchored to the left of DPS so changing DPS digits never shift the Timer.
- **L6 (2026-11-18):** "Hay un liger problema, al lugar donde has movido ahora los items de tiempo y DPS, cuando cambian de tamaño provocan que se muestren 2 filas en lugar de solamente 1, eso provoca que la zona de subir de nivel los items y las pasivas se desplace y provoca miss clics. Busca una solución para tener una buena UX." — Replaced `flex-wrap` in the Right Command Panel telemetry header with a rigid single-row CSS Grid (`grid h-[50px] shrink-0 grid-cols-[minmax(0,1fr)_auto_auto_auto]`) and fixed-width/height cells (`h-8`, `w-[92px]` timer, `w-[124px] sm:w-[138px]` stacked DPS/Peak DPS, plus fixed `h-[38px]` bulk bar) so dynamic numbers can NEVER wrap to a second line or shift the upgrade/passive buttons vertically.
