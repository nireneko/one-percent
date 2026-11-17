import type { GameMode } from '../engine/types';
import { getDb, type D1DatabaseLike } from './client';

export interface RoomRow {
  code: string;
  name: string;
  game_mode: GameMode;
  seed: number;
  fixed_seed: number;
  created_at: number;
}

export interface RunRow {
  id: number;
  room_code: string | null;
  game_mode: GameMode;
  player_name: string;
  time_ms: number;
  peak_dps: number;
  prestiges: number;
  weapon_used: string;
  passives_json: string;
  upgrades_json: string;
  is_official: number;
  run_signature: string;
  created_at: number;
}

function randomInt(min: number, maxExclusive: number): number {
  const range = maxExclusive - min;
  const maxUnbiased = Math.floor(0x100000000 / range) * range;
  const buf = new Uint32Array(1);
  while (true) {
    globalThis.crypto.getRandomValues(buf);
    if (buf[0] < maxUnbiased) {
      return min + (buf[0] % range);
    }
  }
}

function generateCandidateCode(roomName: string): string {
  const slug = roomName
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, ' ')
    .trim()
    .split(/\s+/)
    .pop();

  const prefix = slug && slug.length >= 2 ? slug.slice(0, 5) : 'ONE';
  const digits = randomInt(100, 9999);
  return `${prefix}-${digits}`;
}

export async function createRoom(
  params: {
    name: string;
    gameMode: GameMode;
    fixedSeed?: boolean;
  },
  dbOverride?: D1DatabaseLike
): Promise<RoomRow> {
  const cleanName = params.name.trim().slice(0, 48);
  if (cleanName.length < 2) {
    throw new Error('Room name must be at least 2 characters');
  }
  if (params.gameMode !== 'sprint_300' && params.gameMode !== 'full_1000') {
    throw new Error('Invalid game mode');
  }

  const db = await getDb(dbOverride);
  const seed = randomInt(100000, 2147483647);
  const fixedSeedInt = params.fixedSeed === false ? 0 : 1;

  for (let attempt = 0; attempt < 8; attempt++) {
    const code = generateCandidateCode(cleanName);
    const existing = await db
      .prepare('SELECT code FROM rooms WHERE code = ?')
      .bind(code)
      .first<{ code: string }>();
    if (existing) continue;

    await db
      .prepare(
        'INSERT INTO rooms (code, name, game_mode, seed, fixed_seed) VALUES (?, ?, ?, ?, ?)'
      )
      .bind(code, cleanName, params.gameMode, seed, fixedSeedInt)
      .run();

    const created = await getRoomByCode(code, db);
    if (created) return created;
  }

  throw new Error('Unable to allocate unique room code');
}

export async function getRoomByCode(
  code: string,
  dbOverride?: D1DatabaseLike
): Promise<RoomRow | null> {
  const normalized = code.trim().toUpperCase();
  if (!normalized) return null;
  const db = await getDb(dbOverride);
  const row = await db
    .prepare('SELECT code, name, game_mode, seed, fixed_seed, created_at FROM rooms WHERE code = ?')
    .bind(normalized)
    .first<RoomRow>();
  return row ?? null;
}

function escapeLike(term: string): string {
  return term.replace(/[\\%_]/g, '\\$&');
}

export async function searchRooms(
  query: string,
  limit = 20,
  dbOverride?: D1DatabaseLike
): Promise<RoomRow[]> {
  const db = await getDb(dbOverride);
  const clean = query.trim();
  if (!clean) {
    const { results } = await db
      .prepare(
        'SELECT code, name, game_mode, seed, fixed_seed, created_at FROM rooms ORDER BY created_at DESC LIMIT ?'
      )
      .bind(limit)
      .all<RoomRow>();
    return results;
  }
  const pattern = `%${escapeLike(clean)}%`;
  const { results } = await db
    .prepare(
      "SELECT code, name, game_mode, seed, fixed_seed, created_at FROM rooms WHERE code LIKE ? ESCAPE '\\' OR name LIKE ? ESCAPE '\\' ORDER BY created_at DESC LIMIT ?"
    )
    .bind(pattern, pattern, limit)
    .all<RoomRow>();
  return results;
}

export async function getRoomLeaderboard(
  code: string,
  limit = 50,
  dbOverride?: D1DatabaseLike
): Promise<RunRow[]> {
  const normalized = code.trim().toUpperCase();
  const db = await getDb(dbOverride);
  const { results } = await db
    .prepare(
      `SELECT id, room_code, game_mode, player_name, time_ms, peak_dps, prestiges, weapon_used, passives_json, upgrades_json, is_official, run_signature, created_at
       FROM runs
       WHERE room_code = ? AND is_official = 1
       ORDER BY time_ms ASC
       LIMIT ?`
    )
    .bind(normalized, limit)
    .all<RunRow>();
  return results;
}
