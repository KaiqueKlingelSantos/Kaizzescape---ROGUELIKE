import { inkOf } from '../data/harmony';
import { FUSION_RECIPES } from '../data/fusions';
import { getRelic, RELIC_SET_BY_ID } from '../data/relics';
import { getSigil, type Rarity, type SigilDef } from '../data/sigils';
import { getPath, onPath } from '../data/sigilPaths';
import { addArt } from './art';
import { h, setTip } from './dom';
import { contentDescription, contentName, decimal, t, type StringKey } from './i18n';
import { sigilIcon } from './icons';

/** Localized sigil / relic / relic-set text (English from the catalogs, PT-BR from CONTENT_PT). */
export const sigilName = (id: string): string => contentName(id, getSigil(id).name);
export const sigilDesc = (id: string): string => contentDescription(id, getSigil(id).description);
export const pathName = (id: string): string => contentName(id, getPath(id).name);
export const pathDesc = (id: string): string => contentDescription(id, getPath(id).description);
export const relicName = (id: string): string => contentName(id, getRelic(id).name);
export const relicDesc = (id: string): string => contentDescription(id, getRelic(id).description);
export function setName(setId: string): string {
  return contentName(setId, RELIC_SET_BY_ID.get(setId)?.name ?? setId);
}
/** Bonus text of a relic set; PT-BR keys are `<set id>.2` and `<set id>.3`. */
export function setBonusText(setId: string, pieces: 2 | 3): string {
  const set = RELIC_SET_BY_ID.get(setId);
  if (!set) return '';
  return contentDescription(`${setId}.${pieces}`, pieces === 2 ? set.bonus2.description : set.bonus3.description);
}

/** The letter that tells a rarity without its color: the first of its name, in the language on screen. */
export const rarityPip = (rarity: Rarity): string => t(`rarity.${rarity}`)[0];

export function rarityClass(r: string): string {
  return `rframe r-${r}`;
}

/** Icon tint: elements use their element color, everything else uses the rarity color. */
export function sigilTint(s: SigilDef): string | null {
  if (s.kind === 'element' && s.element) return `#${inkOf(s.element).toString(16).padStart(6, '0')}`;
  return null;
}

/** Shared widgets: sigil chips (rarity frame + pip letter + painting, with the icon as its fallback), relic chips and their tooltips. */
export function sigilChip(id: string, cls: string, tag: 'div' | 'button' = 'div', attrs: Record<string, unknown> = {}, path?: string): HTMLElement {
  const s = getSigil(id);
  const el = h(tag, { class: `${cls} ${rarityClass(s.rarity)}`, 'data-sigil': id, ...attrs }, sigilIcon(id), h('span', { class: 'rpip', text: rarityPip(s.rarity) }));
  const tint = sigilTint(s);
  if (tint) (el.querySelector('svg') as SVGElement).style.color = tint;
  addArt(el, id);
  if (path) {
    el.classList.add('on-path');
    el.dataset.path = path;
  }
  setTip(el, () => sigilTip(id, path));
  return el;
}

/** The large picture at the top of a sigil card. */
export function sigilCardArt(id: string): HTMLElement {
  const ic = sigilIcon(id, 'icon xl');
  const tint = sigilTint(getSigil(id));
  if (tint) ic.style.color = tint;
  const el = h('span', { class: 'card-art' }, ic);
  addArt(el, id);
  return el;
}

const fmt = (n: number, places = 1): string => decimal(n, places);

export function sigilTip(id: string, path?: string): HTMLElement {
  const s = path ? onPath(getPath(path)) : getSigil(id);
  const kindKey = `kind.${s.kind}` as StringKey;
  const stats: Array<[string, string]> = [[t('stat.mana'), fmt(s.mana)]];
  if (s.castDelay !== 0) stats.push([t('stat.castDelay'), `${s.castDelay > 0 ? '+' : ''}${fmt(s.castDelay, 2)} s`]);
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
  const art = h('div', { class: 'tip-art' }, sigilIcon(id));
  addArt(art, id);
  return h('div', null,
    art,
    h('div', { class: 'tip-title', text: sigilName(id), style: tint ? { color: tint } : undefined }),
    h('div', { class: 'tip-sub' },
      h('span', { class: `rlabel rl-${s.rarity}`, text: t(`rarity.${s.rarity}` as StringKey) }),
      h('span', { class: 'small muted', text: s.fusion ? t('fusion.badge') : t(kindKey) }),
    ),
    h('p', { class: 'tip-desc', text: sigilDesc(id) }),
    path ? h('p', { class: 'tip-path' }, h('b', { text: t('path.on', { name: pathName(path) }) }), ` ${pathDesc(path)}`) : null,
    grid,
    fusionLine(id),
  );
}

/** A relic's sign in its color: what shows until its painting has loaded, or if it cannot. */
export function relicGlyph(id: string): HTMLElement {
  const r = getRelic(id);
  return h('span', { class: 'glyph', text: r.glyph, style: { color: r.color } });
}

/** The large picture at the top of a relic card. */
export function relicCardArt(id: string): HTMLElement {
  const el = h('span', { class: 'card-art relic-art', style: { color: getRelic(id).color } }, relicGlyph(id));
  addArt(el, id);
  return el;
}

export function relicChip(id: string, cls: string, attrs: Record<string, unknown> = {}, owned: readonly string[] = [], tip = true): HTMLElement {
  const r = getRelic(id);
  const el = h('div', { class: `${cls} ${rarityClass(r.rarity)}${r.category === 'cursed' ? ' cursed' : ''}`, 'data-relic': id, ...attrs }, relicGlyph(id));
  addArt(el, id);
  if (tip) setTip(el, () => relicTip(id, owned));
  return el;
}

function fusionLine(id: string): HTMLElement | null {
  const recipe = FUSION_RECIPES.find((r) => r.result === id);
  return recipe ? h('p', { class: 'small muted', text: t('fusion.recipe', { a: sigilName(recipe.a), b: sigilName(recipe.b) }) }) : null;
}

/** The set a relic belongs to: how much of it is owned, and what two and three pieces do. */
export function relicSetInfo(id: string, owned: readonly string[] = []): HTMLElement | null {
  const r = getRelic(id);
  if (!r.set) return null;
  const set = RELIC_SET_BY_ID.get(r.set);
  const n = set ? set.pieces.filter((p) => owned.includes(p)).length : 0;
  return h('div', { class: 'tip-set' },
    h('b', { class: 'small', text: t('relic.set', { name: setName(r.set), n }), style: set ? { color: set.color } : undefined }),
    h('p', { class: `small ${n >= 2 ? '' : 'muted'}`, text: t('relic.setBonus2', { text: setBonusText(r.set, 2) }) }),
    h('p', { class: `small ${n >= 3 ? '' : 'muted'}`, text: t('relic.setBonus3', { text: setBonusText(r.set, 3) }) }),
  );
}

/** Relic tooltip; `owned` (the run's relics) shows set progress. */
export function relicTip(id: string, owned: readonly string[] = []): HTMLElement {
  const r = getRelic(id);
  const tag = r.category === 'cursed' ? t('relic.cursed') : r.category === 'boss' ? t('relic.boss') : null;
  const setInfo = relicSetInfo(id, owned);
  const art = h('div', { class: 'tip-art relic' }, relicGlyph(id));
  addArt(art, id);
  return h('div', null,
    art,
    h('div', { class: 'tip-title', text: relicName(id), style: { color: r.color } }),
    h('div', { class: 'tip-sub' },
      h('span', { class: `rlabel rl-${r.rarity}`, text: t(`rarity.${r.rarity}` as StringKey) }),
      tag ? h('span', { class: `small ${r.category === 'cursed' ? 'cursed-tag' : 'muted'}`, text: tag }) : null,
    ),
    h('p', { class: 'tip-desc', text: relicDesc(id) }),
    setInfo,
  );
}

export function kbd(label: string): HTMLElement {
  return h('span', { class: 'kbd', text: label });
}
