import { UI_TOKENS } from '../data/artDirection';

/**
 * Root font size in px (1 rem) for a window height and a UI scale (ART_BIBLE §10.1). It follows the window
 * height, times the UI scale, and never goes under the floor that keeps the caption size at 9 px or more.
 */
export function uiRootPx(viewportHeight: number, uiScale: number): number {
  const s = UI_TOKENS.scale;
  const fit = Math.max(s.minFit, Math.min(s.maxFit, viewportHeight / s.referenceHeight));
  const k = Math.max(s.uiMin, Math.min(s.uiMax, uiScale));
  return Math.max(s.minRootPx, s.rootPx * fit * k);
}

/**
 * The reading sizes (rem) at a text scale: what is read grows, titles stay. The smallest heading moves only as far as
 * it must to keep standing over the text below it.
 */
export function readingSizes(k: number): Record<'caption' | 'small' | 'body' | 'lead' | 'h3', number> {
  const size = UI_TOKENS.type;
  const lead = size.lead * k;
  return { caption: size.caption * k, small: size.small * k, body: size.body * k, lead, h3: Math.max(size.h3, lead * 1.04) };
}
