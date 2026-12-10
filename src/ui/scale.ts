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
