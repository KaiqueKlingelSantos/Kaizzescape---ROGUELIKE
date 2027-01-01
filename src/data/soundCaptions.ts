/**
 * Sounds that tell something no picture or word tells as well (docs/specs/ACCESSIBILITY_OPTIONS.md). `gap`: seconds
 * before the same one is written again. Words: `caption.<id>` in i18n.
 */
export const SOUND_CAPTIONS = {
  arrive: { gap: 3 }, elite: { gap: 1 }, fuse: { gap: 2 }, mend: { gap: 2 }, veil: { gap: 2 }, steps: { gap: 2 },
  hollow: { gap: 2 }, draft: { gap: 20 }, secret: { gap: 2 }, shut: { gap: 1 }, open: { gap: 1 }, hush: { gap: 2 },
  rumble: { gap: 2 }, heart: { gap: 12 }, thief: { gap: 2 },
} as const satisfies Record<string, { gap: number }>;

export type CaptionId = keyof typeof SOUND_CAPTIONS;

/** How long a line stays (s), how many at once, and how far to a side (0–1) before the line says which. */
export const CAPTION_RULES = { stays: 2.8, most: 3, side: 0.25 } as const;
