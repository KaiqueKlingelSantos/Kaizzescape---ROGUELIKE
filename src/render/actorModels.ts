import type { EnemyDef } from '../data/enemies';
import { buildEcho } from './heroes';
import { buildEnemy, type ModelRig } from './models';

/**
 * The model of an enemy actor. Your Echo copies the hero being played, so its model needs the hero id; every other
 * enemy has its own procedural model.
 */
export function buildActorModel(def: EnemyDef, heroId: string): ModelRig {
  return def.shape === 'echo' ? buildEcho(heroId, def.color, def.accent) : buildEnemy(def.shape, def.color, def.accent);
}
