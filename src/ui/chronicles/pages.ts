import { BIOME_BY_ID } from '../../data/biomes';
import { CHARACTER_BY_ID } from '../../data/characters';
import { ENEMY_BY_ID } from '../../data/enemies';
import { getRelic } from '../../data/relics';
import { CREATURES_PAGE, isFresh, TRACES_PAGE, type BookPage } from '../../narrative/progress';
import type { BiomeChapter, ChapterDef, ChapterText, HeroChapter, Unlock } from '../../narrative/types';
import type { Profile } from '../../save/save';
import { h } from '../dom';
import { heroStatRows } from '../heroStats';
import { contentDescription, contentName, contentTitle, language, t, type StringKey } from '../i18n';
import { traceEntry } from '../traceText';
import { sigilChip } from '../widgets';
import { corner, divider, emblem, seal } from './ornaments';
import { plate } from './plates';

/** Builds one spread of the codex. One component for every chapter: the chapter only brings data (spec §5). */

export const chapterText = (c: ChapterDef): ChapterText => c.text[language()];

export function chapterName(c: ChapterDef): string {
  const def = c.kind === 'biome' ? BIOME_BY_ID.get(c.id)! : CHARACTER_BY_ID.get(c.id)!;
  return contentName(def.id, def.name);
}

/** What opens a sealed page or chapter, in the player's words (spec R8). */
export function conditionText(profile: Profile, u: Unlock): string {
  const biome = (id: string) => contentName(id, BIOME_BY_ID.get(id)!.name);
  switch (u.kind) {
    case 'secret': return t('codex.need.secret', { biome: biome(u.biome) });
    case 'boss': return t('codex.need.boss', { name: contentName(u.enemy, ENEMY_BY_ID.get(u.enemy)!.name) });
    case 'cleared': return t('codex.need.cleared', { biome: biome(u.biome) });
    case 'relic': return t('codex.need.relic', { name: contentName(u.relic, getRelic(u.relic).name) });
    case 'heroRuns': return t('codex.need.runs', { n: u.runs, hero: contentName(u.hero, CHARACTER_BY_ID.get(u.hero)!.name), have: Math.min(u.runs, profile.chronicles.heroRuns[u.hero] ?? 0) });
  }
}

export interface SpreadInfo {
  chapter: ChapterDef;
  page: BookPage;
  /** 1-based place in the book as it is open now. */
  number: number;
  profile: Profile;
  /** A line under the boss's words: what the expedition starts with. */
  facts: string | null;
}

function side(c: ChapterDef, which: 'l' | 'r', number: number, ...children: Array<Node | null>): HTMLElement {
  return h('div', { class: `side side-${which}` },
    h('div', { class: 'side-frame', 'aria-hidden': 'true' }, corner(c.ornament, which === 'l' ? 'tl' : 'tr'), corner(c.ornament, which === 'l' ? 'bl' : 'br')),
    h('div', { class: 'side-body' }, ...children),
    h('div', { class: 'folio', 'aria-hidden': 'true', text: String(number * 2 - (which === 'l' ? 1 : 0)) }),
  );
}

function heading(info: SpreadInfo, title: string, first: boolean): HTMLElement {
  const text = chapterText(info.chapter);
  return h('header', { class: 'page-head' },
    first ? h('p', { class: 'page-over' }, h('b', { text: chapterName(info.chapter) }), h('span', { text: text.subtitle })) : null,
    h('h2', { class: 'page-title', text: title }), divider(info.chapter.ornament));
}

/** The first letter is set large, as a scribe would. Screen readers get the whole word. */
function paragraphs(body: readonly string[], initial: boolean): HTMLElement[] {
  return body.map((p, i) => h('p', { class: initial && i === 0 ? `page-text initial${p.startsWith('Q') ? ' tailed' : ''}` : 'page-text', text: p }));
}

const caption = (text: string | undefined) => (text ? h('p', { class: 'page-caption', text }) : null);

export function buildSpread(info: SpreadInfo): HTMLElement {
  const { chapter: c, page, number } = info;
  const text = chapterText(c);
  const root = h('article', { class: 'spread', 'data-page': page.id, style: { '--ink-orn': c.ink, '--light': c.light } });
  if (page.sealed) {
    root.classList.add('sealed');
    root.append(
      side(c, 'l', number, h('div', { class: 'sealed-mark' }, seal())),
      side(c, 'r', number, h('div', { class: 'page-column' }, h('h2', { class: 'page-title', text: t('codex.sealedPage') }), divider(c.ornament), h('p', { class: 'page-text', text: conditionText(info.profile, page.def!.unlock!) }))));
    return root;
  }
  if (page.id === CREATURES_PAGE) { creatures(root, info, c as BiomeChapter); return root; }
  if (page.id === TRACES_PAGE) { traces(root, info, c as BiomeChapter); return root; }
  const def = page.def!;
  const words = text.pages[def.id];
  const title = heading(info, words.title, number === 1);
  root.classList.add(`layout-${def.layout}`);
  root.classList.toggle('opening', number === 1);
  const column = (...more: Array<Node | null>) => h('div', { class: 'page-column', 'data-scroll': '' }, title, ...paragraphs(words.body, true), ...more);
  switch (def.layout) {
    case 'plateLeft':
    case 'plateRight': {
      const art = side(c, def.layout === 'plateLeft' ? 'l' : 'r', number, plate(def.plate, 'tall', words.title), caption(words.caption));
      const read = side(c, def.layout === 'plateLeft' ? 'r' : 'l', number, column());
      root.append(...(def.layout === 'plateLeft' ? [art, read] : [read, art]));
      break;
    }
    case 'wide': {
      const [first, ...rest] = words.body;
      root.append(side(c, 'l', number, h('div', { class: 'page-column', 'data-scroll': '' }, title, ...paragraphs([first], true))),
        side(c, 'r', number, h('div', { class: 'page-column', 'data-scroll': '' }, ...paragraphs(rest, false), caption(words.caption))),
        plate(def.plate, 'across', words.title));
      break;
    }
    case 'boss': {
      const boss = ENEMY_BY_ID.get((c as BiomeChapter).boss)!;
      const [name, ...epithet] = contentName(boss.id, boss.name).split(', ');
      root.append(plate(def.plate, 'full', contentName(boss.id, boss.name)),
        h('div', { class: 'boss-slip' }, h('div', { class: 'page-column', 'data-scroll': '' },
          h('div', { class: 'boss-emblem' }, emblem(c.id)),
          h('h2', { class: 'boss-name', text: name }),
          h('p', { class: 'boss-epithet', text: epithet.join(', ') }),
          divider(c.ornament),
          ...paragraphs(words.body, false),
          h('p', { class: 'boss-line', text: words.caption ?? '' }),
          info.facts ? h('p', { class: 'boss-facts', text: info.facts }) : null)));
      break;
    }
    case 'craft':
      root.append(side(c, 'l', number, plate(def.plate, 'tall', chapterName(c))), side(c, 'r', number, h('div', { class: 'page-column', 'data-scroll': '' }, title, ...paragraphs(words.body, true), craft(c as HeroChapter))));
      break;
  }
  return root;
}

/** The hero's trait, numbers and first Loom, read from the game's data so the page can never disagree with the hero (§7.9). */
function craft(c: HeroChapter): HTMLElement {
  const hero = CHARACTER_BY_ID.get(c.id)!;
  return h('div', { class: 'craft' },
    h('p', { class: 'craft-trait' }, h('b', { text: contentName(hero.traitText.id, hero.traitText.name) }), h('span', { text: contentDescription(hero.traitText.id, hero.traitText.description) })),
    h('dl', { class: 'craft-stats' }, ...heroStatRows(hero).map((r) => h('div', null, h('dt', { text: t(r.label) }), h('dd', { text: r.text })))),
    h('div', { class: 'chip-row craft-loom', role: 'group', 'aria-label': t('char.startingLoom') }, ...hero.startLoom.filter((x): x is string => !!x).map((id) => sigilChip(id, 'mini-sigil', 'div', { tabindex: -1 }))));
}

function creatures(root: HTMLElement, info: SpreadInfo, c: BiomeChapter): void {
  const notes = chapterText(c).creatures!;
  root.classList.add('layout-creatures');
  root.classList.toggle('few', c.creatures.length <= 4);
  const card = (i: number) => {
    const { id, plate: name } = c.creatures[i];
    const met = info.profile.chronicles.creatures.includes(id);
    return h('div', { class: `creature${met ? '' : ' unmet'}`, 'data-creature': id },
      met ? plate(name, 'card', '', false) : h('div', { class: 'plate card blank', 'aria-hidden': 'true' }, '?'),
      h('div', { class: 'creature-note' },
        h('h3', null, met ? contentName(id, ENEMY_BY_ID.get(id)!.name) : t('codex.unmet'), met && isFresh(info.profile, c, id) ? h('span', { class: 'fresh', text: t('codex.new') }) : null),
        h('p', { text: met ? notes[id] : t('codex.unmetText') })));
  };
  const half = Math.ceil(c.creatures.length / 2);
  const list = (from: number, to: number) => h('div', { class: 'creature-list', 'data-scroll': '' }, ...Array.from({ length: to - from }, (_, i) => card(from + i)));
  root.append(
    side(c, 'l', info.number, h('h2', { class: 'page-title', text: t('codex.creatures') }), list(0, half)),
    side(c, 'r', info.number, list(half, c.creatures.length)));
}

/** What was left along the way there: found ones in full, the others as where to look. */
function traces(root: HTMLElement, info: SpreadInfo, c: BiomeChapter): void {
  root.classList.add('layout-traces');
  const entry = ({ id, kind }: BiomeChapter['traces'][number]) => {
    const e = traceEntry(info.profile.chronicles.traces, id);
    return h('div', { class: `trace-note${e ? '' : ' unmet'}`, 'data-trace': id },
      h('h3', null, e ? e.title : t('codex.trace.none'), e && isFresh(info.profile, c, id) ? h('span', { class: 'fresh', text: t('codex.new') }) : null),
      h('p', { text: e ? e.text : t(`codex.trace.where.${kind}` as StringKey) }),
      e?.tail ? h('p', { class: 'trace-tail', text: e.tail }) : null,
      e?.whose ? h('p', { class: 'trace-whose', text: t('codex.trace.whose') }) : null);
  };
  const list = (from: number, to: number) => h('div', { class: 'creature-list', 'data-scroll': '' }, ...c.traces.slice(from, to).map(entry));
  root.append(
    side(c, 'l', info.number, h('h2', { class: 'page-title', text: t('codex.traces') }), list(0, 2)),
    side(c, 'r', info.number, list(2, c.traces.length)));
}

/** A hero's unlock condition, as the select shows it. */
export function heroCondition(id: string): string {
  const u = CHARACTER_BY_ID.get(id)!.unlock;
  if (u.kind === 'echoes') return t('codex.need.echoes', { n: u.cost });
  return u.kind === 'achievement' ? contentDescription(u.id, u.text) : '';
}

export const heroTitle = (id: string): string => contentTitle(id, CHARACTER_BY_ID.get(id)!.title);
