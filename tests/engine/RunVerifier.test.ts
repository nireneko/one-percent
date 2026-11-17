import { describe, expect, it } from 'vitest';
import {
  computeClientRunDigest,
  createRunToken,
  validateRunSubmission,
  verifyRunToken,
} from '../../src/engine/RunVerifier';

describe('RunVerifier — Coherence & HMAC Verification', () => {
  const secret = 'test-secret-key';

  it('issues and verifies an HMAC run token bound to mode, seed, and expiry', () => {
    const token = createRunToken({ mode: 'sprint_300', seed: 4829, issuedAt: Date.now() }, secret);
    expect(verifyRunToken(token, 'sprint_300', 4829, secret)).toBe(true);
    expect(verifyRunToken(token, 'full_1000', 4829, secret)).toBe(false);
    expect(verifyRunToken(token, 'sprint_300', 9999, secret)).toBe(false);

    const expired = createRunToken({ mode: 'sprint_300', seed: 4829, issuedAt: 1700000000000 }, secret);
    expect(verifyRunToken(expired, 'sprint_300', 4829, secret)).toBe(false);
  });

  it('validates legitimate Sprint and Marathon runs with coherent telemetry and digest', () => {
    const payload = {
      mode: 'sprint_300' as const,
      roomCode: 'CURRO-99',
      playerName: 'Marcos',
      seed: 4829,
      timeMs: 522150,
      peakDps: 840.5,
      prestiges: 2,
      weaponUsed: 'railgun' as const,
      passives: ['meteor', 'lightning', 'laser'] as const,
      finalLevel: 300,
      totalDamage: 21000000,
    };

    const digest = computeClientRunDigest(payload);
    const token = createRunToken({ mode: 'sprint_300', seed: 4829, issuedAt: Date.now() }, secret);

    const result = validateRunSubmission(
      { ...payload, digest, runToken: token },
      secret
    );
    expect(result.valid).toBe(true);
    expect(result.isOfficial).toBe(true);
  });

  it('flags physically impossible speedrun times or tampered digests as unofficial/invalid', () => {
    const impossible = {
      mode: 'sprint_300' as const,
      roomCode: null,
      playerName: 'Cheater',
      seed: 100,
      timeMs: 500, // 0.5 seconds for 300 levels is physically impossible
      peakDps: 999999,
      prestiges: 0,
      weaponUsed: 'pistol' as const,
      passives: [],
      finalLevel: 300,
      totalDamage: 20000000,
    };
    const digest = computeClientRunDigest(impossible);
    const res = validateRunSubmission({ ...impossible, digest }, secret);
    expect(res.valid).toBe(false);
    expect(res.reason).toMatch(/time/i);
  });

  it('rejects invalid passive lists or weapons not unlocked in mode', () => {
    const badPassives = {
      mode: 'sprint_300' as const,
      roomCode: null,
      playerName: 'Tester',
      seed: 100,
      timeMs: 400000,
      peakDps: 500,
      prestiges: 1,
      weaponUsed: 'pistol' as const,
      passives: ['invalid_passive'] as never[],
      finalLevel: 300,
      totalDamage: 40000,
    };
    const res = validateRunSubmission({ ...badPassives, digest: 'bad' }, secret);
    expect(res.valid).toBe(false);
  });

  it('validates runs with passive levels and upgrade levels, and rejects invalid upgrade entries', () => {
    const payload = {
      mode: 'sprint_300' as const,
      roomCode: null,
      playerName: 'Builder',
      seed: 777,
      timeMs: 350000,
      peakDps: 1200,
      prestiges: 1,
      weaponUsed: 'shotgun' as const,
      passives: [
        { id: 'meteor' as const, level: 5 },
        { id: 'echo' as const, level: 3 },
      ],
      upgrades: {
        damage: 80,
        fireRate: 60,
        critChance: 25,
        critDamage: 40,
        coinDrop: 15,
        coinPurity: 20,
        shopDiscount: 10,
        overclockPower: 5,
      },
      finalLevel: 300,
      totalDamage: 22000000,
    };

    const digest = computeClientRunDigest(payload);
    const token = createRunToken({ mode: 'sprint_300', seed: 777, issuedAt: Date.now() }, secret);
    const validRes = validateRunSubmission({ ...payload, digest, runToken: token }, secret);
    expect(validRes.valid).toBe(true);
    expect(validRes.isOfficial).toBe(true);

    const badUpgrades = {
      ...payload,
      upgrades: { ...payload.upgrades, damage: -5 },
    };
    const badRes = validateRunSubmission(
      { ...badUpgrades, digest: computeClientRunDigest(badUpgrades) },
      secret
    );
    expect(badRes.valid).toBe(false);
    expect(badRes.reason).toMatch(/upgrade/i);
  });
});
