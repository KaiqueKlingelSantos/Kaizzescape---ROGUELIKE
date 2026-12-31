import type { Framing, ShotDef } from '../data/opening';
import { makeExpeditionRun } from '../meta/runSetup';
import { ISO } from '../render/isoCamera';
import { defaultProfile } from '../save/save';
import { setCooldown } from '../sim/enemyAI';
import { worldForRun } from '../sim/floorFlow';
import type { Actor } from '../sim/types';
import { EMPTY_INPUT, type SimInput, type World } from '../sim/world';

const DT = 1 / 60;
const YAW = (ISO.yawDeg * Math.PI) / 180;
const RIGHT = { x: Math.cos(YAW), y: -Math.sin(YAW) }, UP = { x: -Math.sin(YAW), y: -Math.cos(YAW) };
/** How hard Kaizz walks in (a full tilt runs), and how close to the middle of the arena. */
const STROLL = 0.42, STOP_AT = 1.2;
/** Longest wait for a boss to stand up, in steps. */
const BOSS_STEPS = 1200;

export interface View { x: number; y: number; zoom: number }

/** One shot: a floor of its own, what Kaizz does in it and where the camera is. Nothing of it reaches the player's profile. */
export interface Shot {
  readonly def: ShotDef;
  readonly world: World;
  /** One step of 1/60 s. */
  step(): void;
  /** Writes the camera at `t` seconds into `out`; `still` holds one framing (reduced motion). */
  camera(t: number, out: View, still?: boolean): void;
}

const smooth = (k: number): number => k * k * k * (k * (k * 6 - 15) + 10);

export function filmShot(def: ShotDef): Shot {
  const run = makeExpeditionRun(defaultProfile(), 'char.kaizz', def.seed, def.biome);
  if (def.loom) {
    run.loom.fill(null);
    def.loom.forEach((id, i) => { if (i < run.loom.length) run.loom[i] = id; });
    run.recompile();
  }
  const world = worldForRun(run);
  world.hitStopEnabled = false; // it is a picture: time runs evenly (main.ts gives a world the player's setting; it says so again)
  const room = world.floor.rooms.find((r) => r.type === def.room)!;
  const p = world.player;
  const place = (right: number, up: number, from: { x: number; y: number }) => ({ x: from.x + RIGHT.x * right + UP.x * up, y: from.y + RIGHT.y * right + UP.y * up });
  const middle = { x: room.cx, y: room.cy };
  const start = place(def.hero.right, def.hero.up, middle);
  p.x = start.x; p.y = start.y;
  const st = world.rooms.state[room.index];
  if (def.act !== 'throne') st.phase = 'cleared';
  for (const f of def.foes ?? []) {
    const at = place(f.right, f.up, p);
    const foe = world.spawnEnemy(f.id, at.x, at.y, { room: room.index, grace: 0.5 });
    foe.hp = foe.maxHp * f.life;
  }

  const input: SimInput = { ...EMPTY_INPUT };
  const nearest = (): Actor | null => {
    let best: Actor | null = null, d = Infinity;
    for (const a of world.actors) {
      if (!a.alive || a.team === p.team) continue;
      const l = Math.hypot(a.x - p.x, a.y - p.y);
      if (l < d) { d = l; best = a; }
    }
    return best;
  };
  const step = (): void => {
    p.invuln = Math.max(p.invuln, 0.5);
    world.ps.mana = Math.max(world.ps.mana, 90);
    input.moveX = input.moveY = 0;
    input.castHeld = false;
    const foe = def.act === 'walk' ? null : nearest();
    input.aimX = foe?.x ?? middle.x;
    input.aimY = foe?.y ?? middle.y;
    if (def.act === 'walk') {
      const dx = middle.x - p.x, dy = middle.y - p.y, l = Math.hypot(dx, dy);
      if (l > STOP_AT) { input.moveX = (dx / l) * STROLL; input.moveY = (dy / l) * STROLL; }
    } else if (def.act === 'fight' && foe) {
      input.castHeld = true;
      // Round the foe, never standing still.
      const dx = foe.x - p.x, dy = foe.y - p.y, l = Math.hypot(dx, dy) || 1;
      input.moveX = (-dy / l) * 0.6 - (l < 3 ? dx / l : 0) * 0.6;
      input.moveY = (dx / l) * 0.6 - (l < 3 ? dy / l : 0) * 0.6;
    }
    // The king only comes closer: a threat is not yet a blow.
    if (def.act === 'throne') for (const a of world.actors) if (a.ai && a.def) for (const atk of a.def.attacks) setCooldown(world, a.ai, atk.id, 1);
    world.update(DT, input);
  };
  if (def.act === 'throne') {
    const up = () => world.actors.some((a) => a.alive && a.def?.archetype === 'boss' && a.ai?.state !== 'spawning');
    for (let i = 0; i < BOSS_STEPS && !up(); i++) step();
    p.x = start.x; p.y = start.y;
  }
  for (let t = 0; t < def.lead; t += DT) step();

  const { from, to } = def.camera;
  const mix = (key: keyof Framing, k: number) => from[key] + (to[key] - from[key]) * k;
  return {
    def, world, step,
    camera(t, out, still = false) {
      const k = still ? 0.8 : smooth(Math.min(1, Math.max(0, t / def.seconds)));
      const right = mix('right', k), up = mix('up', k);
      out.x = middle.x + RIGHT.x * right + UP.x * up;
      out.y = middle.y + RIGHT.y * right + UP.y * up;
      out.zoom = mix('zoom', k);
    },
  };
}
