import { pickRandomSample, type RngFn } from './prng';
import type { PassiveDefinition, PassiveId } from './types';

export const PASSIVES: readonly PassiveDefinition[] = [
  {
    id: 'meteor',
    name: 'Lluvia de Meteoritos',
    shortDesc: 'Cada 8s: impacto orbital de 18x daño + monedas.',
    accentColor: '#f97316',
    intervalSeconds: 8,
  },
  {
    id: 'lightning',
    name: 'Tormenta de Rayos',
    shortDesc: 'Cada 4s: 3 rayos de 4.5x daño c/u, sueltan monedas.',
    accentColor: '#38bdf8',
    intervalSeconds: 4,
  },
  {
    id: 'seismic',
    name: 'Fisura Sísmica',
    shortDesc: 'Pulso cada 1s (1.8x) que aplica Fractura (+15% daño).',
    accentColor: '#eab308',
    intervalSeconds: 1,
  },
  {
    id: 'nanobots',
    name: 'Enjambre de Nanobots',
    shortDesc: 'Pican cada 0.5s con +50% prob. extra de moneda.',
    accentColor: '#34d399',
    intervalSeconds: 0.5,
  },
  {
    id: 'singularity',
    name: 'Singularidad Gravitatoria',
    shortDesc: 'Almacena 8% del daño infligido y detona cada 10s.',
    accentColor: '#c084fc',
    intervalSeconds: 10,
  },
  {
    id: 'laser',
    name: 'Láser Orbital de Fusión',
    shortDesc: '4 golpes/s y escala +2% compuesto por impacto en el cubo.',
    accentColor: '#fb7185',
    intervalSeconds: 0.25,
  },
  {
    id: 'echo',
    name: 'Eco Temporal',
    shortDesc: '10% (+1%/nv) de repetir gratis cualquier disparo tras 0.15s.',
    accentColor: '#22d3ee',
    intervalSeconds: 0,
  },
  {
    id: 'geode',
    name: 'Geoda de Criptomateria',
    shortDesc: 'Cada 12s brota un cristal que da 15 monedas al recibir crítico.',
    accentColor: '#a3e635',
    intervalSeconds: 12,
  },
];

const PASSIVE_MAP = new Map<PassiveId, PassiveDefinition>(PASSIVES.map((p) => [p.id, p]));

export function getPassiveById(id: PassiveId): PassiveDefinition | undefined {
  return PASSIVE_MAP.get(id);
}

export function isValidPassiveId(id: string): id is PassiveId {
  return PASSIVE_MAP.has(id as PassiveId);
}

export function rollPassiveDraft(
  ownedIds: readonly PassiveId[],
  rng: RngFn,
  count = 3
): PassiveDefinition[] {
  const owned = new Set(ownedIds);
  const available = PASSIVES.filter((p) => !owned.has(p.id));
  return pickRandomSample(available, count, rng);
}
