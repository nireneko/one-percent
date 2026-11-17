import type { APIRoute } from 'astro';
import { getGlobalLeaderboard, submitVerifiedRun } from '../../db/runs';
import type { GameMode, RunSubmissionInput } from '../../engine/types';

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

export const GET: APIRoute = async ({ url }) => {
  const modeParam = url.searchParams.get('mode') === 'full_1000' ? 'full_1000' : 'sprint_300';
  const runs = await getGlobalLeaderboard(modeParam as GameMode, 50);
  return json({ mode: modeParam, runs });
};

export const POST: APIRoute = async ({ request }) => {
  let body: RunSubmissionInput;
  try {
    body = (await request.json()) as RunSubmissionInput;
  } catch {
    return json({ error: 'JSON inválido' }, 400);
  }

  const result = await submitVerifiedRun(body);
  if (!result.ok) {
    return json({ error: result.error ?? 'Partida rechazada' }, result.status);
  }

  return json(
    {
      ok: true,
      runId: Number(result.runId),
      isOfficial: result.isOfficial,
    },
    201
  );
};
