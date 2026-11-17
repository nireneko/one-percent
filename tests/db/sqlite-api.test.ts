import Database from 'better-sqlite3';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  getDb,
  setDbOverride,
  type D1DatabaseLike,
  type D1PreparedStatementLike,
} from '../../src/db/client';
import { createRoom, getRoomByCode, getRoomLeaderboard, searchRooms } from '../../src/db/rooms';
import { getGlobalLeaderboard, submitVerifiedRun } from '../../src/db/runs';
import schemaSql from '../../src/db/schema.sql?raw';
import { computeClientRunDigest, createRunToken } from '../../src/engine/RunVerifier';

function createBetterSqliteD1Adapter(sqlite: Database.Database): D1DatabaseLike {
  const wrapStatement = (
    stmt: Database.Statement,
    boundArgs: unknown[] = []
  ): D1PreparedStatementLike => ({
    bind(...values: unknown[]) {
      return wrapStatement(stmt, values);
    },
    async first<T = Record<string, unknown>>(colName?: string): Promise<T | null> {
      const row = stmt.get(...boundArgs) as Record<string, unknown> | undefined;
      if (!row) return null;
      if (colName) return (row[colName] as T) ?? null;
      return row as T;
    },
    async all<T = Record<string, unknown>>(): Promise<{ results: T[] }> {
      const results = stmt.all(...boundArgs) as T[];
      return { results };
    },
    async run() {
      const info = stmt.run(...boundArgs);
      return {
        meta: {
          last_row_id: Number(info.lastInsertRowid),
          changes: info.changes,
        },
      };
    },
  });

  return {
    prepare(query: string) {
      return wrapStatement(sqlite.prepare(query));
    },
  };
}

describe('D1 Adapter & Rooms/Runs Persistence', () => {
  let sqlite: Database.Database;
  const secret = 'integration-test-secret';

  beforeAll(() => {
    sqlite = new Database(':memory:');
    sqlite.pragma('foreign_keys = ON');
    sqlite.exec(schemaSql);
    setDbOverride(createBetterSqliteD1Adapter(sqlite));
    process.env.ONE_PERCENT_SECRET = secret;
  });

  afterAll(() => {
    setDbOverride(null);
    sqlite.close();
    delete process.env.ONE_PERCENT_SECRET;
  });

  it('initializes schema tables and indexes via D1 adapter', async () => {
    const db = await getDb();
    const { results } = await db
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table'")
      .all<{ name: string }>();
    const tables = results.map((r) => r.name);
    expect(tables).toContain('rooms');
    expect(tables).toContain('runs');
  });

  it('creates rooms with short shareable codes and retrieves them via lookup & search', async () => {
    const room = await createRoom({
      name: 'Pique del Curro',
      gameMode: 'sprint_300',
      fixedSeed: true,
    });

    expect(room.code).toMatch(/^[A-Z0-9-]+$/);
    expect(room.name).toBe('Pique del Curro');
    expect(room.game_mode).toBe('sprint_300');
    expect(room.fixed_seed).toBe(1);
    expect(room.seed).toBeGreaterThan(0);

    const fetched = await getRoomByCode(room.code);
    expect(fetched?.code).toBe(room.code);

    const results = await searchRooms('Curro');
    expect(results.some((r) => r.code === room.code)).toBe(true);
  });

  it('validates and persists verified runs to both room and global leaderboards', async () => {
    const room = await createRoom({
      name: 'Sala Torneo',
      gameMode: 'sprint_300',
      fixedSeed: true,
    });

    const basePayload = {
      mode: 'sprint_300' as const,
      roomCode: room.code,
      playerName: 'Marcos',
      seed: room.seed,
      timeMs: 522150,
      peakDps: 950.4,
      prestiges: 2,
      weaponUsed: 'railgun' as const,
      passives: ['meteor', 'lightning', 'laser'] as const,
      finalLevel: 300,
      totalDamage: 21000000,
    };

    const runToken = createRunToken(
      { mode: basePayload.mode, seed: basePayload.seed, issuedAt: Date.now() },
      secret
    );
    const digest = computeClientRunDigest(basePayload);

    const saved = await submitVerifiedRun({ ...basePayload, digest, runToken }, secret);
    expect(saved.ok).toBe(true);
    expect(saved.isOfficial).toBe(true);

    const roomBoard = await getRoomLeaderboard(room.code);
    expect(roomBoard).toHaveLength(1);
    expect(roomBoard[0].player_name).toBe('Marcos');
    expect(roomBoard[0].time_ms).toBe(522150);

    const globalBoard = await getGlobalLeaderboard('sprint_300');
    expect(globalBoard.some((r) => r.player_name === 'Marcos' && r.room_code === room.code)).toBe(
      true
    );
  });

  it('rejects runs with tampered digests or impossible completion times', async () => {
    const tampered = await submitVerifiedRun(
      {
        mode: 'sprint_300',
        roomCode: null,
        playerName: 'BadActor',
        seed: 123,
        timeMs: 2000,
        peakDps: 50000,
        prestiges: 0,
        weaponUsed: 'pistol',
        passives: [],
        finalLevel: 300,
        totalDamage: 40000,
        digest: 'tampered',
      },
      secret
    );
    expect(tampered.ok).toBe(false);
    expect(tampered.status).toBe(400);
  });
});
