import { validateRunSubmission } from '../engine/RunVerifier';
import type { GameMode, RunSubmissionInput } from '../engine/types';
import { getDb, getServerSecret } from './client';
import { getRoomByCode, type RunRow } from './rooms';

export interface SubmitRunResult {
  ok: boolean;
  status: number;
  isOfficial?: boolean;
  runId?: number | bigint;
  error?: string;
}

export function submitVerifiedRun(
  input: RunSubmissionInput,
  secretOverride?: string
): SubmitRunResult {
  const roomCode = input.roomCode ? input.roomCode.trim().toUpperCase() : null;
  if (roomCode) {
    const room = getRoomByCode(roomCode);
    if (!room) {
      return { ok: false, status: 404, error: 'Room not found' };
    }
    if (room.game_mode !== input.mode) {
      return { ok: false, status: 400, error: 'Game mode does not match room mode' };
    }
  }

  const secret = secretOverride ?? getServerSecret();
  const verification = validateRunSubmission({ ...input, roomCode }, secret);
  if (!verification.valid || !verification.serverSignature) {
    return { ok: false, status: 400, error: verification.reason ?? 'Invalid run submission' };
  }

  const db = getDb();
  const isOfficialInt = verification.isOfficial ? 1 : 0;
  const info = db
    .prepare(
      `INSERT INTO runs (
        room_code, game_mode, player_name, time_ms, peak_dps,
        prestiges, weapon_used, passives_json, is_official, run_signature
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      roomCode,
      input.mode,
      input.playerName.trim(),
      Math.round(input.timeMs),
      input.peakDps,
      input.prestiges,
      input.weaponUsed,
      JSON.stringify(input.passives),
      isOfficialInt,
      verification.serverSignature
    );

  return {
    ok: true,
    status: 201,
    isOfficial: verification.isOfficial,
    runId: info.lastInsertRowid,
  };
}

export function getGlobalLeaderboard(gameMode: GameMode, limit = 50): RunRow[] {
  const db = getDb();
  return db
    .prepare(
      `SELECT id, room_code, game_mode, player_name, time_ms, peak_dps, prestiges, weapon_used, passives_json, is_official, run_signature, created_at
       FROM runs
       WHERE game_mode = ? AND is_official = 1
       ORDER BY time_ms ASC
       LIMIT ?`
    )
    .all(gameMode, limit) as RunRow[];
}
