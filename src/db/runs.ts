import { validateRunSubmission } from '../engine/RunVerifier';
import type { GameMode, LeaderboardPeriod, RunSubmissionInput } from '../engine/types';
import { getDb, getServerSecret, type D1DatabaseLike } from './client';
import { getRoomByCode, type RunRow } from './rooms';

export interface SubmitRunResult {
  ok: boolean;
  status: number;
  isOfficial?: boolean;
  runId?: number | bigint;
  error?: string;
}

export async function submitVerifiedRun(
  input: RunSubmissionInput,
  secretOverride?: string,
  dbOverride?: D1DatabaseLike
): Promise<SubmitRunResult> {
  const db = await getDb(dbOverride);
  const roomCode = input.roomCode ? input.roomCode.trim().toUpperCase() : null;
  if (roomCode) {
    const room = await getRoomByCode(roomCode, db);
    if (!room) {
      return { ok: false, status: 404, error: 'Room not found' };
    }
    if (room.game_mode !== input.mode) {
      return { ok: false, status: 400, error: 'Game mode does not match room mode' };
    }
  }

  const secret = await getServerSecret(secretOverride);
  const verification = validateRunSubmission({ ...input, roomCode }, secret);
  if (!verification.valid || !verification.serverSignature) {
    return { ok: false, status: 400, error: verification.reason ?? 'Invalid run submission' };
  }

  const isOfficialInt = verification.isOfficial ? 1 : 0;
  const info = await db
    .prepare(
      `INSERT INTO runs (
        room_code, game_mode, player_name, time_ms, peak_dps,
        prestiges, weapon_used, passives_json, upgrades_json, is_official, run_signature
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      roomCode,
      input.mode,
      input.playerName.trim(),
      Math.round(input.timeMs),
      input.peakDps,
      input.prestiges,
      input.weaponUsed,
      JSON.stringify(input.passives),
      JSON.stringify(input.upgrades ?? {}),
      isOfficialInt,
      verification.serverSignature
    )
    .run();

  return {
    ok: true,
    status: 201,
    isOfficial: verification.isOfficial,
    runId: info.meta.last_row_id,
  };
}

const PERIOD_SECONDS: Record<Exclude<LeaderboardPeriod, 'all'>, number> = {
  weekly: 7 * 86_400,
  monthly: 30 * 86_400,
};

export async function getGlobalLeaderboard(
  gameMode: GameMode,
  limit = 100,
  dbOverride?: D1DatabaseLike,
  period: LeaderboardPeriod = 'all',
  nowSeconds = Math.floor(Date.now() / 1000)
): Promise<RunRow[]> {
  const db = await getDb(dbOverride);
  if (period === 'weekly' || period === 'monthly') {
    const minCreatedAt = nowSeconds - PERIOD_SECONDS[period];
    const { results } = await db
      .prepare(
        `SELECT id, room_code, game_mode, player_name, time_ms, peak_dps, prestiges, weapon_used, passives_json, upgrades_json, is_official, run_signature, created_at
         FROM runs
         WHERE game_mode = ? AND is_official = 1 AND created_at >= ?
         ORDER BY time_ms ASC
         LIMIT ?`
      )
      .bind(gameMode, minCreatedAt, limit)
      .all<RunRow>();
    return results;
  }

  const { results } = await db
    .prepare(
      `SELECT id, room_code, game_mode, player_name, time_ms, peak_dps, prestiges, weapon_used, passives_json, upgrades_json, is_official, run_signature, created_at
       FROM runs
       WHERE game_mode = ? AND is_official = 1
       ORDER BY time_ms ASC
       LIMIT ?`
    )
    .bind(gameMode, limit)
    .all<RunRow>();
  return results;
}
