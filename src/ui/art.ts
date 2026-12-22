import { h } from './dom';

/**
 * Painted art (public/sigils, public/keyart), made offline by `e2e/key-art.mjs`. A picture that cannot load removes
 * itself, and the vector icon or the plain panel below it shows instead.
 */
export const sigilArtUrl = (id: string): string => `sigils/${id.replace(/^sigil\./, '')}.webp`;
export const keyArtUrl = (biomeId: string): string => `keyart/${biomeId.replace(/^biome\./, '')}.webp`;

function picture(src: string, cls: string, onFail: (img: HTMLImageElement) => void): HTMLImageElement {
  const img = document.createElement('img');
  img.className = cls;
  img.alt = '';
  img.draggable = false;
  img.decoding = 'async';
  img.addEventListener('load', () => img.classList.add('ready'), { once: true });
  img.addEventListener('error', () => onFail(img), { once: true });
  img.src = src;
  return img;
}

/** Puts the painting of a sigil into `host`, over its icon. */
export function addSigilArt(host: HTMLElement, id: string): void {
  host.classList.add('has-art');
  host.prepend(picture(sigilArtUrl(id), 'sigil-art', (img) => {
    img.remove();
    host.classList.remove('has-art');
  }));
}

/** Full-screen key art of a biome, behind a screen's text. `mood` changes its light, never its content. */
export function keyArt(biomeId: string, mood: 'open' | 'sealed' | 'victory' | 'defeat'): HTMLElement {
  return h('div', { class: `key-art ${mood}`, 'data-key-art': biomeId, 'aria-hidden': 'true' },
    picture(keyArtUrl(biomeId), 'key-art-img', (img) => img.remove()), h('div', { class: 'key-art-shade' }));
}
