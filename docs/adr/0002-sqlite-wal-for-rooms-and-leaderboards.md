# ADR 0002: SQLite WAL Persistence for Rooms and Leaderboards

- **Status:** Accepted
- **Date:** 2026-11-17

## Context

The application needs persistent private rooms (with optional fixed seeds and short shareable codes) and fast global/room leaderboard queries under Astro SSR without requiring external database infrastructure.

## Decision

Use embedded SQLite via `better-sqlite3` configured in WAL mode (`src/db/client.ts`), with two tables (`rooms`, `runs`) and two composite covering indexes (`idx_leaderboard_global`, `idx_leaderboard_room`) in `src/db/schema.sql`.

## Consequences

- **Positive:** Zero external DB setup, concurrent read/write safety under WAL, and sub-millisecond leaderboard queries ordered by `(game_mode, is_official, time_ms ASC)`.
- **Negative:** Single-node persistence (local disk volume required in production); horizontal multi-instance scaling would require migrating `src/db/` to a shared database.
