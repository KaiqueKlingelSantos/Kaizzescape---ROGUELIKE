import type { SimEvents } from '../sim/types';

/** Events with no sound of their own, each with its reason (docs/specs/SOUNDTRACK.md, rule 6). A test keeps it whole. */
export const SILENT: Partial<Record<keyof SimEvents, string>> = {
  heal: 'what heals speaks for itself: the pickup, the shrine, the relic',
  beam: 'the cast that lets it go is heard',
  chainArc: 'the cast, the synergy or the piece that throws it is heard',
  status: 'the hit that leaves it is heard, and a room full of them would hiss without end',
  playerHurt: 'the hit is heard: a blow, or a sting when health goes little by little',
  playerStrike: 'the swing and each foe it meets are heard',
  telegraphCancel: 'a danger that goes away needs no alarm',
  roomEnter: 'the place changes by its ambience and by its doors',
  doorsChanged: 'the doors are heard when the room locks and when it opens',
  groundReturns: 'its warning is heard just before',
  interactPrompt: 'it comes and goes as the hero walks past things',
  interact: 'the screen it opens, or what it does, is heard',
  arenaChanged: 'the warning before it and what raises or melts it are heard',
  hitStop: 'an instruction to the picture',
  shake: 'an instruction to the picture',
  eliteMet: 'its arrival is heard, and its rule is read',
  victory: 'the results have their own music',
  fusionFailed: 'the loom answers with the refusal sound of every screen',
  enemyBeam: 'the enemy strike that begins it carries its sound for as long as it lasts',
  linkShare: 'the hit that is shared is heard, once',
  patch: 'the boss is heard cutting it, and its fall is a blast',
  enemyHealed: 'the one who mends is heard',
  rootwall: 'the walls that rise and wither are heard as they change the floor',
  rootPatch: 'a trail: many a second, already hissing when it hurts',
};
