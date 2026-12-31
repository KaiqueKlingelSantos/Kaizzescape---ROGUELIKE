import type { BossPose, BossPoses } from './bossPresence';
import type { EnemyShape } from './enemies';

/**
 * The whole body of a common enemy in its blows (docs/enemy-boss-overhaul/INIMIGOS_COMUNS.md §2): per attack, how it is
 * drawn back when the warning ends and how it strikes. Looks only. Radians and model meters, as in data/bossPresence.ts;
 * models face +z, so `lean` is forward. A common enemy has no phases: its posture is one, and it dies by its own fall.
 */
type Blow = readonly [wind: BossPose, hit: BossPose];

function body(acts: BossPoses['acts'], stance: BossPose = {}, rise: BossPose = { lean: -0.14, y: 0.05 }): BossPoses {
  return { stance: [stance, stance, stance], rise, down: { lean: 0.3 }, acts };
}
const arms = (x: number, out = 0): Pick<BossPose, 'L' | 'R'> => ({ L: [x, 0, -out], R: [x, 0, out] });
const blow = (wind: BossPose, hit: BossPose): Blow => [wind, hit];

export const CREATURE_POSES: Readonly<Partial<Record<EnemyShape, BossPoses>>> = {
  // ---------------------------------------------------------------- Forest
  // Winds itself up like a spring and rakes across with every thorn it has.
  thornling: body({ swipe: blow({ lean: -0.16, side: -0.14, twist: 0.75, y: -0.07 }, { lean: 0.26, side: 0.12, twist: -0.7, y: 0.06 }) }),
  // Breathes in until the hat lifts, then coughs.
  sporecaster: body({ volley: blow({ lean: -0.3, y: 0.09 }, { lean: 0.34, y: -0.05 }) }),
  // Flat to the ground, haunches high; then it is a line.
  duskstalker: body({ lunge: blow({ lean: 0.36, y: -0.16 }, { lean: 0.62, y: 0.04 }) }, { lean: 0.08 }),
  // Both arms up over the crown, and the whole stump comes down with them.
  barkhide: body({ slam: blow({ lean: -0.24, y: 0.12, ...arms(-2.5, 0.25) }, { lean: 0.32, y: 0.03, ...arms(-0.35, 0.05) }) }),
  shaman: body({
    // Bows to the floor and straightens with what answers.
    summon: blow({ lean: 0.36, y: 0.06 }, { lean: -0.26, y: 0.12 }),
    volley: blow({ lean: -0.12, side: -0.1, twist: 0.42 }, { lean: 0.2, side: 0.05, twist: -0.3 }),
  }),
  gloomwing: body({ dive: blow({ lean: -0.55, y: 0.34 }, { lean: 0.68, y: -0.12 }) }),
  // Swells back on its heel: there is nothing after this one.
  bramblebomb: body({ explode: blow({ lean: -0.34, y: 0.1 }, { lean: 0.14, y: 0.2 }) }),
  lanternStag: body({
    // Lowers its head until the lantern touches the grass, and lifts it.
    mend: blow({ lean: 0.24, y: -0.06 }, { lean: -0.2, y: 0.07 }),
    swipe: blow({ lean: 0.2, side: -0.1, twist: 0.45, y: -0.05 }, { lean: -0.24, side: 0.1, twist: -0.4, y: 0.06 }),
  }),

  // ---------------------------------------------------------------- Catacombs
  // Turns to the side it will begin from, light held back; the body follows the beam round.
  lamplighter: body({ beamSweep: blow({ lean: -0.2, side: 0.1, twist: -0.55 }, { lean: 0.16, side: -0.08, twist: 0.4 }) }),
  // The tower leans away from its bells, and lets go.
  carillon: body({ ringWave: blow({ lean: -0.12, side: 0.26, y: 0.05 }, { lean: 0.1, side: -0.22, y: -0.09 }) }),
  // The spine coils to one side; the front end is only the last thing to arrive.
  crawler: body({ swipe: blow({ lean: -0.18, side: 0.12, twist: -0.95 }, { lean: 0.12, side: -0.1, twist: 0.95 }) }),
  crawlerHalf: body({ swipe: blow({ lean: -0.42, y: 0.05 }, { lean: 0.44, y: 0.02 }) }),
  // Drops its shoulder under the sack and is gone past you.
  echoThief: body({ lunge: blow({ lean: 0.3, side: -0.24, twist: 0.4, y: -0.12 }, { lean: 0.5, side: 0.18, twist: -0.35, y: 0.03 }) }),

  // ---------------------------------------------------------------- Citadel
  standardBearer: body({
    // Lifts the pole with its whole back, then drives it into the floor.
    plant: blow({ lean: -0.28, y: 0.12 }, { lean: 0.26, y: 0.02, twist: 0.1 }),
    swipe: blow({ lean: -0.2, side: -0.06, twist: 0.6 }, { lean: 0.32, side: 0.05, twist: -0.12 }),
  }),
  shieldbearer: body({
    // Settles behind the bow; the kick of it throws the head back.
    volley: blow({ lean: 0.14, twist: -0.22, y: -0.08 }, { lean: -0.24, twist: 0.05, y: 0 }),
    swipe: blow({ lean: -0.18, twist: 0.3, y: -0.05 }, { lean: 0.36, twist: -0.18, y: 0.03 }),
  }),
  executioner: body({
    // Down behind its own shoulder with the wheel at its back spinning up.
    charge: blow({ lean: 0.32, side: 0.06, twist: -0.3, y: -0.12, ...arms(0.7, 0.15) }, { lean: 0.44, twist: -0.12, y: -0.06, ...arms(0.95, 0.3) }),
    swipe: blow({ lean: -0.14, side: -0.1, twist: 0.7, R: [-0.4, 0, 1.0], L: [0.3, 0, -0.2] }, { lean: 0.22, side: 0.1, twist: -0.7, R: [-1.1, 0, -0.4], L: [0.4, 0, -0.4] }),
  }),
  // Sits up as if there were still a ledge under it, and leaves it.
  gargoyle: body({ dive: blow({ lean: -0.7, y: 0.3 }, { lean: 0.8, y: -0.18 }) }),
  bloodHound: body({ lunge: blow({ lean: 0.18, y: -0.14 }, { lean: -0.26, y: 0.1 }) }),

  // ---------------------------------------------------------------- Ruins
  // A word written backwards, then read out.
  wanderingGlyph: body({ volley: blow({ lean: -0.12, twist: 1.3, y: 0.12 }, { lean: 0.2, twist: -0.9, y: -0.04 }) }),
  // Marble does not bend: it turns a quarter on its corner to line the crystal up, and rings.
  prismSentinel: body({ prism: blow({ twist: -0.62, side: 0.05 }, { twist: 0.12, side: -0.05 }) }),
  bibliophage: body({
    // Heaves the full belly up, and opens.
    summon: blow({ lean: 0.22, y: 0.02 }, { lean: -0.36, y: 0.1 }),
    swipe: blow({ lean: -0.32, y: 0.05 }, { lean: 0.32, y: 0.07 }),
  }),
  // Folds along its crease.
  paperBird: body({ dive: blow({ lean: -0.46, side: 0.42, y: 0.2 }, { lean: 0.72, side: -0.12, y: -0.08 }) }),
  scribe: body({
    // Bends over the floor as over a page, and dots it.
    glyph: blow({ lean: 0.2, side: -0.05, R: [-1.5, 0, 0.35], L: [-0.35, 0, -0.1] }, { lean: 0.3, side: 0.06, R: [-0.55, 0, -0.3], L: [-0.45, 0, -0.1] }),
    volley: blow({ lean: -0.08, twist: 0.4, R: [0.5, 0, 0.8] }, { lean: 0.12, twist: -0.35, R: [-1.6, 0, 0.1] }),
  }),

  // ---------------------------------------------------------------- Void
  // It gathers inward and down; the burst runs it backwards.
  inverseShard: body({ implode: blow({ twist: 1.5, y: -0.14 }, { twist: -0.6, y: 0.24 }) }),
  lightDevourer: body({
    volley: blow({ lean: -0.34, y: 0.06 }, { lean: 0.28, y: 0 }),
    swipe: blow({ lean: -0.24, side: 0.12, twist: 0.3 }, { lean: 0.3, side: -0.08, twist: -0.2, y: 0.05 }),
  }),
  // Draws the thread out sideways to the length of an arm that is not there.
  unthreadedWeaver: body({ volley: blow({ lean: -0.06, side: 0.26, twist: 0.6, y: 0.06 }, { lean: 0.16, side: -0.2, twist: -0.45 }) }),
  brokenHourglass: body({
    // Turns itself over as far as it can: the sand has to run somewhere.
    bubble: blow({ side: 0.42, twist: 0.4 }, { side: -0.16, twist: -0.3 }),
    slam: blow({ lean: -0.36 }, { lean: 0.24 }),
  }),
};
