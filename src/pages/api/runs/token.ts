import type { APIRoute } from 'astro';
import { getServerSecret } from '../../../db/client';
import { createRunToken } from '../../../engine/RunVerifier';
import type { GameMode } from '../../../engine/types';

export const GET: APIRoute = async ({ url }) => {
  const modeParam = url.searchParams.get('mode');
  const seedParam = Number(url.searchParams.get('seed'));
  const mode: GameMode = modeParam === 'full_1000' ? 'full_1000' : 'sprint_300';
  const seed = Number.isInteger(seedParam) && seedParam > 0 ? seedParam : 1;

  const secret = await getServerSecret();
  const token = createRunToken({ mode, seed, issuedAt: Date.now() }, secret);
  return new Response(JSON.stringify({ token, mode, seed }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
};
