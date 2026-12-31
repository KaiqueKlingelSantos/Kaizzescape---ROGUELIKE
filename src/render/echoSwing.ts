import type { Blow } from '../data/movesets';
import { BOSS_RULES } from '../data/balance';
import { echoWeapon } from '../sim/habits';
import type { Actor } from '../sim/types';
import type { World } from '../sim/world';
import type { SwingView } from './heroWeapon';

/** Seconds before it lands that the weapon is drawn back: until then it is only held ready. */
const DRAW = 0.55, BACK = 0.5;
type Loose = { -readonly [K in keyof SwingView]: SwingView[K] };

/** Your Echo's blow said the way the hero's own is, so the same arms do the same gesture (render/heroWeapon.ts). */
export class EchoSwing {
  private readonly view: Loose = { phase: 'idle', serial: 0, gathered: 0, t: 0, part: 0, heavy: false, step: 0, blow: null, angle: 0 };
  private id = 0;

  read(world: World, a: Actor): SwingView | null {
    const ai = a.ai, v = this.view;
    if (!ai || ai.attack?.kind !== 'weapon' || !world.run.moves) return null;
    if (ai.telegraphId !== this.id) {
      this.id = ai.telegraphId;
      v.serial++;
      v.blow = echoWeapon(world) as Blow;
      v.heavy = v.blow === world.run.moves.heavy;
      v.step = Math.max(0, world.run.moves.combo.indexOf(v.blow));
    }
    v.angle = a.facing;
    if (ai.state === 'windup') { v.phase = 'wind'; v.part = Math.min(1, Math.max(0, 1 - ai.timer / DRAW)); }
    else if (ai.state === 'active') { v.phase = 'active'; v.part = Math.min(1, Math.max(0, 1 - ai.timer / ai.attack.active)); }
    else if (ai.state === 'recover') { v.phase = 'recover'; v.part = Math.min(1, (ai.attack.recovery - ai.timer) / BACK); }
    else return null;
    v.t = v.part;
    return v;
  }
}

/** How much of it is not there (0..1) while it goes from where it stood to where the player's steps begin. */
export function echoAway(a: Actor): number {
  const s = a.rule?.echo?.steps, ai = a.ai;
  if (!s || !ai || ai.state !== 'windup') return 0;
  const rise = BOSS_RULES.echo.steps.rise, half = ai.attack!.telegraph - rise;
  return s.run < 0 ? Math.min(1, Math.max(0, 1 - (ai.timer - rise) / half)) : Math.max(0, 1 - (rise - ai.timer) / 0.25);
}
