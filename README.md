# 1% (One Percent)

A deterministic speedrun incremental game built with Astro 7 SSR, TypeScript, Canvas 2D, Tailwind CSS v4, and SQLite (WAL mode). Break 300 (`sprint_300`) or 1,000 (`full_1000`) exponentially scaling cubes as fast as possible, draft passive powers every 20 levels, prestige to carry Overclock & passives forward, and compete on global or private room leaderboards.

## Quick Start

```bash
npm install
npm run dev      # Start Astro dev server
npm test         # Run Vitest unit & DB integration suite
npm run check    # Run Astro & TypeScript diagnostics
npm run build    # Build SSR Node bundle into dist/
npm start        # Run production server (node ./dist/server/entry.mjs)
```

## Project Structure

| Path | Responsibility |
|------|----------------|
| `src/engine/FormulaEngine.ts` | Core math: cube HP, upgrade costs, bulk cap clamping, coin drops/purity, tiered crits, prestige multipliers |
| `src/engine/GameLoop.ts` | Fixed-timestep (`120 Hz`) deterministic simulation, weapons, passives, drafts, and prestige state |
| `src/engine/CanvasRenderer.ts` | 2D Canvas cube rendering, hit particles, crit popups, and passive visual FX |
| `src/engine/weapons.ts` | 5-weapon arsenal (`pistol`, `rifle`, `shotgun`, `katana`, `railgun`) with mode-specific unlock thresholds |
| `src/engine/passives.ts` | 8 passive powers drafted in deterministic 3-card choices every 20 cube levels |
| `src/engine/RunVerifier.ts` | HMAC run tokens, canonical SHA-256 client digest verification, and physical plausibility checks |
| `src/components/GameIsland.astro` | Responsive game UI (desktop 3-column / mobile split), telemetry, upgrades, arsenal, and modals |
| `src/db/` | SQLite WAL client (`client.ts`), schema (`schema.sql`), rooms (`rooms.ts`), and runs (`runs.ts`) |
| `src/pages/` | SSR routes (`/`, `/leaderboard`, `/r/[code]`) and JSON API endpoints (`/api/rooms*`, `/api/runs*`) |
| `tests/` | Vitest coverage for engine math, simulation determinism, run verification, and SQLite persistence |

## Documentation

- [Architecture & Game Math](docs/ARCHITECTURE.md)
- [ADR 0001: Deterministic Client Engine & Run Verification](docs/adr/0001-deterministic-client-engine-and-run-verification.md)
- [ADR 0002: SQLite WAL Persistence for Rooms & Leaderboards](docs/adr/0002-sqlite-wal-for-rooms-and-leaderboards.md)
- [ADR 0003: Cube-Level Upgrade Cap, Economy & Prestige Rebalance](docs/adr/0003-cube-level-cap-economy-and-prestige-rebalance.md)
