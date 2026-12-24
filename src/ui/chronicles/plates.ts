import { h } from '../dom';

/** Pictures of the codex (`public/chronicles`), requested when a page is built and never at boot (spec R11). */
export const plateUrl = (plate: string): string => `chronicles/${plate}.webp`;

/** Asks for a picture ahead of its page, so the next turn shows it at once. */
export function preload(plate: string): void {
  for (const url of [plateUrl(plate), plateUrl(`${plate}.glow`)]) new Image().src = url;
}

/** An engraving on the page: the ink, and over it the plate's own lights, which breathe. */
export function plate(name: string, cls: string, alt: string, glow = true): HTMLElement {
  const img = (src: string, c: string, text: string) => {
    const el = h('img', { class: c, src, alt: text, draggable: 'false', decoding: 'async' });
    // A picture that fails leaves the parchment and the words: the page still reads.
    el.addEventListener('error', () => el.remove());
    return el;
  };
  return h('div', { class: `plate ${cls}` }, h('div', { class: 'plate-pan' }, img(plateUrl(name), 'plate-ink', alt), glow ? img(plateUrl(`${name}.glow`), 'plate-glow', '') : null));
}
