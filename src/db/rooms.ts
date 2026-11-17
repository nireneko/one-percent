import crypto from 'node:crypto';
import type { GameMode } from '../engine/types';
import { getDb } from './client';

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
  is_official: number;
  run_signature: string;
  created_at: number;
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
  const digits = crypto.randomInt(100, 9999);
  return `${prefix}-${digits}`;
}

export function createRoom(params: {
  name: string;
  gameMode: GameMode;
  fixedSeed?: boolean;
}): RoomRow {
  const cleanName = params.name.trim().slice(0, 48);
  if (cleanName.length < 2) {
    throw new Error('Room name must be at least 2 characters');
  }
  if (params.gameMode !== 'sprint_300' && params.gameMode !== 'full_1000') {
    throw new Error('Invalid game mode');
  }

  const db = getDb();
  const seed = crypto.randomInt(100000, 2147483647);
  const fixedSeedInt = params.fixedSeed === false ? 0 : 1;

  for (let attempt = 0; attempt < 8; attempt++) {
    const code = generateCandidateCode(cleanName);
    const existing = db.prepare('SELECT code FROM rooms WHERE code = ?').get(code);
    if (existing) continue;

    db.prepare(
      'INSERT INTO rooms (code, name, game_mode, seed, fixed_seed) VALUES (?, ?, ?, ?, ?)'
    ).run(code, cleanName, params.gameMode, seed, fixedSeedInt);

    const created = getRoomByCode(code);
    if (created) return created;
  }

  throw new Error('Unable to allocate unique room code');
}

export function getRoomByCode(code: string): RoomRow | null {
  const normalized = code.trim().toUpperCase();
  if (!normalized) return null;
  const db = getDb();
  const row = db
    .prepare('SELECT code, name, game_mode, seed, fixed_seed, created_at FROM rooms WHERE code = ?')
    .get(normalized) as RoomRow | undefined;
  return row ?? null;
}

function escapeLike(term: string): string {
  return term.replace(/[\\%_]/g, '\\$&');
}

export function searchRooms(query: string, limit = 20): RoomRow[] {
  const db = getDb();
  const clean = query.trim();
  if (!clean) {
    return db
      .prepare(
        'SELECT code, name, game_mode, seed, fixed_seed, created_at FROM rooms ORDER BY created_at DESC LIMIT ?'
      )
      .all(limit) as RoomRow[];
  }
  const pattern = `%${escapeLike(clean)}%`;
  return db
    .prepare(
      "SELECT code, name, game_mode, seed, fixed_seed, created_at FROM rooms WHERE code LIKE ? ESCAPE '\\' OR name LIKE ? ESCAPE '\\' ORDER BY created_at DESC LIMIT ?"
    )
    .all(pattern, pattern, limit) as RoomRow[];
}

export function getRoomLeaderboard(code: string, limit = 50): RunRow[] {
  const normalized = code.trim().toUpperCase();
  const db = getDb();
  return db
    .prepare(
      `SELECT id, room_code, game_mode, player_name, time_ms, peak_dps, prestiges, weapon_used, passives_json, is_official, run_signature, created_at
       FROM runs
       WHERE room_code = ? AND is_official = 1
       ORDER BY time_ms ASC
       LIMIT ?`
    )
    .all(normalized, limit) as RunRow[];
}
