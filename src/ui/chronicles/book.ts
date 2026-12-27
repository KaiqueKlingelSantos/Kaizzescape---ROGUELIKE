import type { UiNav } from '../../input/input';
import { bookPages, chapterProgress, CREATURES_PAGE, isFresh, markSeen, storyPages, TRACES_PAGE, type BookPage } from '../../narrative/progress';
import type { ChapterDef } from '../../narrative/types';
import type { Profile } from '../../save/save';
import { h, navButton, type Screen } from '../dom';
import { t } from '../i18n';
import { buildSpread, chapterName } from './pages';
import { coverMetal, emblem } from './ornaments';
import { preload } from './plates';

export type BookCue = 'rise' | 'open' | 'turn' | 'reveal' | 'close';

/** Seconds are too long for a book you want to get past: everything here ends at the next input (spec R6). */
const MS = { rise: 420, open: 760, turn: 620, close: 460, fade: 160 };
/** Text that does not fit its page is set a little smaller before it is allowed to scroll. */
const FITS = [1, 0.93, 0.87, 0.81];
/** A drag this long (px) turns the page. */
const SWIPE = 48;

export interface BookOptions {
  /** `portal`: the story, then the expedition. `hero`: a new hero's story. `codex`: the whole chapter, found pages and all. */
  mode: 'portal' | 'hero' | 'codex';
  /** Only the first page of the story (narrative/progress.ts, `briefBook`). */
  brief?: boolean;
  profile: Profile;
  sound: (cue: BookCue) => void;
  /** No motion beyond short fades (system preference). */
  still: boolean;
  /** Loose dust over the pages (off on Low). */
  dust: boolean;
  facts?: string | null;
  /** Portal: start the expedition. `picture` is the plate on the page, for the passage to grow from. */
  begin?: (picture: HTMLElement | null) => void;
  /** Back, Escape or the close button. `finished` when the last page had been reached. */
  leave: (finished: boolean) => void;
}

/**
 * The codex, open (spec docs/chronicles/CHRONICLES_SPEC.md). Two facing pages in a wide window, one in a narrow one. A turn is one
 * leaf with the old page on its front and the new one on its back, so any layout, even a picture across both pages,
 * turns the same way.
 */
export class BookScreen implements Screen {
  readonly root: HTMLElement;
  private readonly pages: BookPage[];
  private index = 0;
  private spread!: HTMLElement;
  private readonly book = h('div', { class: 'book' });
  private readonly stage = h('div', { class: 'book-stage' }, this.book);
  private readonly prev: HTMLButtonElement;
  private readonly next: HTMLButtonElement;
  private readonly marks = h('div', { class: 'book-marks', 'aria-hidden': 'true' });
  private readonly count = h('span', { class: 'book-count', 'aria-live': 'polite' });
  /** Ends the running animation at once, leaving the book as if it had finished. */
  private settle: (() => void) | null = null;
  private opening = true;
  private gone = false;
  /** The expedition is on its way: the book takes no more orders. */
  private begun = false;
  private dragX: number | null = null;
  private readonly onResize = () => { this.finish(); this.fit(this.spread); };

  constructor(private readonly chapter: ChapterDef, private readonly opt: BookOptions) {
    this.pages = opt.mode === 'codex' ? bookPages(opt.profile, chapter) : opt.brief ? storyPages(chapter).slice(0, 1) : storyPages(chapter);
    this.prev = navButton(['‹\u00a0', t('book.prev')], () => this.turn(-1), 'btn ghost book-prev', { id: 'btn-book-prev' });
    this.next = navButton('', () => this.advance(), 'btn primary book-next', { id: 'btn-book-next', 'data-autofocus': true });
    const skip = opt.mode === 'portal' ? navButton(t('book.skip'), () => this.begin(), 'btn ghost', { id: 'btn-book-skip' })
      : opt.mode === 'hero' ? navButton(t('book.skipHero'), () => opt.leave(true), 'btn ghost', { id: 'btn-book-skip' }) : null;
    this.root = h('div', { class: `chronicle dim mode-${opt.mode}${opt.still ? ' still' : ''}`, role: 'dialog', 'aria-label': chapterName(chapter), style: { '--light': chapter.light, '--ink-orn': chapter.ink } },
      h('div', { class: 'book-aura', 'aria-hidden': 'true' }),
      h('div', { class: 'book-top' }, navButton(['‹\u00a0', t(opt.mode === 'codex' ? 'book.toCodex' : 'book.toHearth')], () => this.onBack(), 'btn ghost', { id: 'btn-book-close' }), h('div', { class: 'spacer' }), skip),
      this.stage,
      opt.dust && !opt.still ? h('div', { class: 'book-dust', 'aria-hidden': 'true' }, ...Array.from({ length: 14 }, (_, i) => h('i', { style: { '--i': String(i) } }))) : null,
      h('div', { class: 'book-bar' }, this.prev, h('div', { class: 'book-progress' }, this.marks, this.count), this.next),
    );
    for (const p of this.pages) this.marks.append(h('i', { class: p.sealed ? 'sealed' : '', 'data-mark': p.id }));
    this.stage.addEventListener('pointerdown', (e) => { this.dragX = e.clientX; });
    this.stage.addEventListener('pointerup', (e) => this.release(e));
    this.stage.addEventListener('pointercancel', () => { this.dragX = null; });
  }

  get pageId(): string {
    return this.pages[this.index].id;
  }

  get hidesWorld(): boolean {
    return !this.opening && !this.begun;
  }

  onShow(): void {
    window.addEventListener('resize', this.onResize);
    this.spread = this.build(0);
    this.book.append(h('div', { class: 'boards', 'aria-hidden': 'true' }), this.spread, h('div', { class: 'gutter', 'aria-hidden': 'true' }));
    this.fit(this.spread);
    this.refresh();
    this.open();
  }

  onHide(): void {
    this.gone = true;
    this.finish();
    window.removeEventListener('resize', this.onResize);
  }

  onBack(): void {
    if (this.begun) return;
    if (this.opening) { this.finish(); return; }
    this.finish();
    this.opt.sound('close');
    this.opt.leave(this.index === this.pages.length - 1);
  }

  onNav(nav: UiNav): boolean {
    if (this.begun) return true;
    if (nav === 'back') return false;
    // The first press during the opening only opens the book: nobody means to skip a page they have not seen.
    if (this.opening) { this.finish(); return true; }
    const away = (document.activeElement as HTMLElement | null)?.closest('.book-top');
    if (nav === 'tabNext' || (nav === 'right' && !away)) { if (this.index < this.pages.length - 1) this.turn(1); else this.next.focus(); return true; }
    if (nav === 'tabPrev' || (nav === 'left' && !away)) { this.turn(-1); return true; }
    if (nav === 'up' && !away) { (this.root.querySelector<HTMLElement>('#btn-book-skip') ?? this.root.querySelector<HTMLElement>('#btn-book-close'))?.focus(); return true; }
    if (nav === 'down' && away) { this.next.focus(); return true; }
    return false;
  }

  // ---------------------------------------------------------------- pages
  private build(i: number): HTMLElement {
    return buildSpread({ chapter: this.chapter, page: this.pages[i], number: i + 1, profile: this.opt.profile, facts: this.opt.facts ?? null });
  }

  private advance(): void {
    if (this.begun) return;
    if (this.opening) { this.finish(); return; }
    if (this.index < this.pages.length - 1) { this.turn(1); return; }
    if (this.opt.mode === 'portal') this.begin();
    else { this.finish(); this.opt.sound('close'); this.opt.leave(true); }
  }

  private begin(): void {
    if (this.begun) return;
    this.finish();
    this.begun = true;
    this.opt.begin?.(this.spread.querySelector<HTMLElement>('.plate'));
  }

  private turn(dir: 1 | -1): void {
    if (this.begun) return;
    if (this.opening) { this.finish(); return; }
    this.finish();
    const to = this.index + dir;
    if (to < 0 || to >= this.pages.length || this.gone) return;
    const old = this.spread;
    const fresh = this.build(to);
    this.index = to;
    this.spread = fresh;
    old.after(fresh);
    this.fit(fresh);
    this.refresh();
    this.opt.sound(this.pages[to].def?.layout === 'boss' ? 'reveal' : 'turn');
    if (this.opt.still) {
      this.play([[fresh, [{ opacity: 0 }, { opacity: 1 }], MS.fade]], () => old.remove());
      return;
    }
    const narrow = this.narrow;
    // Forward: the right page lifts and lands on the left. Back is the same leaf, played the other way round.
    const front = dir > 0 ? old : fresh, back = dir > 0 ? fresh : old;
    const leaf = this.leaf(front.cloneNode(true) as HTMLElement, narrow ? null : back.cloneNode(true) as HTMLElement);
    if (narrow) (dir > 0 ? old : fresh).style.visibility = 'hidden';
    else {
      (dir > 0 ? old : fresh).style.clipPath = 'inset(0 50% 0 0)';
      (dir > 0 ? fresh : old).style.clipPath = 'inset(0 0 0 50%)';
    }
    this.book.append(leaf);
    const ease = 'cubic-bezier(0.45, 0.05, 0.3, 1)';
    const flat = { transform: 'rotateY(0deg)' }, over = { transform: 'rotateY(-180deg)' };
    this.play([
      [leaf, dir > 0 ? [flat, over] : [over, flat], MS.turn, ease],
      [leaf.querySelector('.leaf-shade')!, [{ opacity: 0 }, { opacity: 0.55, offset: 0.5 }, { opacity: 0 }], MS.turn],
    ], () => {
      leaf.remove();
      old.remove();
      fresh.style.clipPath = '';
      fresh.style.visibility = '';
    });
  }

  private leaf(front: HTMLElement, back: HTMLElement | null): HTMLElement {
    return h('div', { class: 'leaf', 'aria-hidden': 'true', inert: true },
      h('div', { class: 'leaf-face front' }, front), h('div', { class: 'leaf-face back' }, back), h('div', { class: 'leaf-shade' }));
  }

  /** One page at a time in a narrow or upright window (the stylesheet decides with the same rule). */
  private get narrow(): boolean {
    return getComputedStyle(this.root).getPropertyValue('--single').trim() === '1';
  }

  /** Sets a page's text as large as it fits. */
  private fit(spread: HTMLElement): void {
    // Both sides of a spread are set in the same size.
    const columns = [...spread.querySelectorAll<HTMLElement>('.page-column, .creature-list')];
    for (const k of FITS) {
      for (const el of columns) el.style.setProperty('--fit', String(k));
      if (columns.every((el) => el.scrollHeight <= el.clientHeight + 1)) break;
    }
  }

  private refresh(): void {
    const { opt, pages, index } = this;
    const last = index === pages.length - 1;
    this.prev.disabled = index === 0;
    this.next.replaceChildren(...(last ? [t(opt.mode === 'portal' ? 'seam.enter' : opt.mode === 'hero' ? 'book.finishHero' : 'book.finish')] : [t('book.next'), '\u00a0›']));
    this.next.classList.toggle('big', last && opt.mode === 'portal');
    this.next.dataset.last = String(last);
    this.count.textContent = t('book.page', { n: index + 1, total: pages.length });
    for (const [i, m] of Array.from(this.marks.children).entries()) {
      m.classList.toggle('on', i === index);
      m.classList.toggle('past', i < index);
      m.classList.toggle('new', opt.mode === 'codex' && isFresh(opt.profile, this.chapter, pages[i].id));
    }
    // Focus never stays on a button that just went off.
    if (this.prev.disabled && document.activeElement === this.prev) this.next.focus();
    this.note();
    const ahead = pages[index + 1];
    if (ahead?.def && !ahead.sealed) preload(ahead.def.plate);
  }

  /** A found page counts as seen once it has been on screen. */
  private note(): void {
    const page = this.pages[this.index];
    if (this.opt.mode !== 'codex' || page.sealed || !page.def) return;
    if (page.def.unlock) markSeen(this.opt.profile, this.chapter.id, page.id);
  }

  /** Creature records and traces are marked when the book leaves them: until then the page shows which ones are new. */
  noteCreatures(): void {
    if (this.chapter.kind !== 'biome' || (this.pageId !== CREATURES_PAGE && this.pageId !== TRACES_PAGE)) return;
    for (const c of this.pageId === TRACES_PAGE ? this.chapter.traces : this.chapter.creatures) if (isFresh(this.opt.profile, this.chapter, c.id)) markSeen(this.opt.profile, this.chapter.id, c.id);
  }

  get progress(): { found: number; total: number; fresh: number } {
    return chapterProgress(this.opt.profile, this.chapter);
  }

  // ---------------------------------------------------------------- motion
  private open(): void {
    this.opt.sound('rise');
    const done = () => { this.opening = false; this.root.classList.add('opened'); };
    if (this.opt.still) { this.play([[this.stage, [{ opacity: 0 }, { opacity: 1 }], MS.fade]], done); return; }
    const narrow = this.narrow;
    const cover = h('div', { class: 'leaf cover', 'aria-hidden': 'true', inert: true },
      h('div', { class: 'leaf-face front' }, coverMetal(), h('div', { class: 'cover-emblem' }, emblem(this.chapter.id)), h('div', { class: 'cover-title', text: chapterName(this.chapter) })),
      h('div', { class: 'leaf-face back' }, narrow ? null : this.spread.cloneNode(true)));
    this.book.classList.add('closed');
    this.spread.style.clipPath = narrow ? '' : 'inset(0 0 0 50%)';
    this.book.append(cover);
    const turned = window.setTimeout(() => this.opt.sound('open'), MS.rise);
    const shift = narrow ? 'translateX(0)' : 'translateX(-25%)';
    this.play([
      [this.book, [{ transform: `${shift} translateY(9%) scale(0.86)`, opacity: 0 }, { transform: `${shift} scale(0.94)`, opacity: 1 }], MS.rise, 'cubic-bezier(0.2, 0.8, 0.2, 1)'],
      [this.book, [{ transform: `${shift} scale(0.94)` }, { transform: 'none' }], MS.open, 'cubic-bezier(0.5, 0, 0.2, 1)', MS.rise],
      [cover, [{ transform: 'rotateY(0deg)' }, { transform: 'rotateY(-180deg)' }], MS.open, 'cubic-bezier(0.5, 0, 0.2, 1)', MS.rise],
    ], () => {
      window.clearTimeout(turned);
      cover.remove();
      this.book.classList.remove('closed');
      this.spread.style.clipPath = '';
      done();
    });
  }

  /** Runs animations together and calls `done` once, when they end or when `finish` cuts them short. */
  private play(parts: Array<[Element, Keyframe[], number, string?, number?]>, done: () => void): void {
    const running = parts.map(([el, frames, duration, easing = 'ease', delay = 0]) => el.animate(frames, { duration, easing, delay, fill: delay ? 'forwards' : 'both' }));
    const settle = () => {
      if (this.settle !== settle) return;
      this.settle = null;
      for (const a of running) a.cancel();
      done();
    };
    this.settle = settle;
    running.reduce((a, b) => (Number(b.effect!.getComputedTiming().endTime) > Number(a.effect!.getComputedTiming().endTime) ? b : a)).onfinish = settle;
  }

  finish(): void {
    this.settle?.();
  }

  private release(e: PointerEvent): void {
    const from = this.dragX;
    this.dragX = null;
    if (from === null || e.button !== 0) return;
    if (this.opening) { this.finish(); return; }
    if ((e.target as HTMLElement).closest('[data-nav]')) return;
    const dx = e.clientX - from;
    if (Math.abs(dx) >= SWIPE) { this.turn(dx < 0 ? 1 : -1); return; }
    if (e.pointerType === 'touch' && this.narrow) return; // a tap while reading on a phone is not a turn
    const r = this.book.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) return;
    // The last page asks for its button: a stray click must not start an expedition.
    this.turn(e.clientX > r.left + r.width / 2 ? 1 : -1);
  }
}
