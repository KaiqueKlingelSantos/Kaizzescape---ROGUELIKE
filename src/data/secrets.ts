/**
 * The wall that hides a secret room, by world (docs/world-interaction/SECRET_DISCOVERY_DESIGN.md): how it is built and
 * comes apart (render/secretSeal.ts), what it sounds like, and the color of the cold dust that leaks from it.
 */
export type SealForm = 'rootbound' | 'waxed' | 'postern' | 'shelf' | 'adrift';
export type SealVoice = 'stone' | 'tomb' | 'hinge' | 'rail' | 'glass';

export interface SecretLook {
  seal: SealForm;
  voice: SealVoice;
  /** Dust knocked loose and thrown up by the pieces. */
  dust: number;
  /** The draft that leaks through the joints, and how bright it is. */
  draft: number;
  draftHdr: number;
}

export const SECRETS: Readonly<Record<string, SecretLook>> = {
  'biome.forgotten_forest': { seal: 'rootbound', voice: 'stone', dust: 0x9a927c, draft: 0xcfe8d8, draftHdr: 0.9 },
  'biome.abyssal_catacombs': { seal: 'waxed', voice: 'tomb', dust: 0xb0a690, draft: 0xbcd0ff, draftHdr: 0.9 },
  'biome.crimson_citadel': { seal: 'postern', voice: 'hinge', dust: 0x8f7c78, draft: 0xffd9b0, draftHdr: 0.9 },
  'biome.arcane_ruins': { seal: 'shelf', voice: 'rail', dust: 0xcfc6b0, draft: 0xffe6b8, draftHdr: 0.9 },
  'biome.void_dimension': { seal: 'adrift', voice: 'glass', dust: 0x9a8cc8, draft: 0xc8b0ff, draftHdr: 1.2 },
};

export const SECRET_RULES = {
  /** Least seconds between two answers of a wall struck during a fight. */
  knockGap: 0.5,
  /** Within this many tiles the draft shows; within the other, the wall whistles. */
  draftReach: 9,
  whistleReach: 4,
  draftEvery: 0.45,
  whistleEvery: 4.5,
  /** Seconds from the blow to the first hidden tile showing, and from one step to the next. */
  waveDelay: 0.2,
  waveStep: 0.032,
  /** Seconds from the blow to the discovery chord. */
  chordDelay: 0.45,
} as const;
