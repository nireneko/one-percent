import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { closeDb, getDb } from '../../src/db/client';
import { createRoom, getRoomByCode, getRoomLeaderboard, searchRooms } from '../../src/db/rooms';
import { getGlobalLeaderboard, submitVerifiedRun } from '../../src/db/runs';
import { computeClientRunDigest, createRunToken } from '../../src/engine/RunVerifier';

describe('SQLite WAL & Rooms/Runs Persistence', () => {
  let tmpDir: string;
  const secret = 'integration-test-secret';

  beforeAll(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'onepercent-db-'));
    process.env.ONE_PERCENT_DB_PATH = path.join(tmpDir, 'test.db');
    process.env.ONE_PERCENT_SECRET = secret;
  });

  afterAll(() => {
    closeDb();
    delete process.env.ONE_PERCENT_DB_PATH;
    delete process.env.ONE_PERCENT_SECRET;
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('initializes SQLite in WAL mode with schema tables and indexes', () => {
    const db = getDb();
    const journalMode = db.pragma('journal_mode', { simple: true });
    expect(String(journalMode).toLowerCase()).toBe('wal');

    const tables = db
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table'")
      .all()
      .map((r) => (r as { name: string }).name);
    expect(tables).toContain('rooms');
    expect(tables).toContain('runs');
  });

  it('creates rooms with short shareable codes and retrieves them via lookup & search', () => {
    const room = createRoom({
      name: 'Pique del Curro',
      gameMode: 'sprint_300',
      fixedSeed: true,
    });

    expect(room.code).toMatch(/^[A-Z0-9-]+$/);
    expect(room.name).toBe('Pique del Curro');
    expect(room.game_mode).toBe('sprint_300');
    expect(room.fixed_seed).toBe(1);
    expect(room.seed).toBeGreaterThan(0);

    const fetched = getRoomByCode(room.code);
    expect(fetched?.code).toBe(room.code);

    const results = searchRooms('Curro');
    expect(results.some((r) => r.code === room.code)).toBe(true);
  });

  it('validates and persists verified runs to both room and global leaderboards', () => {
    const room = createRoom({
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

    const saved = submitVerifiedRun({ ...basePayload, digest, runToken }, secret);
    expect(saved.ok).toBe(true);
    expect(saved.isOfficial).toBe(true);

    const roomBoard = getRoomLeaderboard(room.code);
    expect(roomBoard).toHaveLength(1);
    expect(roomBoard[0].player_name).toBe('Marcos');
    expect(roomBoard[0].time_ms).toBe(522150);

    const globalBoard = getGlobalLeaderboard('sprint_300');
    expect(globalBoard.some((r) => r.player_name === 'Marcos' && r.room_code === room.code)).toBe(
      true
    );
  });

  it('rejects runs with tampered digests or impossible completion times', () => {
    const tampered = submitVerifiedRun(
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
