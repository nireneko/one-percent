import type { APIRoute } from 'astro';
import { createRoom, getRoomByCode, getRoomLeaderboard, searchRooms } from '../../db/rooms';
import type { GameMode } from '../../engine/types';

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

export const GET: APIRoute = async ({ url }) => {
  const code = url.searchParams.get('code');
  if (code) {
    const room = await getRoomByCode(code);
    if (!room) {
      return json({ error: 'Sala no encontrada' }, 404);
    }
    const leaderboard = await getRoomLeaderboard(room.code);
    return json({ room, leaderboard });
  }

  const query = url.searchParams.get('q') ?? '';
  const rooms = await searchRooms(query, 25);
  return json({ rooms });
};

export const POST: APIRoute = async ({ request }) => {
  let body: { name?: unknown; gameMode?: unknown; fixedSeed?: unknown };
  try {
    body = await request.json();
  } catch {
    return json({ error: 'JSON inválido' }, 400);
  }

  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const gameMode = body.gameMode as GameMode;
  const fixedSeed = typeof body.fixedSeed === 'boolean' ? body.fixedSeed : true;

  if (name.length < 2 || name.length > 48) {
    return json({ error: 'El nombre de la sala debe tener entre 2 y 48 caracteres' }, 400);
  }
  if (gameMode !== 'sprint_300' && gameMode !== 'full_1000') {
    return json({ error: 'Modo de juego inválido' }, 400);
  }

  try {
    const room = await createRoom({ name, gameMode, fixedSeed });
    return json({ room, sharePath: `/r/${room.code}` }, 201);
  } catch (err) {
    return json(
      { error: err instanceof Error ? err.message : 'No se pudo crear la sala' },
      500
    );
  }
};
