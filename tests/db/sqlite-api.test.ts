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
import { getCumulativeHp } from '../../src/engine/FormulaEngine';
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

  it('persists upgrade and passive levels and filters global leaderboards by weekly, monthly, and all-time periods', async () => {
    const nowSec = Math.floor(Date.now() / 1000);

    const submitWithAge = async (name: string, timeMs: number, ageDays: number) => {
      const payload = {
        mode: 'full_1000' as const,
        roomCode: null,
        playerName: name,
        seed: 1000 + ageDays,
        timeMs,
        peakDps: 5000,
        prestiges: 4,
        weaponUsed: 'railgun' as const,
        passives: [
          { id: 'meteor' as const, level: 7 },
          { id: 'laser' as const, level: 4 },
        ],
        upgrades: {
          damage: 120,
          fireRate: 90,
          critChance: 50,
          critDamage: 75,
          coinDrop: 30,
          coinPurity: 40,
          shopDiscount: 25,
          overclockPower: 12,
        },
        finalLevel: 1000,
        totalDamage: Math.ceil(getCumulativeHp('full_1000')),
      };
      const runToken = createRunToken({ mode: payload.mode, seed: payload.seed, issuedAt: Date.now() }, secret);
      const digest = computeClientRunDigest(payload);
      const res = await submitVerifiedRun({ ...payload, digest, runToken }, secret);
      expect(res.ok).toBe(true);
      sqlite
        .prepare('UPDATE runs SET created_at = ? WHERE id = ?')
        .run(nowSec - ageDays * 86_400, Number(res.runId));
    };

    await submitWithAge('AncientCheater', 35000, 45); // > 30 days ago (only in 'all')
    await submitWithAge('MonthlyLeader', 40000, 15); // 15 days ago (in 'monthly' and 'all')
    await submitWithAge('WeeklyLeader', 45000, 2); // 2 days ago (in 'weekly', 'monthly', 'all')

    const allBoard = await getGlobalLeaderboard('full_1000', 100, undefined, 'all', nowSec);
    expect(allBoard.map((r) => r.player_name)).toEqual([
      'AncientCheater',
      'MonthlyLeader',
      'WeeklyLeader',
    ]);

    const monthlyBoard = await getGlobalLeaderboard('full_1000', 100, undefined, 'monthly', nowSec);
    expect(monthlyBoard.map((r) => r.player_name)).toEqual(['MonthlyLeader', 'WeeklyLeader']);

    const weeklyBoard = await getGlobalLeaderboard('full_1000', 100, undefined, 'weekly', nowSec);
    expect(weeklyBoard.map((r) => r.player_name)).toEqual(['WeeklyLeader']);
    expect(JSON.parse(weeklyBoard[0].upgrades_json)).toMatchObject({ damage: 120, overclockPower: 12 });
    expect(JSON.parse(weeklyBoard[0].passives_json)).toEqual([
      { id: 'meteor', level: 7 },
      { id: 'laser', level: 4 },
    ]);
  });

  it('defaults global leaderboard limit to 100 without pagination', async () => {
    const db = await getDb();
    const stmt = sqlite.prepare(
      `INSERT INTO runs (room_code, game_mode, player_name, time_ms, peak_dps, prestiges, weapon_used, passives_json, upgrades_json, is_official, run_signature)
       VALUES (NULL, 'sprint_300', ?, ?, 100, 0, 'pistol', '[]', '{}', 1, 'sig')`
    );
    for (let i = 0; i < 105; i++) {
      stmt.run(`Runner${i}`, 100000 + i);
    }
    expect(db).toBeDefined();

    const board = await getGlobalLeaderboard('sprint_300');
    expect(board).toHaveLength(100);
  });
});
