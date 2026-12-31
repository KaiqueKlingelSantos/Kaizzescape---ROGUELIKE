/**
 * Biome definitions. Only biomes with `implemented: true` are reachable in a run;
 * the others are design targets tracked in ROADMAP.md (not shipped content).
 */
export interface EncounterEntry {
  enemyId: string;
  weight: number;
  /** Earliest room depth this enemy may appear at. */
  minDepth: number;
}

/** Foes written to fight together (docs/specs/GROUP_FIGHTS.md). */
export interface Squads {
  groups: ReadonlyArray<{ foes: readonly string[]; weight: number; minDepth: number }>;
  /** Who joins a squad while the room's budget lasts. */
  fillers: readonly string[];
}

export interface BiomeDef {
  id: string;
  name: string;
  implemented: boolean;
  palette: {
    floorA: number;
    floorB: number;
    wall: number;
    wallTop: number;
    /**
     * Mood hints for biomes that are not art-directed yet. Implemented biomes take their lights,
     * fog, grade and bloom from `BIOME_LOOK` (artDirection.ts); a test enforces that they have one.
     */
    fog: number;
    ambient: number;
    key: number;
    accent: number;
  };
  encounters: EncounterEntry[];
  /** Waves are built from these groups instead of one foe at a time from `encounters` (which still names the elites). */
  squads?: Squads;
  /** Foes still standing when a room's next wave comes (0 when absent). */
  nextWaveAt?: number;
  /** Share of its gold a common foe drops here, so a crowd does not pay more than the few it replaced (1 when absent). */
  foeGold?: number;
  bossId: string;
  /** Boss actors waiting in the floor's secret room (spec §3.2 "Secret"), if the biome has one. */
  secretBoss?: string[];
  /**
   * Boss actors in the rift: the secret room the biome always has once the run's rift is open (`RunState.riftOpen`,
   * spec C7c). The Void's rift holds Your Echo.
   */
  riftBoss?: string[];
  hazard: { name: string; dps: number; slow: number };
  music: { root: number; bpm: number };
  lore: string;
  /**
   * The Weavers' Hearth (spec HUB_AND_PROGRESSION D11): generated from its authored layout as a floor of kind 'hub',
   * never part of a run plan. It has no encounters, boss, hazard or doors.
   */
  hub?: boolean;
}

export const BIOMES: BiomeDef[] = [
  {
    id: 'biome.forgotten_forest',
    name: 'The Forgotten Forest',
    implemented: true,
    // Values follow docs/ART_BIBLE.md §3: the lit floor is the stage; wall tops sit one band darker.
    palette: { floorA: 0x3a5446, floorB: 0x435f4c, wall: 0x1a2622, wallTop: 0x2c4236, fog: 0x0a1618, ambient: 0x6a8f9c, key: 0xffd9a8, accent: 0x9dff5c },
    encounters: [
      { enemyId: 'enemy.thornling', weight: 5, minDepth: 0 },
      { enemyId: 'enemy.sporecaster', weight: 3, minDepth: 1 },
      { enemyId: 'enemy.bramblebomb', weight: 2, minDepth: 1 },
      { enemyId: 'enemy.gloomwing', weight: 3, minDepth: 1 },
      { enemyId: 'enemy.duskstalker', weight: 2, minDepth: 2 },
      { enemyId: 'enemy.lantern_stag', weight: 1.4, minDepth: 2 },
      { enemyId: 'enemy.barkhide', weight: 1.5, minDepth: 3 },
      { enemyId: 'enemy.shaman', weight: 1.2, minDepth: 3 },
    ],
    bossId: 'enemy.warden',
    hazard: { name: 'Thornbramble', dps: 9, slow: 0.35 },
    music: { root: 50, bpm: 92 },
    lore: 'A forest that remembers every traveler it swallowed. Its trees grow from the bones of the first prison wardens.',
  },
  {
    id: 'biome.abyssal_catacombs',
    name: 'The Abyssal Catacombs',
    implemented: true,
    // Art bible §3 bands: cold flagstone floor, wall tops a band darker, a black abyss below (BIOME_LOOK).
    palette: { floorA: 0x3d4152, floorB: 0x454a5c, wall: 0x1c1a26, wallTop: 0x353247, fog: 0x07060d, ambient: 0x4b4a7a, key: 0xc8d4ff, accent: 0xb7a8ff },
    encounters: [
      { enemyId: 'enemy.crawler', weight: 5, minDepth: 0 },
      { enemyId: 'enemy.lamplighter', weight: 3, minDepth: 1 },
      { enemyId: 'enemy.echo_thief', weight: 2, minDepth: 1 },
      { enemyId: 'enemy.carillon', weight: 1.6, minDepth: 2 },
    ],
    squads: {
      groups: [
        { foes: ['enemy.crawler', 'enemy.crawler', 'enemy.crawler_half'], weight: 3, minDepth: 0 },
        { foes: ['enemy.lamplighter', 'enemy.crawler', 'enemy.crawler_half'], weight: 4, minDepth: 0 }, // the light chills, the bones close in
        { foes: ['enemy.echo_thief', 'enemy.crawler', 'enemy.crawler_half'], weight: 3, minDepth: 1 }, // chase the thief, or hold the line
        { foes: ['enemy.lamplighter', 'enemy.lamplighter', 'enemy.crawler', 'enemy.crawler_half'], weight: 2.5, minDepth: 2 },
        { foes: ['enemy.carillon', 'enemy.crawler', 'enemy.crawler_half'], weight: 2.5, minDepth: 2 }, // the toll stuns, the bones arrive
        { foes: ['enemy.carillon', 'enemy.lamplighter', 'enemy.echo_thief'], weight: 1.5, minDepth: 3 },
        { foes: ['enemy.crawler', 'enemy.crawler_half', 'enemy.crawler_half', 'enemy.crawler_half'], weight: 2, minDepth: 0 }, // a heap that would not lie down
        { foes: ['enemy.echo_thief', 'enemy.lamplighter', 'enemy.crawler_half', 'enemy.crawler_half'], weight: 2, minDepth: 1 }, // the thief runs behind the light
        { foes: ['enemy.carillon', 'enemy.echo_thief', 'enemy.crawler_half', 'enemy.crawler_half'], weight: 1.5, minDepth: 2 },
        { foes: ['enemy.lamplighter', 'enemy.crawler_half', 'enemy.crawler_half', 'enemy.crawler_half'], weight: 2, minDepth: 1 },
        { foes: ['enemy.echo_thief', 'enemy.crawler_half', 'enemy.crawler_half', 'enemy.crawler_half'], weight: 2, minDepth: 1 },
        { foes: ['enemy.echo_thief', 'enemy.echo_thief', 'enemy.crawler'], weight: 1.2, minDepth: 3 }, // two hands in your pockets
      ],
      fillers: ['enemy.crawler_half', 'enemy.crawler_half', 'enemy.crawler'],
    },
    nextWaveAt: 1,
    foeGold: 0.4,
    bossId: 'enemy.morvane',
    secretBoss: ['enemy.wax_ember', 'enemy.wax_tallow'],
    hazard: { name: 'Black Water', dps: 5, slow: 0.35 },
    music: { root: 45, bpm: 84 },
    lore: 'Ossuaries of the Sundered Choir, where echoes of dead spells still walk and the bells still answer.',
  },
  {
    id: 'biome.crimson_citadel',
    name: 'The Crimson Citadel',
    implemented: true,
    // Art bible §3 bands: rose-grey granite floor, oxblood wall tops a band darker, black iron below (BIOME_LOOK).
    palette: { floorA: 0x544648, floorB: 0x5c4d4f, wall: 0x24161a, wallTop: 0x48282e, fog: 0x0d0507, ambient: 0x6a4a5a, key: 0xffc0a0, accent: 0xff3a55 },
    encounters: [
      { enemyId: 'enemy.shieldbearer', weight: 4, minDepth: 0 },
      { enemyId: 'enemy.gargoyle', weight: 4, minDepth: 0 },
      { enemyId: 'enemy.standard_bearer', weight: 2, minDepth: 1 },
      { enemyId: 'enemy.executioner', weight: 1.6, minDepth: 2 },
    ],
    squads: {
      groups: [
        { foes: ['enemy.gargoyle', 'enemy.gargoyle', 'enemy.gargoyle'], weight: 2.5, minDepth: 0 },
        { foes: ['enemy.shieldbearer', 'enemy.gargoyle', 'enemy.gargoyle'], weight: 3, minDepth: 0 }, // a wall below, wings above
        { foes: ['enemy.standard_bearer', 'enemy.gargoyle', 'enemy.gargoyle'], weight: 3, minDepth: 1 },
        { foes: ['enemy.standard_bearer', 'enemy.blood_hound', 'enemy.blood_hound'], weight: 2.5, minDepth: 2 }, // the banner first, or the pack never falls
        { foes: ['enemy.standard_bearer', 'enemy.shieldbearer', 'enemy.gargoyle'], weight: 2.5, minDepth: 2 },
        { foes: ['enemy.executioner', 'enemy.gargoyle', 'enemy.gargoyle'], weight: 2, minDepth: 2 },
        { foes: ['enemy.executioner', 'enemy.shieldbearer', 'enemy.standard_bearer'], weight: 1.2, minDepth: 4 },
        { foes: ['enemy.gargoyle', 'enemy.gargoyle', 'enemy.blood_hound'], weight: 2.5, minDepth: 1 }, // two keep your eyes up, one comes low
        { foes: ['enemy.shieldbearer', 'enemy.blood_hound', 'enemy.blood_hound'], weight: 2.5, minDepth: 1 }, // the pack runs around the shield
        { foes: ['enemy.executioner', 'enemy.blood_hound', 'enemy.blood_hound'], weight: 1.8, minDepth: 3 },
        { foes: ['enemy.shieldbearer', 'enemy.standard_bearer', 'enemy.blood_hound', 'enemy.blood_hound'], weight: 1.5, minDepth: 3 },
        { foes: ['enemy.shieldbearer', 'enemy.shieldbearer', 'enemy.gargoyle'], weight: 1.2, minDepth: 3 }, // two shields, and something over them
        { foes: ['enemy.standard_bearer', 'enemy.gargoyle', 'enemy.blood_hound'], weight: 2, minDepth: 1 }, // the banner sends one low and one high
      ],
      fillers: ['enemy.gargoyle', 'enemy.blood_hound', 'enemy.shieldbearer'],
    },
    nextWaveAt: 1,
    foeGold: 0.6,
    bossId: 'enemy.hemora',
    hazard: { name: 'Bloodfont', dps: 10, slow: 0.15 },
    music: { root: 48, bpm: 104 },
    lore: 'The fortress of the Blood Regents, who bargained their veins for eternal watch.',
  },
  {
    id: 'biome.arcane_ruins',
    name: 'The Arcane Ruins',
    implemented: true,
    // Art bible §3 bands: blue-violet slate floor, ink wall tops a band darker, a night-blue void below (BIOME_LOOK).
    palette: { floorA: 0x434860, floorB: 0x4a5068, wall: 0x161a2a, wallTop: 0x323858, fog: 0x06081a, ambient: 0x5a62a0, key: 0xe2d4ff, accent: 0x7fe8ff },
    encounters: [
      { enemyId: 'enemy.wandering_glyph', weight: 4, minDepth: 0 },
      { enemyId: 'enemy.prism_sentinel', weight: 3, minDepth: 0 },
      { enemyId: 'enemy.bibliophage', weight: 2, minDepth: 1 },
      { enemyId: 'enemy.scribe', weight: 1.8, minDepth: 2 },
    ],
    squads: {
      groups: [
        { foes: ['enemy.wandering_glyph', 'enemy.wandering_glyph', 'enemy.paper_bird', 'enemy.paper_bird'], weight: 4, minDepth: 0 },
        { foes: ['enemy.prism_sentinel', 'enemy.wandering_glyph', 'enemy.paper_bird', 'enemy.paper_bird'], weight: 3.5, minDepth: 0 },
        { foes: ['enemy.bibliophage', 'enemy.wandering_glyph', 'enemy.wandering_glyph'], weight: 2.5, minDepth: 1 }, // it brings the birds itself
        { foes: ['enemy.scribe', 'enemy.wandering_glyph', 'enemy.paper_bird', 'enemy.paper_bird'], weight: 2.5, minDepth: 2 },
        { foes: ['enemy.prism_sentinel', 'enemy.prism_sentinel', 'enemy.paper_bird', 'enemy.paper_bird'], weight: 1.8, minDepth: 2 }, // beams that cross
        { foes: ['enemy.bibliophage', 'enemy.scribe', 'enemy.prism_sentinel'], weight: 1.2, minDepth: 4 },
        { foes: ['enemy.bibliophage', 'enemy.wandering_glyph', 'enemy.paper_bird', 'enemy.paper_bird'], weight: 2, minDepth: 1 },
        { foes: ['enemy.scribe', 'enemy.prism_sentinel', 'enemy.paper_bird', 'enemy.paper_bird'], weight: 2, minDepth: 2 }, // one writes where you stand, one cuts the way out
        { foes: ['enemy.bibliophage', 'enemy.prism_sentinel', 'enemy.wandering_glyph'], weight: 1.5, minDepth: 2 },
        { foes: ['enemy.scribe', 'enemy.scribe', 'enemy.paper_bird', 'enemy.paper_bird'], weight: 1.5, minDepth: 3 },
        { foes: ['enemy.prism_sentinel', 'enemy.paper_bird', 'enemy.paper_bird', 'enemy.paper_bird'], weight: 2, minDepth: 0 },
        { foes: ['enemy.wandering_glyph', 'enemy.paper_bird', 'enemy.paper_bird', 'enemy.paper_bird', 'enemy.paper_bird'], weight: 2, minDepth: 1 }, // a flock around one word
        { foes: ['enemy.scribe', 'enemy.paper_bird', 'enemy.paper_bird', 'enemy.paper_bird'], weight: 2, minDepth: 2 },
      ],
      fillers: ['enemy.paper_bird', 'enemy.wandering_glyph'],
    },
    nextWaveAt: 1,
    foeGold: 0.6,
    bossId: 'enemy.archivist',
    hazard: { name: 'Unstable Glyph', dps: 10, slow: 0 },
    music: { root: 52, bpm: 96 },
    lore: 'The academies where the first Weavers learned to write reality — and where they were caged.',
  },
  {
    id: 'biome.void_dimension',
    name: 'The Void Dimension',
    implemented: true,
    // Art bible §3 bands: obsidian glass floor with a violet grain, wall tops a band darker, a starless void below (BIOME_LOOK).
    palette: { floorA: 0x3e3c4c, floorB: 0x454354, wall: 0x16141e, wallTop: 0x2e2a40, fog: 0x050409, ambient: 0x5a5480, key: 0xf0ecff, accent: 0xc8b0ff },
    encounters: [
      { enemyId: 'enemy.inverse_shard', weight: 4, minDepth: 0 },
      { enemyId: 'enemy.light_devourer', weight: 2.5, minDepth: 0 },
      { enemyId: 'enemy.unthreaded_weaver', weight: 2, minDepth: 1 },
      { enemyId: 'enemy.broken_hourglass', weight: 1.8, minDepth: 2 },
    ],
    squads: {
      groups: [
        { foes: ['enemy.inverse_shard', 'enemy.inverse_shard', 'enemy.inverse_shard'], weight: 2.2, minDepth: 0 },
        { foes: ['enemy.light_devourer', 'enemy.inverse_shard', 'enemy.inverse_shard'], weight: 2.4, minDepth: 0 },
        { foes: ['enemy.unthreaded_weaver', 'enemy.inverse_shard', 'enemy.inverse_shard'], weight: 2, minDepth: 1 }, // linked shards share their wounds
        { foes: ['enemy.broken_hourglass', 'enemy.inverse_shard', 'enemy.inverse_shard'], weight: 2.5, minDepth: 2 }, // slowed, then pulled in
        { foes: ['enemy.unthreaded_weaver', 'enemy.light_devourer', 'enemy.inverse_shard'], weight: 2, minDepth: 2 },
        { foes: ['enemy.broken_hourglass', 'enemy.unthreaded_weaver', 'enemy.light_devourer'], weight: 1.2, minDepth: 4 },
        { foes: ['enemy.broken_hourglass', 'enemy.unthreaded_weaver', 'enemy.inverse_shard'], weight: 2, minDepth: 2 },
        { foes: ['enemy.unthreaded_weaver', 'enemy.unthreaded_weaver', 'enemy.inverse_shard', 'enemy.inverse_shard'], weight: 1.5, minDepth: 3 }, // two hands on the same web
        { foes: ['enemy.light_devourer', 'enemy.light_devourer', 'enemy.inverse_shard'], weight: 1.5, minDepth: 3 },
        { foes: ['enemy.broken_hourglass', 'enemy.light_devourer', 'enemy.inverse_shard'], weight: 1.5, minDepth: 3 },
        { foes: ['enemy.unthreaded_weaver', 'enemy.light_devourer', 'enemy.inverse_shard', 'enemy.inverse_shard'], weight: 1.5, minDepth: 4 },
        { foes: ['enemy.broken_hourglass', 'enemy.broken_hourglass', 'enemy.inverse_shard'], weight: 1, minDepth: 5 },
        { foes: ['enemy.unthreaded_weaver', 'enemy.unthreaded_weaver', 'enemy.light_devourer'], weight: 1.5, minDepth: 3 },
        { foes: ['enemy.unthreaded_weaver', 'enemy.unthreaded_weaver', 'enemy.broken_hourglass'], weight: 1.2, minDepth: 3 },
        { foes: ['enemy.unthreaded_weaver', 'enemy.unthreaded_weaver', 'enemy.inverse_shard'], weight: 2, minDepth: 1 },
      ],
      fillers: ['enemy.inverse_shard', 'enemy.inverse_shard', 'enemy.unthreaded_weaver', 'enemy.light_devourer', 'enemy.broken_hourglass'],
    },
    nextWaveAt: 1,
    foeGold: 0.5,
    bossId: 'enemy.unraveler',
    riftBoss: ['enemy.echo'],
    hazard: { name: 'Null Rift', dps: 15, slow: 0.1 },
    music: { root: 43, bpm: 76 },
    lore: 'The space between spells, where the Hollow Sovereign waits for the Loom to be rewoven.',
  },
  {
    id: 'biome.prison_heart', name: 'The Prison Heart', implemented: true,
    // Art bible §3 bands: woven plum floor, dark wound-thread walls (BIOME_LOOK). A boss-only floor (runPlan kind 'heart').
    palette: { floorA: 0x4a3a46, floorB: 0x52414e, wall: 0x1c141c, wallTop: 0x3a2a38, fog: 0x0a0610, ambient: 0x6a4a6a, key: 0xffe2b0, accent: 0xb8ffc8 },
    encounters: [], bossId: 'enemy.sovereign', hazard: { name: 'Fraying Threads', dps: 12, slow: 0.15 }, music: { root: 41, bpm: 88 },
    lore: 'The knot at the center of the Unwoven, where every stolen thread is wound around an empty throne.',
  },
  {
    // The hub (spec HUB_AND_PROGRESSION D11, D13), art-directed in step H3b (BIOME_LOOK, HEARTH_LOOK). Never part of
    // a run plan. Palette: warm hearth floor, ember accent.
    id: 'biome.hearth', name: "The Weavers' Hearth", implemented: true, hub: true,
    palette: { floorA: 0x4a4238, floorB: 0x524a3f, wall: 0x1e1a18, wallTop: 0x3a332c, fog: 0x0c0a10, ambient: 0x7a6a8a, key: 0xffd2a0, accent: 0xffb45c },
    encounters: [], bossId: '', hazard: { name: '', dps: 0, slow: 0 }, music: { root: 45, bpm: 72 },
    lore: "A pocket of the Weave that Kaizz anchors between the prison's layers, where the seams to every layer are cut.",
  },
];

export const BIOME_BY_ID: ReadonlyMap<string, BiomeDef> = new Map(BIOMES.map((b) => [b.id, b]));
