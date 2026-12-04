import { ELEMENTS } from '../data/elements';
import { getRelic } from '../data/relics';
import { getSigil, type SigilDef } from '../data/sigils';
import { h, setTip } from './dom';
import { t, type StringKey } from './i18n';
import { sigilIcon } from './icons';

/** Shared widgets: sigil chips (rarity frame + pip letter + icon), relic chips and their tooltips. */
const PIP: Record<string, string> = { common: 'C', uncommon: 'U', rare: 'R', epic: 'E', legendary: 'L' };

export function rarityClass(r: string): string {
  return `rframe r-${r}`;
}

/** Icon tint: elements use their element color, everything else uses the rarity color. */
export function sigilTint(s: SigilDef): string | null {
  if (s.kind === 'element' && s.element) return `#${ELEMENTS[s.element].color.toString(16).padStart(6, '0')}`;
  return null;
}

export function sigilChip(id: string, cls: string, tag: 'div' | 'button' = 'div', attrs: Record<string, unknown> = {}): HTMLElement {
  const s = getSigil(id);
  const el = h(tag, { class: `${cls} ${rarityClass(s.rarity)}`, 'data-sigil': id, ...attrs }, sigilIcon(id), h('span', { class: 'rpip', text: PIP[s.rarity] }));
  const tint = sigilTint(s);
  if (tint) (el.querySelector('svg') as SVGElement).style.color = tint;
  setTip(el, () => sigilTip(id));
  return el;
}

function fmt(n: number, digits = 1): string {
  return Number.isInteger(n) ? String(n) : n.toFixed(digits);
}

export function sigilTip(id: string): HTMLElement {
  const s = getSigil(id);
  const kindKey = `kind.${s.kind}` as StringKey;
  const stats: Array<[string, string]> = [[t('stat.mana'), fmt(s.mana)]];
  if (s.castDelay !== 0) stats.push([t('stat.castDelay'), `${s.castDelay > 0 ? '+' : ''}${fmt(s.castDelay, 2)}s`]);
  if (s.stats) {
    if (s.stats.damage) stats.push([t('stat.damage'), fmt(s.stats.damage)]);
    if (s.stats.radius && s.delivery !== 'projectile') stats.push([t('stat.radius'), `${fmt(s.stats.radius)} m`]);
    if (s.stats.range && (s.delivery === 'beam' || s.delivery === 'chain')) stats.push([t('stat.range'), `${fmt(s.stats.range)} m`]);
    if (s.stats.lifetime && (s.delivery === 'area' || s.delivery === 'summon' || s.delivery === 'orbital' || s.delivery === 'trap')) stats.push([t('stat.duration'), `${fmt(s.stats.lifetime)} s`]);
    if (s.stats.count > 1) stats.push([t('stat.count'), fmt(s.stats.count)]);
  }
  const grid = h('div', { class: 'tip-stats' });
  for (const [k, v] of stats) grid.append(h('span', { text: k }), h('span', { text: v }));
  const tint = sigilTint(s);
  return h('div', null,
    h('div', { class: 'tip-title', text: s.name, style: tint ? { color: tint } : undefined }),
    h('div', { class: 'tip-sub' },
      h('span', { class: `rlabel rl-${s.rarity}`, text: t(`rarity.${s.rarity}` as StringKey) }),
      h('span', { class: 'small muted', text: t(kindKey) }),
    ),
    h('p', { class: 'tip-desc', text: s.description }),
    grid,
  );
}

export function relicChip(id: string, cls: string, attrs: Record<string, unknown> = {}): HTMLElement {
  const r = getRelic(id);
  const el = h('div', { class: `${cls} ${rarityClass(r.rarity)}`, 'data-relic': id, ...attrs }, h('span', { text: r.glyph, style: { color: r.color } }));
  setTip(el, () => relicTip(id));
  return el;
}

export function relicTip(id: string): HTMLElement {
  const r = getRelic(id);
  return h('div', null,
    h('div', { class: 'tip-title', text: r.name, style: { color: r.color } }),
    h('div', { class: 'tip-sub' }, h('span', { class: `rlabel rl-${r.rarity}`, text: t(`rarity.${r.rarity}` as StringKey) })),
    h('p', { class: 'tip-desc', text: r.description }),
  );
}

export function kbd(label: string): HTMLElement {
  return h('span', { class: 'kbd', text: label });
}
