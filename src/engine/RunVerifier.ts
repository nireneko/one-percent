import { getCumulativeHp, getModeTargetLevel } from './FormulaEngine';
import { isValidPassiveId } from './passives';
import type { GameMode, OwnedPassive, PassiveId, RunSubmissionInput, UpgradeId, WeaponId } from './types';
import { UPGRADE_IDS, isValidUpgradeId } from './upgrades';
import { isWeaponUnlocked } from './weapons';

// Pure TypeScript SHA-256 + HMAC-SHA256 so this module runs identically in Browser, Node, and Vitest.
const K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

function rotr(x: number, n: number): number {
  return (x >>> n) | (x << (32 - n));
}

function sha256Bytes(data: Uint8Array): Uint8Array {
  const len = data.length;
  const bitLen = len * 8;
  const paddedLen = Math.ceil((len + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(data);
  padded[len] = 0x80;

  const view = new DataView(padded.buffer);
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(paddedLen - 4, bitLen >>> 0, false);

  let h0 = 0x6a09e667;
  let h1 = 0xbb67ae85;
  let h2 = 0x3c6ef372;
  let h3 = 0xa54ff53a;
  let h4 = 0x510e527f;
  let h5 = 0x9b05688c;
  let h6 = 0x1f83d9ab;
  let h7 = 0x5be0cd19;

  const w = new Uint32Array(64);
  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i++) {
      w[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }

    let a = h0;
    let b = h1;
    let c = h2;
    let d = h3;
    let e = h4;
    let f = h5;
    let g = h6;
    let h = h7;

    for (let i = 0; i < 64; i++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + K[i] + w[i]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;

      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    h0 = (h0 + a) >>> 0;
    h1 = (h1 + b) >>> 0;
    h2 = (h2 + c) >>> 0;
    h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0;
    h5 = (h5 + f) >>> 0;
    h6 = (h6 + g) >>> 0;
    h7 = (h7 + h) >>> 0;
  }

  const out = new Uint8Array(32);
  const outView = new DataView(out.buffer);
  [h0, h1, h2, h3, h4, h5, h6, h7].forEach((val, idx) => outView.setUint32(idx * 4, val, false));
  return out;
}

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function hmacSha256Hex(secret: string, message: string): string {
  const enc = new TextEncoder();
  let keyBytes: Uint8Array = enc.encode(secret);
  if (keyBytes.length > 64) {
    keyBytes = sha256Bytes(keyBytes);
  }
  const blockKey = new Uint8Array(64);
  blockKey.set(keyBytes);

  const ipad = new Uint8Array(64);
  const opad = new Uint8Array(64);
  for (let i = 0; i < 64; i++) {
    ipad[i] = blockKey[i] ^ 0x36;
    opad[i] = blockKey[i] ^ 0x5c;
  }

  const msgBytes = enc.encode(message);
  const inner = new Uint8Array(64 + msgBytes.length);
  inner.set(ipad);
  inner.set(msgBytes, 64);
  const innerHash = sha256Bytes(inner);

  const outer = new Uint8Array(64 + 32);
  outer.set(opad);
  outer.set(innerHash, 64);
  return toHex(sha256Bytes(outer));
}

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

function serializePassivesForDigest(passives: readonly (PassiveId | OwnedPassive)[]): string {
  return passives
    .map((p) => (typeof p === 'string' ? p : `${p.id}:${Math.round(p.level)}`))
    .join(',');
}

function serializeUpgradesForDigest(upgrades?: Partial<Record<UpgradeId, number>>): string | null {
  if (!upgrades) return null;
  return UPGRADE_IDS.map((id) => `${id}:${Math.round(upgrades[id] ?? 0)}`).join(',');
}

export function computeClientRunDigest(
  payload: Omit<RunSubmissionInput, 'digest' | 'runToken'>
): string {
  const parts: Array<string | number> = [
    payload.mode,
    payload.roomCode ?? '',
    payload.playerName.trim(),
    payload.seed,
    Math.round(payload.timeMs),
    payload.peakDps.toFixed(2),
    payload.prestiges,
    payload.weaponUsed,
    serializePassivesForDigest(payload.passives),
    payload.finalLevel,
    Math.round(payload.totalDamage),
  ];
  const upgradesPart = serializeUpgradesForDigest(payload.upgrades);
  if (upgradesPart !== null) {
    parts.push(upgradesPart);
  }
  const canonical = parts.join('|');
  return toHex(sha256Bytes(new TextEncoder().encode(canonical)));
}

export function createRunToken(
  params: { mode: GameMode; seed: number; issuedAt: number },
  secret: string
): string {
  const body = `${params.mode}:${params.seed}:${params.issuedAt}`;
  const sig = hmacSha256Hex(secret, body);
  return `${body}:${sig}`;
}

export function verifyRunToken(
  token: string,
  expectedMode: GameMode,
  expectedSeed: number,
  secret: string,
  maxAgeMs = 4 * 60 * 60 * 1000
): boolean {
  const parts = token.split(':');
  if (parts.length !== 4) return false;
  const [mode, seedStr, issuedStr, sig] = parts;
  if (mode !== expectedMode) return false;
  if (Number(seedStr) !== expectedSeed) return false;
  const issuedAt = Number(issuedStr);
  if (!Number.isFinite(issuedAt)) return false;
  if (Date.now() - issuedAt > maxAgeMs) return false;

  const expectedSig = hmacSha256Hex(secret, `${mode}:${seedStr}:${issuedStr}`);
  return constantTimeEqual(sig, expectedSig);
}

const MIN_PLAUSIBLE_TIME_MS: Record<GameMode, number> = {
  sprint_300: 10_000,
  full_1000: 30_000,
};

export interface RunValidationResult {
  valid: boolean;
  isOfficial: boolean;
  reason?: string;
  serverSignature?: string;
}

export function validateRunSubmission(
  input: RunSubmissionInput,
  serverSecret: string
): RunValidationResult {
  if (input.mode !== 'sprint_300' && input.mode !== 'full_1000') {
    return { valid: false, isOfficial: false, reason: 'Invalid game mode' };
  }

  const cleanName = input.playerName?.trim() ?? '';
  if (cleanName.length < 1 || cleanName.length > 24) {
    return { valid: false, isOfficial: false, reason: 'Invalid player name length' };
  }

  const targetLevel = getModeTargetLevel(input.mode);
  if (input.finalLevel < targetLevel) {
    return { valid: false, isOfficial: false, reason: 'Run did not reach target level' };
  }

  if (!Number.isFinite(input.timeMs) || input.timeMs < MIN_PLAUSIBLE_TIME_MS[input.mode]) {
    return { valid: false, isOfficial: false, reason: 'Run time below physical plausibility bound' };
  }

  if (!Number.isFinite(input.peakDps) || input.peakDps <= 0) {
    return { valid: false, isOfficial: false, reason: 'Invalid peak DPS' };
  }

  const minHpRequired = getCumulativeHp(input.mode);
  if (!Number.isFinite(input.totalDamage) || input.totalDamage < minHpRequired * 0.9) {
    return { valid: false, isOfficial: false, reason: 'Total damage incoherent with mode HP' };
  }

  const validWeapons: WeaponId[] = ['pistol', 'rifle', 'shotgun', 'katana', 'railgun'];
  if (!validWeapons.includes(input.weaponUsed) || !isWeaponUnlocked(input.weaponUsed, targetLevel, input.mode)) {
    return { valid: false, isOfficial: false, reason: 'Invalid weapon for mode' };
  }

  if (!Array.isArray(input.passives) || input.passives.length > 8) {
    return { valid: false, isOfficial: false, reason: 'Invalid passive powers count' };
  }
  const uniquePassives = new Set<PassiveId>();
  for (const p of input.passives) {
    const id = typeof p === 'string' ? p : p?.id;
    const level = typeof p === 'string' ? 1 : p?.level;
    if (
      typeof id !== 'string' ||
      !isValidPassiveId(id) ||
      uniquePassives.has(id) ||
      !Number.isInteger(level) ||
      level < 0 ||
      level > 1_000_000
    ) {
      return { valid: false, isOfficial: false, reason: 'Invalid or duplicate passive power' };
    }
    uniquePassives.add(id);
  }

  if (input.upgrades !== undefined) {
    if (typeof input.upgrades !== 'object' || input.upgrades === null || Array.isArray(input.upgrades)) {
      return { valid: false, isOfficial: false, reason: 'Invalid upgrades payload' };
    }
    for (const [key, val] of Object.entries(input.upgrades)) {
      if (!isValidUpgradeId(key) || !Number.isInteger(val) || (val as number) < 0 || (val as number) > 1_000_000) {
        return { valid: false, isOfficial: false, reason: 'Invalid upgrade entry' };
      }
    }
  }

  const expectedDigest = computeClientRunDigest({
    mode: input.mode,
    roomCode: input.roomCode,
    playerName: cleanName,
    seed: input.seed,
    timeMs: input.timeMs,
    peakDps: input.peakDps,
    prestiges: input.prestiges,
    weaponUsed: input.weaponUsed,
    passives: input.passives,
    upgrades: input.upgrades,
    finalLevel: input.finalLevel,
    totalDamage: input.totalDamage,
  });

  if (!constantTimeEqual(input.digest ?? '', expectedDigest)) {
    return { valid: false, isOfficial: false, reason: 'Run digest mismatch' };
  }

  const tokenOk = input.runToken
    ? verifyRunToken(input.runToken, input.mode, input.seed, serverSecret)
    : false;

  const serverSignature = hmacSha256Hex(serverSecret, `${expectedDigest}:${tokenOk ? '1' : '0'}`);
  return {
    valid: true,
    isOfficial: tokenOk,
    serverSignature,
  };
}
