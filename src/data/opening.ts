import type { StringKey } from '../ui/i18n';
import type { Beat } from '../app/openingFlow';

/**
 * The opening (docs/opening/PROPOSTA.md): what is shown the first time the game starts, in which order and for how long.
 * Everything filmed is the real game: a floor of a world, its creatures and Kaizz, under a camera of its own.
 */
export interface Framing {
  /** Tiles from the anchor, along the screen: to the right and up. */
  right: number;
  up: number;
  zoom: number;
}

export interface ShotDef {
  id: string;
  biome: string;
  seed: number;
  room: 'boss' | 'combat';
  /** What Kaizz is doing: walking in, in the middle of a fight, or face to face with the floor's boss. */
  act: 'walk' | 'fight' | 'throne';
  /** Where Kaizz starts, in tiles from the middle of the room along the screen. */
  hero: { right: number; up: number };
  /** The Loom of a fight, and who is in it (tiles from Kaizz, and the share of life they still have). */
  loom?: readonly string[];
  foes?: ReadonlyArray<{ id: string; right: number; up: number; life: number }>;
  /** The simulation runs this long before the first frame, so that the shot opens on something already happening. */
  lead: number;
  seconds: number;
  /** The camera looks at the middle of the room, moved by this much, from the first moment to the last. */
  camera: { from: Framing; to: Framing };
  caption: StringKey;
}

/**
 * A company's own opening. There is none in the project, and none is invented: the owner decides (docs/opening/RELATORIO.md).
 * With a name here, the first act shows it; until then the sequence starts at the title.
 */
export interface StudioDef { name: string; seconds: number }

export const OPENING: {
  studio: StudioDef | null;
  title: { seconds: number; letterEvery: number; firstLetter: number };
  shots: readonly ShotDef[];
  arrival: { hold: number; caption: StringKey };
} = {
  studio: null,
  /** One stitch per letter, then the whole name stands for a breath. */
  title: { seconds: 3.9, firstLetter: 0.55, letterEvery: 0.155 },
  shots: [
    {
      id: 'place', biome: 'biome.forgotten_forest', seed: 8919, room: 'boss', act: 'walk', hero: { right: -4.6, up: -5.4 }, lead: 0.3, seconds: 4,
      camera: { from: { right: 5, up: 7, zoom: 0.62 }, to: { right: -1.2, up: -0.4, zoom: 1.5 } }, caption: 'opening.place',
    },
    {
      id: 'conflict', biome: 'biome.crimson_citadel', seed: 8919, room: 'boss', act: 'fight', hero: { right: 0, up: -0.6 }, lead: 0.5, seconds: 4,
      loom: ['sigil.triple_cast', 'sigil.element.lightning', 'sigil.expansion', 'sigil.rune_burst', 'sigil.crown_of_sparks', 'sigil.arc_chain'],
      foes: [
        { id: 'enemy.gargoyle', right: -4.6, up: 2.6, life: 0.3 }, { id: 'enemy.gargoyle', right: 5, up: 2.2, life: 0.3 }, { id: 'enemy.gargoyle', right: 1.8, up: 5, life: 0.3 },
        { id: 'enemy.gargoyle', right: -6.4, up: -0.6, life: 0.3 }, { id: 'enemy.shieldbearer', right: 3.8, up: -2.8, life: 0.3 }, { id: 'enemy.shieldbearer', right: -3.6, up: -2.9, life: 0.3 },
        { id: 'enemy.shieldbearer', right: 0.4, up: -4.4, life: 0.3 }, { id: 'enemy.gargoyle', right: 6.6, up: -0.8, life: 0.3 }, { id: 'enemy.standard_bearer', right: -1.8, up: 5.2, life: 0.4 },
      ],
      camera: { from: { right: -1.6, up: -1, zoom: 1.75 }, to: { right: 0.6, up: 0.5, zoom: 1.3 } }, caption: 'opening.conflict',
    },
    {
      id: 'threat', biome: 'biome.prison_heart', seed: 8919, room: 'boss', act: 'throne', hero: { right: 0, up: -5.2 }, lead: 0.2, seconds: 4.4,
      camera: { from: { right: 0, up: 1.4, zoom: 0.86 }, to: { right: 0.7, up: -2.9, zoom: 1.95 } }, caption: 'opening.threat',
    },
  ],
  arrival: { hold: 1.7, caption: 'opening.arrival' },
};

/** The acts in order. The name is sewn on the cloth itself, so nothing has to close before the first world. */
export function openingBeats(studio: StudioDef | null = OPENING.studio): Beat[] {
  return [
    ...(studio ? [{ kind: 'studio', seconds: studio.seconds, covered: true, hold: 0 } as const] : []),
    { kind: 'title', seconds: OPENING.title.seconds, covered: true, hold: 0 },
    ...OPENING.shots.map((s) => ({ kind: 'shot', id: s.id, seconds: s.seconds, covered: false, hold: 0 }) as const),
    { kind: 'arrival', seconds: 0, covered: false, hold: OPENING.arrival.hold },
  ];
}

/** Once per profile, and never in a debug session. */
export function openingPlays(profile: { openingSeen: boolean }, debug: boolean): boolean {
  return !debug && !profile.openingSeen;
}
