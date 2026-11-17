# Feature: One Percent (AstroJS v7 Edition)
Objective: Implement the One Percent incremental speedrun game from `documento_de_dise_o_y_arquitectura_one_percent.md` using the latest AstroJS (`astro@7.4.12`), TypeScript, TailwindCSS v4, HTML5 Canvas 2D, and SQLite (WAL mode).
Branch: `feat/one-percent-astro` | Delivery strategy: `exception-ok` (greenfield full-stack project) | Test runner: `npx vitest run` & `npm run build`

## Specs

- **S1 — Stack & AstroJS v7 SSR Setup**: Implement with the latest AstroJS (`astro@7.4.12`), `@astrojs/node` (`standalone`, `output: 'server'`), TypeScript, TailwindCSS v4 (`@tailwindcss/vite`), and `better-sqlite3` (WAL mode). Build (`npm run build`) and typecheck (`npx astro check` / `npx tsc --noEmit`) must succeed cleanly.
- **S2 — Mathematical Model & 1% Progression**:
  - Modes: `"Sprint (Reducida)"` (`sprint_300`, Meta: Nivel `300`, Jefe Final x3 HP `~1,175 HP`, weapons at levels `1, 35, 80, 140, 210`) and `"Maratón (Completa)"` (`full_1000`, Meta: Nivel `1000`, Jefe Final x3 HP `~1,245,156 HP`, weapons at levels `1, 50, 150, 300, 550`).
  - Cube HP: $HP(n) = 20 \cdot 1.01^{n-1}$ (x3 on final boss level `300` or `1000`).
  - Early-game pacing: manual click/tap or touch-hold grants `+2.5 golpes/s` support burst on top of automatic weapon fire.
  - Bulk upgrade cost: base `10` coins, `+1%` per purchase, geometric series $\text{Coste}(x, k) = (10 \cdot 1.01^x / 1.01^d) \cdot (1.01^k - 1)/0.01$ with `[x1] [x10] [x25] [MAX]` selector and Shop Discount `d`.
  - Coin Drop Overflow: $P_{\text{moneda}}(k) = 0.50 + 0.01 \cdot k$; above `100%`, guaranteed `floor(P)` coins + fractional extra coin probability.
  - Coin Value: $V_{\text{moneda}}(n, m) = 1.0 \cdot 1.01^{n-1} \cdot 1.01^m \cdot M_{\text{prestigio}}$ (plus Railgun `+25%`).
  - Tiered Crit Overflow: $P_{\text{crit}}(c) = 0.01 \cdot c$, $M_{\text{crit}}(d) = 2.0 \cdot 1.01^d$, tiers `0..k` (`#FFFFFF`, `#FFD700`, `#FF3333`, `#B026FF`, `#00F0FF`, $M_{\text{crit}} \cdot 2^{k-1}$).
- **S3 — Balanced Prestige ("Overclock 1%")**:
  - Record charges (`100%` efficiency): `1` point per `10` levels above historical max level.
  - Repeat charges (`25%` efficiency): `1` point per `40` levels already traversed in previous prestiges.
  - Minimum `+20` levels above immediate previous prestige level required to prestige.
  - $M_{\text{prestigio}} = 1.01^{B_{\text{total}}}$ (enhanced by Overclock Power upgrade).
- **S4 — Arsenal (5 Weapons), 8 Passive Powers & Deterministic 120-Tick Engine**:
  - 5 Weapons: `"Pistola Táctica"`, `"Fusil de Asalto"`, `"Escopeta de Fragmentos"`, `"Katana Monomolecular"`, `"Cañón de Riel \"1%\""`.
  - 8 Passive Powers drafted in 3-card choices every `20` levels using seeded PRNG: `"Lluvia de Meteoritos"`, `"Tormenta de Rayos"`, `"Fisura Sísmica"`, `"Enjambre de Nanobots"`, `"Singularidad Gravitatoria"`, `"Láser Orbital de Fusión"`, `"Eco Temporal"`, `"Geoda de Criptomateria"`.
  - `GameLoop.ts` (120 ticks/s + seeded PRNG), `FormulaEngine.ts`, `CanvasRenderer.ts`, `RunVerifier.ts` (compact telemetry + HMAC verification).
- **S5 — SQLite WAL Persistence & API Endpoints**:
  - `data/onepercent.db` via `src/db/client.ts` (`PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL;`) and `src/db/schema.sql` (`rooms`, `runs`, `idx_leaderboard_global`, `idx_leaderboard_room`).
  - `POST /api/rooms` (and `/api/rooms/create` alias) + `GET /api/rooms?code=...` for creating rooms (`sprint_300` / `full_1000`, fixed or free seed) and fetching room rankings.
  - `POST /api/runs` validating mathematical coherence & HMAC/run verification (`RunVerifier`) and persisting runs.
- **S6 — SSR Pages, Shareable Rooms & Dynamic OpenGraph**:
  - `src/pages/index.astro`: Landing + mode selector (`Sprint 300` / `Completa 1000`) + `"Crear Sala con Amigos"` modal + Game Island.
  - `src/pages/r/[code].astro`: SSR room page loading room data & shared seed + dynamic OpenGraph tags (e.g., `"¡Supera el récord de 08:42 en la sala Pique del Curro!"`).
  - `src/pages/leaderboard.astro`: Global leaderboards (`300` and `1000` tabs) + room search.
- **S7 — Mobile-First (`< 1024px`, `100dvh`, no global scroll) & Desktop (`>= 1024px`, 3-column) UI**:
  - Mobile layout: Top bar (`8%`), Interactive Canvas Arena (`37%`) with floating Overclock button, Bottom panel (`55%`) with `[x1] [x10] [x25] [MAX]` and 3 tabs (`"Mejoras 1%"` 2x3 grid, `"Arsenal"`, `"Poderes"`).
  - Desktop layout: 3 simultaneous columns (Telemetry + Arsenal left, 2D Arena center, Upgrades/Passives right) with keyboard shortcuts.

## Tasks

- [x] **T1** (`S1`): Initialize Astro 7.4.12 SSR project with `@astrojs/node`, `@tailwindcss/vite`, `better-sqlite3`, `vitest`, TypeScript config, and base layout. | Route: `inline` | Status: `done` (`npm run check` 0 errors, `npm run build` ok) | Risk: `none`
- [x] **T2** (`S2, S3, S4`): Implement game math, prestige, weapons, passives, 120-tick deterministic `GameLoop`, and `RunVerifier` with TDD unit tests. | Route: `inline` | Status: `done` (23/23 vitest pass, `astro check` 0 errors) | Risk: `none`
- [x] **T3** (`S5`): Implement SQLite WAL schema/client and `/api/rooms`, `/api/rooms/create`, `/api/runs` endpoints with TDD integration tests. | Route: `inline` | Status: `done` (27/27 vitest pass, `astro check` 0 errors) | Risk: `none`
- [x] **T4** (`S4, S6, S7`): Implement `CanvasRenderer`, `RoomHeader`, `GameIsland` (Mobile-First 100dvh + Desktop 3-col), and SSR pages (`/`, `/r/[code]`, `/leaderboard`), plus end-to-end verification and `astro build`. | Route: `inline` | Status: `done` (29/29 vitest pass, `astro check` 0 errors, `astro build` ok, live Node SSR E2E ok) | Risk: `none`

## Log

- **L1 (2026-11-17)**: User request verbatim: `Revisa @[documento_de_dise_o_y_arquitectura_one_percent.md] he implementalo con la versión mas reciente de AstroJs.`
- **L2 (2026-11-17)**: Explored environment and PRD. Node v24.21.0, npm 11.19.0, latest `astro@7.4.12`, `@astrojs/node@11.1.13`, `@tailwindcss/vite@4.3.5`, `better-sqlite3@13.2.0`, `vitest@5.1.0`. Astro 7 uses `output: 'server'` with `@astrojs/node` standalone (replacing deprecated `'hybrid'` from older PRD notes) and `@tailwindcss/vite` for Tailwind v4.
- **L3 (2026-11-17)**: Engram mirror `odd/one-percent-astro/tasks` marked pending — Engram MCP process cwd points to `gentle-ai-engram` and `one-percent` has no registered session/config in Engram store. T1 completed: `astro check` (0 errors) and `astro build` passed.
- **L4 (2026-11-17)**: T2 completed via TDD. Fixed `maxHistoricalLevel` tracking in `GameLoop.ts` (caught by Prestige RED test: must only update on prestige, not mid-run). `npm test`: 23/23 passed; `npm run check`: 0 errors.
- **L5 (2026-11-17)**: T3 completed via TDD. Implemented SQLite WAL (`better-sqlite3`), `rooms` + `runs` repositories, and `/api/rooms`, `/api/rooms/create`, `/api/runs`, `/api/runs/token` endpoints. `npm test`: 27/27 passed; `npm run check`: 0 errors.
- **L6 (2026-11-17)**: T4 completed. Implemented `formatters`, `CanvasRenderer`, `RoomHeader`, `GameIsland`, `/`, `/r/[code]`, `/leaderboard`. Verified: `npm test` 29/29 passed, `npm run check` 0 errors, `npm run build` complete, and live `./dist/server/entry.mjs` E2E verified (`E2E_OK room=CURRO-6236 runId=1 official=true`).
