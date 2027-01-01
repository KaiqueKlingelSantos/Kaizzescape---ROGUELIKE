import { bossLine } from '../narrative/voices';
import { voiceIdOf, type Line } from '../data/voices';
import { spoken } from './voice';
import { CAMERA_DISTANCES, type CameraDistance } from '../data/artDirection';
import type { ShrineForm } from '../data/shrines';
import { gearName } from './gearText';
import { gearChip, gearFacts } from './wardrobe';
import { CHARACTERS, type CharacterDef } from '../data/characters';
import { QUALITY_PRESETS } from '../data/quality';
import { getRelic } from '../data/relics';
import { getSigil } from '../data/sigils';
import { ACTIONS, cloneBindings, DEFAULT_BINDINGS, keyLabel, padLabel, type Action, type UiNav } from '../input/input';
import { buyCharacter, characterUnlocked } from '../meta/progression';
import { openRunEchoes, type SettledRun } from '../meta/runSetup';
import { SEAMS } from '../data/hearth';
import type { RunState } from '../sim/run';
import type { Interactable, Wound } from '../sim/types';
import { pickText, type ProgressCopy } from './progressCopy';
import type { Language, Settings } from '../save/save';
import { CHARACTER_BY_ID } from '../data/characters';
import { BIOME_BY_ID } from '../data/biomes';
import { ENEMY_BY_ID } from '../data/enemies';
import { clear, confirmDialog, focusFirst, focusQuietly, h, navButton, setTip, type Screen } from './dom';
import { contentDescription, contentName, contentTitle, formatNumber, formatTime, t, type StringKey } from './i18n';
import { keyArt } from './art';
import { heroIcon, icon } from './icons';
import type { UiContext } from './context';
import { seamTargetName } from './hearthText';
import { heroStatRows } from './heroStats';
import { OfferLoom, relicOffer, sigilOffer } from './offers';
import { readWarning } from './warning';
import { cordSegment, dropSpindle, tornCloth, wordmark } from './weave';
import { defeatCause } from './defeat';
import { kbd, rarityClass, relicChip, relicSetInfo, relicDesc, relicName, sigilChip, sigilName } from './widgets';

/** Menu screens: main menu, character select, pause, settings, run results, choices and shrine. */

// ------------------------------------------------------------------ main menu
export class MainMenu implements Screen {
  readonly root: HTMLElement;

  /** `arriving`: the opening ends here, and its cloth draws back to become the menu's. */
  constructor(ctx: UiContext, arriving = false) {
    const p = ctx.profile;
    const open = p.openRun;
    const floor = open?.start.counts.floorIndex ?? 0;
    const place = open && BIOME_BY_ID.get(open.start.plan[floor].biomeId);
    const item = (key: StringKey, run: () => void, attrs: Record<string, unknown> = {}) =>
      navButton([cordSegment(), h('span', { class: 'menu-label', text: t(key) })], run, 'btn menu-item', attrs);
    const list = h('div', { class: 'menu-list' },
      open ? item('menu.continue', () => ctx.continueRun(), { 'data-autofocus': true, id: 'btn-continue', 'aria-describedby': 'menu-open-run' }) : null,
      open ? h('p', { id: 'menu-open-run', class: 'menu-open-run', text: t('menu.continueInfo', { hero: CHARACTER_BY_ID.get(open.start.character)?.name ?? '', place: contentName(place!.id, place!.name), n: floor + 1, total: open.start.plan.length }) }) : null,
      item(p.runs === 0 && !open ? 'menu.new' : 'menu.play', () => {
        if (!open) ctx.enterHearth();
        else confirmDialog(ctx.stack, open.now.retraced ? t('menu.giveUpSeed') : t('menu.giveUp', { n: formatNumber(openRunEchoes(open)) }), t('menu.giveUpYes'), t('common.back'), () => ctx.giveUpOpenRun());
      }, { 'data-autofocus': open ? undefined : true, id: 'btn-new-run' }),
      item('menu.sanctum', () => ctx.openSanctum('constellation')),
      item('menu.collection', () => ctx.openSanctum('collection')),
      item('menu.settings', () => ctx.openSettings()),
      item('menu.credits', () => ctx.openCredits()),
      ctx.quit ? item('menu.quit', () => ctx.quit?.()) : null,
      dropSpindle(),
    );
    // The prison is a sheet of cloth, torn open on the world behind it; the thread of the name leads out of it.
    this.root = h('div', { class: `menu-screen${arriving ? ' arriving' : ''}` },
      tornCloth('menu'),
      h('div', { class: 'menu-column' },
        h('div', { class: 'menu-brand' }, wordmark('KAIZZESCAPE'), h('p', { class: 'tagline', text: t('app.tagline') })),
        list,
      ),
      h('div', { class: 'menu-footer' },
        h('div', { class: 'menu-profile' }, t('menu.profile', { runs: p.runs, seams: p.biomesCleared.length, total: SEAMS.length, wins: p.wins, echoes: formatNumber(p.echoes) })),
        h('span', { text: t('menu.version', { v: ctx.version }) }),
      ),
    );
  }

  onBack(): void {
    // Root screen: back does nothing.
  }
}

// ------------------------------------------------------------------ character select
/** What the hero select drives outside its DOM (the 3D lineup, spec D12). */
export interface CharacterSelectHooks {
  /** The focused hero changed. */
  preview(id: string): void;
  /** A hero was bought: the lineup swaps its statue for the hero. */
  unlocked(id: string): void;
  /** An unlocked hero was confirmed. */
  choose(id: string): void;
  /** Left without choosing. */
  back(): void;
}

/**
 * The hero select (spec HUB_AND_PROGRESSION §8, D9, D12) over the 3D lineup: a row of six hero cards at the
 * bottom (left/right or the stick move between them, confirm chooses), and a detail panel on the right with
 * the lock condition and progress, the stat bars with their numbers, complexity, trait and starting kit.
 */
export class CharacterSelect implements Screen {
  readonly root: HTMLElement;
  private selected: CharacterDef;
  private readonly list = h('div', { class: 'char-list', role: 'listbox', 'aria-label': t('char.navHint') });
  private readonly detail = h('div', { class: 'panel char-detail', 'aria-live': 'polite', 'data-scroll': '' });
  private shownId = '';

  constructor(private readonly ctx: UiContext, private readonly hooks: CharacterSelectHooks) {
    const p = ctx.profile;
    const last = p.lastCharacter ?? p.history[p.history.length - 1]?.character;
    this.selected = CHARACTER_BY_ID.get(last && characterUnlocked(p, last) ? last : 'char.kaizz')!;
    this.root = h('div', { class: 'char-screen' },
      tornCloth('hero'),
      h('div', { class: 'char-top' },
        navButton(['‹ ', t('common.back')], () => this.onBack(), 'btn ghost'),
        h('h2', { class: 'title-l', text: t('char.title') }),
      ),
      this.detail,
      this.list,
    );
    this.render();
  }

  /** The hero the screen opened on (the lineup focuses it before the first frame). */
  get selectedId(): string {
    return this.selected.id;
  }

  onBack(): void {
    this.ctx.stack.pop();
    this.hooks.back();
  }

  private render(): void {
    clear(this.list);
    for (const c of CHARACTERS) {
      const unlocked = characterUnlocked(this.ctx.profile, c.id);
      const card = h('button', { class: `char-card${c === this.selected ? ' selected' : ''}${unlocked ? '' : ' locked'}`, type: 'button', role: 'option', 'aria-selected': c === this.selected ? 'true' : 'false', 'data-nav': true, 'data-char': c.id, 'data-autofocus': c === this.selected ? true : undefined },
        heroIcon(c.id, c.accent, 'icon char-sign'),
        h('span', { class: 'char-tag' },
          h('span', { class: 'char-name', text: contentName(c.id, c.name) }),
          h('span', { class: 'small muted char-card-title', text: contentTitle(c.id, c.title) }),
          unlocked ? null : h('span', { class: 'char-lock small' }, icon('lock'), t('common.locked')),
        ),
      );
      card.style.setProperty('--hero', hex(c.accent));
      card.addEventListener('focus', () => {
        if (this.selected === c) return;
        this.selected = c;
        this.renderDetail();
        this.markSelected();
        this.hooks.preview(c.id);
      });
      card.addEventListener('click', () => this.primary());
      this.list.append(card);
    }
    this.renderDetail();
  }

  private markSelected(): void {
    for (const el of Array.from(this.list.children)) {
      const on = (el as HTMLElement).dataset.char === this.selected.id;
      el.classList.toggle('selected', on);
      el.setAttribute('aria-selected', on ? 'true' : 'false');
    }
  }

  private primary(): void {
    const c = this.selected;
    if (characterUnlocked(this.ctx.profile, c.id)) {
      this.ctx.sound('confirm');
      this.hooks.choose(c.id);
      return;
    }
    if (c.unlock.kind === 'echoes' && buyCharacter(this.ctx.profile, c.id)) {
      this.ctx.sound('confirm');
      this.ctx.saveProfile();
      this.render();
      this.hooks.unlocked(c.id);
      this.root.querySelector<HTMLElement>(`[data-char="${c.id}"]`)?.focus();
      return;
    }
    this.ctx.sound('error');
  }

  private renderDetail(): void {
    const c = this.selected;
    const p = this.ctx.profile;
    const unlocked = characterUnlocked(p, c.id);
    clear(this.detail);
    this.detail.style.setProperty('--hero', hex(c.accent));
    const stats = h('div', { class: 'stat-bars' });
    for (const r of heroStatRows(c)) {
      stats.append(
        h('span', { class: 'stat-label', text: t(r.label) }),
        h('span', { class: 'stat-bar', 'aria-hidden': 'true' }, h('i', { style: { transform: `translateX(${((r.fill - 1) * 100).toFixed(1)}%)` } })),
        h('span', { class: 'stat-value', text: r.text }),
      );
    }
    const pips = h('span', { class: 'complexity-pips', 'aria-hidden': 'true' }, ...[1, 2, 3].map((n) => h('i', { class: n <= c.complexity ? 'on' : '' })));
    const complexity = h('div', { class: 'char-complexity' },
      h('span', { class: 'muted', text: t('char.complexity') }), pips,
      h('b', { text: t(`char.complexity.${c.complexity}` as StringKey) }),
    );
    const loom = h('div', { class: 'chip-row' }, ...c.startLoom.filter((x): x is string => !!x).map((id) => sigilChip(id, 'mini-sigil', 'div', { tabindex: -1 })));
    const bag = h('div', { class: 'chip-row' }, ...c.startBag.map((id) => sigilChip(id, 'mini-sigil', 'div', { tabindex: -1 })));
    let lock: HTMLElement | null = null;
    let action: HTMLElement;
    if (unlocked) action = navButton(t('char.choose'), () => this.primary(), 'btn primary big', { id: 'btn-start-run' });
    else if (c.unlock.kind === 'echoes') {
      const cost = c.unlock.cost;
      const have = Math.min(p.echoes, cost);
      lock = h('div', { class: 'char-lockbox' },
        h('div', { class: 'section-title' }, icon('lock'), ` ${t('char.lockedCondition')}`),
        h('div', { class: 'echo-progress', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': String(cost), 'aria-valuenow': String(have) },
          h('i', { style: { transform: `scaleX(${(have / cost).toFixed(3)})` } })),
        h('span', { class: 'small' }, icon('echoes'), ` ${t('char.progress', { have: formatNumber(p.echoes), cost: formatNumber(cost) })}`),
      );
      const btn = navButton([icon('echoes'), t('char.unlockFor', { cost })], () => this.primary(), 'btn big', { id: 'btn-buy-hero' });
      btn.disabled = p.echoes < cost;
      action = btn;
    } else {
      const text = c.unlock.kind === 'achievement' ? contentDescription(c.unlock.id, c.unlock.text) : '';
      lock = h('div', { class: 'char-lockbox' },
        h('div', { class: 'section-title' }, icon('lock'), ` ${t('char.lockedCondition')}`),
        h('p', { class: 'char-condition', text }),
      );
      action = h('span');
    }
    this.detail.append(
      h('h2', { class: 'char-title', text: contentName(c.id, c.name) }),
      h('div', { class: 'muted char-epithet', text: contentTitle(c.id, c.title) }),
      ...(lock ? [lock] : []),
      h('div', { class: 'char-trait' },
        h('div', { class: 'section-title', text: `${t('char.trait')}: ${contentName(c.traitText.id, c.traitText.name)}` }),
        h('p', { class: 'small', text: contentDescription(c.traitText.id, c.traitText.description) }),
      ),
      complexity,
      h('div', { class: 'section-title', text: t('char.stats') }),
      stats,
      h('div', { class: 'char-kit' },
        h('div', null, h('div', { class: 'section-title', text: t('char.startingLoom') }), loom),
        h('div', null, h('div', { class: 'section-title', text: t('char.startingBag') }), bag),
      ),
      h('p', { class: 'small muted char-lore', text: contentDescription(c.id, c.lore) }),
      h('div', { class: 'row char-actions' }, action, h('span', { class: 'small muted' }, icon('echoes'), ` ${formatNumber(p.echoes)}`)),
    );
    // A new hero starts at the top of the panel; a purchase re-render keeps the reader's place.
    if (this.shownId !== c.id) this.detail.scrollTop = 0;
    this.shownId = c.id;
  }
}

const hex = (c: number): string => `#${c.toString(16).padStart(6, '0')}`;

// ------------------------------------------------------------------ pause
export interface PauseChoices {
  resume: () => void;
  /** Abandons the run, behind a confirmation; in the Hearth, returns to the menu at once, since nothing is lost. */
  leave: () => void;
  /** Keeps the run open for another day (null when it cannot). */
  saveAndLeave: (() => void) | null;
  /** Closes the game, the run kept as `saveAndLeave` keeps it (null in a browser, and when it cannot). */
  quit: (() => void) | null;
}

const MOVES = ['moveUp', 'moveLeft', 'moveDown', 'moveRight'] as const;
/** What the pause lists after moving, in the order a fight needs them. */
const PAUSE_KEYS: readonly Action[] = ['cast', 'strike', 'dash', 'interact', 'loom', 'map'];

export class PauseScreen implements Screen {
  readonly root: HTMLElement;

  /** In the Hearth (`hub`) there is no run: no figures, no relics. */
  constructor(ctx: UiContext, run: RunState, { resume, leave, saveAndLeave, quit }: PauseChoices, hub = false) {
    // The keys stand where the eye already is: under the actions, never below the end of a long bag of relics.
    const keys = h('div', { class: 'pause-controls' },
      h('div', { class: 'section-title', text: t('settings.controls') }),
      h('dl', { class: 'pause-keys', tabindex: 0, 'data-nav': true, 'aria-label': t('settings.controls') },
        keyRow([...new Set(MOVES.map((m) => ctx.input.glyph(m)))], t('pause.move')),
        ...PAUSE_KEYS.map((a) => keyRow([ctx.input.glyph(a)], t(`action.${a}` as StringKey)))));
    this.root = h('div', { class: 'center dim' },
      h('div', { class: 'panel pause-panel', role: 'dialog', 'aria-label': t('pause.title') },
        h('div', { class: 'pause-head' },
          h('h2', { class: 'title-l', text: t('pause.title') }),
          hub ? null : h('p', { class: 'small muted', text: t('pause.runInfo', { time: formatTime(run.time), rooms: run.roomsCleared, kills: run.kills }) }),
          h('div', { class: 'thread' }),
        ),
        h('div', { class: 'pause-actions' },
          navButton(t('pause.resume'), resume, 'btn primary', { 'data-autofocus': true }),
          navButton(t('menu.settings'), () => ctx.openSettings(), 'btn'),
          saveAndLeave ? navButton(t('pause.saveLeave'), saveAndLeave, 'btn', { id: 'btn-save-leave' }) : null,
          quit ? navButton(t(hub ? 'menu.quit' : 'pause.saveQuit'), quit, 'btn', { id: 'btn-save-quit' }) : null,
          saveAndLeave ? h('p', { class: 'small muted pause-hint', text: t('pause.saveLeaveHint') }) : null,
          hub
            ? navButton(t('pause.leaveHearth'), leave, 'btn')
            : navButton(t('pause.abandon'), () => confirmDialog(ctx.stack, t(run.retraced ? 'pause.abandonSeed' : 'pause.abandonConfirm'), t('pause.abandon'), t('common.back'), leave), 'btn danger'),
          hub ? null : keys,
        ),
        h('div', { class: 'pause-facts' }, hub ? keys : pauseRelics(run)),
      ),
    );
    this.onBack = resume;
  }

  onBack: () => void;
}

const keyRow = (keys: string[], what: string): HTMLElement => h('div', null, h('dt', null, ...keys.map(kbd)), h('dd', { text: what }));

/** Every relic of the run with what it does, one row each: the row takes the focus, so a pad can read the whole list. */
function pauseRelics(run: RunState): HTMLElement {
  return h('div', { class: 'pause-relics' },
    h('div', { class: 'section-title', text: `${t('result.relics')} · ${run.relics.length}` }),
    run.relics.length ? null : h('p', { class: 'small muted', text: t('loom.noRelics') }),
    ...run.relics.map((id) => h('div', { class: 'pause-relic', tabindex: 0, 'data-nav': true },
      relicChip(id, 'relic-chip', {}, run.relics, false),
      h('div', null, h('b', { text: relicName(id) }), h('p', { class: 'small muted', text: relicDesc(id) }), relicSetInfo(id, run.relics)))),
  );
}

// ------------------------------------------------------------------ settings
export type SettingsTab = 'audio' | 'gameplay' | 'video' | 'accessibility' | 'controls';

export class SettingsScreen implements Screen {
  readonly root: HTMLElement;
  private readonly tabs = h('div', { class: 'tabs', role: 'tablist' });
  private readonly body = h('div', { class: 'settings-body' });
  /** Id of the control that last changed (restored after a rebuild, e.g. a language switch). */
  lastFocusId: string | undefined;

  constructor(private readonly ctx: UiContext, private tab: SettingsTab = 'audio', focusId?: string) {
    this.root = h('div', { class: 'center dim' },
      h('div', { class: 'panel settings-panel', role: 'dialog' },
        h('div', { class: 'row' }, h('h2', { class: 'title-l', text: t('settings.title') }), h('div', { class: 'spacer' }), navButton(t('common.close'), () => this.close(), 'btn ghost')),
        this.tabs,
        this.body,
      ),
    );
    this.lastFocusId = focusId;
    this.render(focusId);
  }

  get currentTab(): SettingsTab {
    return this.tab;
  }

  onShow(): void {
    const el = this.lastFocusId ? this.body.querySelector<HTMLElement>(`#${this.lastFocusId}`) : null;
    if (el) focusQuietly(el);
  }

  private get s(): Settings {
    return this.ctx.profile.settings;
  }

  private close(): void {
    if (this.ctx.input.rebinding) return;
    this.ctx.stack.pop();
  }

  onBack(): void {
    this.close();
  }

  onNav(nav: UiNav): boolean {
    if (this.ctx.input.rebinding) return true;
    if (nav === 'tabPrev' || nav === 'tabNext') {
      const order: SettingsTab[] = ['audio', 'gameplay', 'video', 'accessibility', 'controls'];
      const i = order.indexOf(this.tab);
      this.tab = order[(i + (nav === 'tabNext' ? 1 : order.length - 1)) % order.length];
      this.render();
      focusFirst(this.body);
      return true;
    }
    return false;
  }

  private changed(focusId?: string): void {
    this.lastFocusId = focusId;
    this.ctx.applySettings();
    this.ctx.saveProfile();
    this.render(focusId);
  }

  private render(focusId?: string): void {
    clear(this.tabs);
    const tabs: Array<[SettingsTab, StringKey]> = [['audio', 'settings.audio'], ['gameplay', 'settings.gameplay'], ['video', 'settings.video'], ['accessibility', 'settings.accessibility'], ['controls', 'settings.controls']];
    for (const [id, key] of tabs) this.tabs.append(navButton(t(key), () => { this.tab = id; this.render(); this.tabs.querySelector<HTMLElement>('.tab.active')?.focus({ preventScroll: true }); }, `tab${this.tab === id ? ' active' : ''}`, { role: 'tab', 'aria-selected': String(this.tab === id) }));
    clear(this.body);
    const s = this.s;
    const pct = (v: number) => `${Math.round(v * 100)}%`;
    switch (this.tab) {
      case 'audio':
        this.slider('master', 'settings.master', () => s.master, (v) => { s.master = v; }, 0, 1, 0.1, pct);
        this.slider('music', 'settings.music', () => s.music, (v) => { s.music = v; }, 0, 1, 0.1, pct);
        this.slider('sfx', 'settings.sfx', () => s.sfx, (v) => { s.sfx = v; }, 0, 1, 0.1, pct);
        this.slider('ambience', 'settings.ambience', () => s.ambience, (v) => { s.ambience = v; }, 0, 1, 0.1, pct);
        this.slider('ui', 'settings.ui', () => s.ui, (v) => { s.ui = v; }, 0, 1, 0.1, pct);
        this.toggle('mono', 'settings.mono', () => s.mono, (v) => { s.mono = v; });
        break;
      case 'gameplay':
        this.slider('shake', 'settings.shake', () => s.shake, (v) => { s.shake = v; }, 0, 1.5, 0.25, pct);
        this.toggle('hitStop', 'settings.hitStop', () => s.hitStop, (v) => { s.hitStop = v; });
        this.toggle('damageNumbers', 'settings.damageNumbers', () => s.damageNumbers, (v) => { s.damageNumbers = v; });
        this.slider('aimAssist', 'settings.aimAssist', () => s.aimAssist, (v) => { s.aimAssist = v; }, 0, 1, 0.25, pct);
        this.choice('language', 'settings.language', () => s.language, (v) => { s.language = v as Language; }, [['en', t('lang.en')], ['pt', t('lang.pt')]]);
        this.body.append(...(this.ctx.playtestSettings?.((id) => this.render(id)) ?? []));
        this.row('settings.lessons', h('div', { class: 'stepper' }, this.ctx.profile.lessons.length === 0
          ? h('span', { class: 'small muted', text: t('settings.lessonsOn') })
          : navButton(t('settings.lessonsAgain'), () => { this.ctx.restartLessons(); this.render(); focusFirst(this.body); }, 'btn', { id: 'set-lessons' })));
        if (this.ctx.progressCopy) this.copyRow(this.ctx.progressCopy);
        // Last, and away from the controls: beside "Reset controls" it was one slip from erasing everything.
        this.row('settings.progress', h('div', { class: 'stepper' }, navButton(t('settings.resetProgress'), () => confirmDialog(this.ctx.stack, t('settings.resetProgressConfirm'), t('settings.resetProgress'), t('common.back'), () => this.ctx.resetProgress()), 'btn danger', { id: 'set-resetProgress' })));
        break;
      case 'video':
        this.windowRows();
        // Automatic names what it settled on, so the player sees what is drawn.
        this.choice('quality', 'settings.quality', () => (s.autoQuality === 'off' ? s.quality : 'auto'), (v) => {
          s.autoQuality = v === 'auto' ? 'pending' : 'off';
          if (v !== 'auto') s.quality = v as Settings['quality'];
        }, [['auto', s.autoQuality === 'done' ? t('settings.quality.auto', { q: t(`settings.quality.${s.quality}`) }) : t('settings.quality.autoPending')], ...QUALITY_PRESETS.map((q): [string, string] => [q, t(`settings.quality.${q}`)])]);
        this.choice('cameraDistance', 'settings.camera', () => s.cameraDistance, (v) => { s.cameraDistance = v as CameraDistance; }, CAMERA_DISTANCES.map((d): [string, string] => [d, t(`settings.camera.${d}`)]));
        this.slider('resolutionScale', 'settings.resolution', () => s.resolutionScale, (v) => { s.resolutionScale = v; }, 0.5, 1, 0.125, pct);
        this.toggle('bloom', 'settings.bloom', () => s.bloom, (v) => { s.bloom = v; });
        break;
      case 'accessibility':
        this.slider('uiScale', 'settings.uiScale', () => s.uiScale, (v) => { s.uiScale = v; }, 0.8, 1.5, 0.1, pct);
        this.slider('textScale', 'settings.textScale', () => s.textScale, (v) => { s.textScale = v; }, 1, 1.3, 0.15, pct);
        this.toggle('highContrast', 'settings.highContrast', () => s.highContrast, (v) => { s.highContrast = v; });
        this.toggle('castToggle', 'settings.castToggle', () => s.castToggle, (v) => { s.castToggle = v; });
        this.toggle('soundCaptions', 'settings.soundCaptions', () => s.soundCaptions, (v) => { s.soundCaptions = v; });
        this.toggle('reduceFlashing', 'settings.reduceFlashing', () => s.reduceFlashing, (v) => { s.reduceFlashing = v; });
        this.toggle('colorblind', 'settings.colorblind', () => s.colorblind, (v) => { s.colorblind = v; });
        if (this.ctx.replayOpening) this.row('settings.opening', h('div', { class: 'stepper' }, navButton(t('settings.openingAgain'), () => this.ctx.replayOpening?.(), 'btn', { id: 'set-opening', style: 'min-width:8rem' })));
        this.row('settings.warning', h('div', { class: 'stepper' }, navButton(t('settings.warningRead'), () => readWarning(this.ctx.stack), 'btn', { id: 'set-warning', style: 'min-width:8rem' })));
        break;
      case 'controls':
        this.renderControls();
        break;
    }
    if (focusId) this.body.querySelector<HTMLElement>(`#${focusId}`)?.focus({ preventScroll: true });
  }

  /** The window belongs to the machine: the shell keeps it, not the profile. A size makes sense only outside full screen. */
  private windowRows(): void {
    const win = this.ctx.window;
    if (!win) return;
    const now = win.info();
    this.toggle('fullscreen', 'settings.fullscreen', () => now.fullscreen, (v) => { win.setFullscreen(v); now.fullscreen = v; });
    if (!now.fullscreen) this.choice('windowSize', 'settings.windowSize', () => now.size, (v) => win.setSize(v), now.sizes.map((s): [string, string] => [s, s.replace('x', ' × ')]));
  }

  /** The window changed, by these controls or by any other means. */
  refreshWindow(): void {
    if (this.tab === 'video' && !this.ctx.input.rebinding) this.render(this.body.contains(document.activeElement) ? document.activeElement?.id : undefined);
  }

  private row(labelKey: StringKey, control: HTMLElement): void {
    // The row's name is part of each control's: read alone, "On" or "›" says nothing.
    const name = t(labelKey), id = `name-${labelKey.replace(/\W/g, '-')}`;
    for (const b of control.querySelectorAll('button')) {
      if (!b.hasAttribute('aria-label')) b.setAttribute('aria-label', `${name}: ${SIGNS[b.textContent!] ? t(SIGNS[b.textContent!]) : b.textContent}`);
    }
    control.setAttribute('role', 'group');
    control.setAttribute('aria-labelledby', id);
    this.body.append(h('div', { class: 'setting' }, h('span', { class: 'setting-name', id, text: name }), control));
  }

  /** Settings → Gameplay: the progress as a file (docs/specs/PROGRESS_COPY_AND_PAGE_SAFETY.md). */
  private copyRow(copy: ProgressCopy): void {
    const said = h('p', { class: 'small muted setting-note', role: 'status', id: 'set-copy-said' });
    const say = (key: StringKey) => { said.textContent = t(key); };
    const use = () => pickText((text) => {
      const got = copy.read(text);
      if ('refused' in got) return say(`settings.copy.${got.refused}`);
      const { echoes, runs } = got.profile;
      confirmDialog(this.ctx.stack, t('settings.copyConfirm', { echoes, runs }), t('settings.copyUse'), t('common.back'), () => copy.bring(got.profile));
    });
    this.row('settings.copy', h('div', { class: 'stepper' },
      copy.save ? navButton(t('settings.copySave'), () => say(copy.save!() ? 'settings.copy.saved' : 'settings.copy.nothing'), 'btn', { id: 'set-copySave' }) : null,
      // A browser opens its file window for a hand on a key, a mouse or the screen, never for a controller.
      navButton(t('settings.copyUse'), () => { if (navigator.userActivation?.isActive === false) say('settings.copy.hand'); else use(); }, 'btn', { id: 'set-copyUse' })));
    this.body.append(said);
  }

  private slider(id: string, key: StringKey, get: () => number, set: (v: number) => void, min: number, max: number, step: number, fmt: (v: number) => string): void {
    const v = get();
    const dec = navButton('−', () => { set(Math.max(min, +(v - step).toFixed(3))); this.changed(`set-${id}-dec`); }, 'btn', { id: `set-${id}-dec`, 'aria-label': `${t(key)} −, ${fmt(v)}` });
    const inc = navButton('+', () => { set(Math.min(max, +(v + step).toFixed(3))); this.changed(`set-${id}-inc`); }, 'btn', { id: `set-${id}-inc`, 'aria-label': `${t(key)} +, ${fmt(v)}` });
    dec.disabled = v <= min + 1e-6;
    inc.disabled = v >= max - 1e-6;
    if (dec.disabled) dec.setAttribute('data-nav-disabled-ok', '');
    if (inc.disabled) inc.setAttribute('data-nav-disabled-ok', '');
    const meter = h('div', { class: 'meter' }, h('i', { style: { width: `${((v - min) / (max - min)) * 100}%` } }));
    this.row(key, h('div', { class: 'stepper' }, dec, h('div', { class: 'col', style: { gap: 'var(--sp-1)', alignItems: 'center' } }, h('span', { class: 'value', text: fmt(v) }), meter), inc));
  }

  private toggle(id: string, key: StringKey, get: () => boolean, set: (v: boolean) => void): void {
    const v = get();
    this.row(key, h('div', { class: 'stepper' }, navButton(v ? t('common.on') : t('common.off'), () => { set(!v); this.changed(`set-${id}`); }, `btn${v ? ' primary' : ''}`, { id: `set-${id}`, 'aria-pressed': String(v), style: 'min-width:8rem' })));
  }

  private choice(id: string, key: StringKey, get: () => string, set: (v: string) => void, options: Array<[string, string]>): void {
    const v = get();
    const i = Math.max(0, options.findIndex((o) => o[0] === v));
    const prev = navButton('‹', () => { set(options[(i + options.length - 1) % options.length][0]); this.changed(`set-${id}-prev`); }, 'btn', { id: `set-${id}-prev` });
    const next = navButton('›', () => { set(options[(i + 1) % options.length][0]); this.changed(`set-${id}-next`); }, 'btn', { id: `set-${id}-next` });
    this.row(key, h('div', { class: 'stepper' }, prev, h('span', { class: 'value', text: options[i][1] }), next));
  }

  private renderControls(): void {
    const input = this.ctx.input;
    this.body.append(h('div', { class: 'bind-row' }, h('span'), h('b', { class: 'small muted', text: t('settings.keyboard') }), h('b', { class: 'small muted', text: t('settings.gamepad') })));
    for (const action of ACTIONS) {
      const keys = input.bindings.keys[action].map((k) => keyLabel(k, input.language)).join(' / ') || '—';
      const pads = input.bindings.pad[action].map(padLabel).join(' / ') || '—';
      const kb = navButton(keys, () => this.rebind(action, 'key', kb), 'btn', { id: `bind-${action}-key` });
      const pb = navButton(pads, () => this.rebind(action, 'pad', pb), 'btn', { id: `bind-${action}-pad` });
      this.body.append(h('div', { class: 'bind-row' }, h('span', { text: t(`action.${action}` as StringKey) }), kb, pb));
    }
    this.body.append(h('div', { class: 'thread' }),
      h('div', { class: 'row' },
        navButton(t('settings.resetBindings'), () => {
          input.bindings = cloneBindings(DEFAULT_BINDINGS);
          this.s.bindings = cloneBindings(input.bindings);
          this.changed();
        }, 'btn'),
      ));
  }

  private rebind(action: Action, kind: 'key' | 'pad', btn: HTMLButtonElement): void {
    const input = this.ctx.input;
    if (input.rebinding) return;
    btn.textContent = kind === 'key' ? t('settings.pressKey') : t('settings.pressButton');
    btn.classList.add('listening');
    // Defer so the click that started rebinding is not captured as the new binding.
    window.setTimeout(() => input.startRebind(action, kind, () => {
      this.s.bindings = cloneBindings(input.bindings);
      this.changed(`bind-${action}-${kind}`);
    }), 0);
  }
}

/** What a control drawn as a sign is called. */
const SIGNS: Record<string, StringKey> = { '‹': 'settings.before', '›': 'settings.after' };

// ------------------------------------------------------------------ results
export class ResultScreen implements Screen {
  readonly root: HTMLElement;

  /**
   * `hearth` returns to the Hearth; `again` starts the same destination with the same hero. `wound` is what undid the hero;
   * left out, the run was given up, and nobody is blamed for it.
   */
  constructor(ctx: UiContext, run: RunState, victory: boolean, { outcome, gear, expedition }: SettledRun, hearth: () => void, again: () => void, wound?: Wound) {
    const stat = (key: StringKey, value: string, i: number) => h('div', { class: 'result-stat', style: { animationDelay: `calc(var(--normal) + var(--stagger) * ${i})` } }, h('b', { text: value }), h('span', { text: t(key) }));
    const total = outcome.echoes + outcome.achievementEchoes + (expedition ? expedition.echoes + expedition.tierEchoes : 0);
    const extras: string[] = [];
    if (outcome.achievementEchoes) extras.push(t('result.achievementEchoes', { n: outcome.achievementEchoes }));
    if (expedition?.echoes) extras.push(t('result.firstClear', { n: expedition.echoes }));
    if (expedition?.tierEchoes) extras.push(t('result.depthBonus', { n: expedition.tierEchoes }));
    const opened = expedition?.opened.length
      ? h('div', { class: 'col seam-opened', 'data-opened': expedition.opened.join(' ') }, h('div', { class: 'section-title' }, icon('door'), ` ${t('result.opened')}`),
        ...expedition.opened.map((id) => h('b', { class: 'title-m', text: seamTargetName(id) })))
      : null;
    const achievements = outcome.newAchievements.length
      ? h('div', { class: 'col', style: { alignItems: 'center' } }, h('div', { class: 'section-title', text: t('result.achievements') }),
        h('div', { class: 'ach-list' }, ...outcome.newAchievements.map((a) => h('span', { class: 'ach-pill' }, icon('star'), `${contentName(a.id, a.name)}${a.echoes ? ` · +${a.echoes}` : ''}`))))
      : null;
    const unlocks = outcome.newCharacters.length
      ? h('div', { class: 'col', style: { alignItems: 'center' } }, h('div', { class: 'section-title', text: t('result.unlocks') }),
        ...outcome.newCharacters.map((id) => h('b', { class: 'title-m', text: contentName(id, CHARACTER_BY_ID.get(id)?.name ?? id) })))
      : null;
    const home = gear.found.length
      ? h('div', { class: 'col result-gear', style: { alignItems: 'center' } }, h('div', { class: 'section-title', text: t('result.gear') }),
        h('div', { class: 'row wrap' }, ...gear.found.map((g) => { const c = gearChip(g, 'mini', 'div', { tabindex: 0, 'data-nav': true, 'aria-label': gearName(g.def) }); setTip(c, () => h('div', null, ...gearFacts(g))); return c; })),
        gear.scrapped.length ? h('p', { class: 'small muted', text: t('result.gearScrap', { n: gear.scrapped.length }) }) : null)
      : null;
    this.root = h('div', { class: 'result-screen' },
      keyArt(run.floorPlan.biomeId, victory ? 'victory' : 'defeat'),
      h('div', { class: 'panel result-panel' },
        h('div', { class: 'result-head' },
          h('h1', { class: `result-title ${victory ? 'victory' : 'defeat'}`, text: !victory ? t('result.defeat') : t(expedition ? 'result.cleared' : 'result.victory') }),
          h('p', { class: 'muted', text: victory ? t(expedition ? 'result.clearedSub' : 'result.victorySub', { boss: lastBossName(run) }) : t(run.retraced ? 'result.seedSub' : wound ? 'result.defeatSub' : 'result.givenUp') }),
          h('p', { class: 'small muted', 'data-floor': run.floorIndex + 1, text: expedition ? t('result.expedition', { name: biomeName(run) }) : t('result.floorReached', { n: run.floorIndex + 1, total: run.plan.length, name: biomeName(run) }) }),
        ),
        h('div', { class: 'result-body' },
          victory || !wound ? null : defeatCard(wound, bossLine(voiceIdOf(wound.by), 'win', ctx.profile.runs)),
          h('div', { class: 'result-stats' },
            stat('result.time', formatTime(run.time), 0), stat('result.rooms', String(run.roomsCleared), 1), stat('result.kills', String(run.kills), 2),
            stat('result.elites', String(run.elitesKilled), 3), stat('result.damage', formatNumber(run.damageDealt), 4), stat('result.reactions', String(run.reactions), 5),
          ),
          run.retraced ? h('p', { class: 'result-retraced', text: t('result.retraced') }) : h('div', { class: 'echo-total' }, icon('echoes', 'icon lg'), `+${total} ${t('common.echoes')}`),
          extras.length ? h('p', { class: 'small muted', text: extras.join(' · ') }) : null,
          expedition?.newBest ? h('p', { class: 'small good' }, icon('star'), ` ${t('result.newBest')}`) : null,
          home,
          opened,
          achievements,
          unlocks,
          resultBuild(run),
        ),
        h('div', { class: 'row result-actions' },
          navButton(t('result.hearth'), hearth, 'btn primary big', { 'data-autofocus': true, id: 'btn-result-hearth' }),
          navButton(t(run.retraced ? 'result.againSeed' : 'result.again'), again, 'btn big', { id: 'btn-result-new' }),
          navButton(t('result.sanctum'), () => ctx.openSanctum('constellation'), 'btn big'),
          navButton(t('result.menu'), () => ctx.goToMenu(), 'btn big ghost'),
        ),
      ),
    );
  }

  onBack(): void {
    // Results require an explicit choice.
  }
}

/** What undid the hero, with what, and what to do about it next time. */
function defeatCard(wound: Wound, said: Line | null): HTMLElement {
  const c = defeatCause(wound);
  return h('div', { class: 'defeat-card', 'data-cause': wound.cause ?? 'unknown', 'data-by': wound.by ?? undefined, 'data-attack': wound.attack ?? undefined },
    h('div', { class: 'section-title', text: t('defeat.cause') }),
    ...(c ? [
      h('p', { class: 'defeat-who' }, h('b', { text: c.who }), c.how ? h('span', { text: c.how }) : null),
      said ? h('p', { class: 'defeat-said', text: spoken(said) }) : null,
      h('p', { class: 'defeat-answer', text: c.answer }),
    ] : [h('p', { class: 'defeat-answer', text: t('defeat.unknown') })]),
  );
}

/** What the run was made of when it ended: the Loom in casting order, the relics, and the seed that made its floors. */
function resultBuild(run: RunState): HTMLElement {
  const chip = { tabindex: 0, 'data-nav': true };
  return h('div', { class: 'result-build' },
    h('div', { class: 'section-title', text: t('result.loom') }),
    h('div', { class: 'chip-row' }, ...run.loom.filter((x): x is string => !!x).map((id) => sigilChip(id, 'mini-sigil', 'div', { ...chip, 'aria-label': sigilName(id) }, run.paths.get(id)))),
    h('div', { class: 'section-title', text: t('result.relics') }),
    run.relics.length
      ? h('div', { class: 'chip-row' }, ...run.relics.map((id) => relicChip(id, 'relic-chip', { ...chip, 'aria-label': relicName(id) }, run.relics)))
      : h('p', { class: 'small muted', text: t('result.noRelics') }),
    h('p', { class: 'small muted result-seed', 'data-seed': run.seed, text: t('result.seed', { n: run.seed }) }),
  );
}

// ------------------------------------------------------------------ choice cards
export class ChoiceScreen implements Screen {
  readonly root: HTMLElement;

  constructor(it: Interactable, run: RunState, pick: (id: string) => void, later: () => void) {
    const relic = it.kind !== 'sigilChoice';
    const category = relic && it.choices.length ? getRelic(it.choices[0]).category : undefined;
    const loom = relic ? null : new OfferLoom(run);
    const cards = it.choices.map((id, i) => {
      const rarity = relic ? getRelic(id).rarity : getSigil(id).rarity;
      const card = h('button', { class: `choice-card ${rarityClass(rarity)}`, type: 'button', 'data-nav': true, 'data-choice': id, 'data-autofocus': i === 0 ? true : undefined },
        ...(relic ? relicOffer(id, run) : sigilOffer(id, run)));
      card.addEventListener('click', () => pick(id));
      for (const on of ['focus', 'pointerenter'] as const) card.addEventListener(on, () => loom?.show(id));
      return card;
    });
    this.root = h('div', { class: 'choice-screen dim' },
      h('h2', { class: 'title-l', text: !relic ? t('choice.sigilTitle') : category === 'cursed' ? t('choice.cursedTitle') : category === 'boss' ? t('choice.bossTitle') : t('choice.relicTitle') }),
      h('div', { class: 'choice-row' }, ...cards),
      loom?.root ?? null,
      navButton(t('common.leaveForLater'), later, 'btn ghost'),
    );
    this.onBack = later;
  }

  onBack: () => void;
}

// ------------------------------------------------------------------ shrine
export class ShrineScreen implements Screen {
  readonly root: HTMLElement;

  constructor(form: ShrineForm, offer: { cost: number; open: boolean }, accept: () => void, decline: () => void) {
    const hpCost = offer.cost;
    this.root = h('div', { class: 'center dim' },
      h('div', { class: 'panel modal', role: 'dialog' },
        h('div', { class: 'row' }, icon('shrine', 'icon lg'), h('h2', { class: 'title-m', text: t(`shrine.${form}.title`) })),
        h('p', { class: 'modal-text', text: t(`shrine.${form}.body`, { hp: hpCost }) }),
        ...(offer.open ? [] : [h('p', { class: 'row event-line shut' }, icon('lock'), t('event.closed.health'))]),
        h('div', { class: 'row end' },
          navButton(t('shrine.decline'), decline, 'btn ghost', { 'data-autofocus': true }),
          // Closed, the offer stays in view with its reason (the button does nothing).
          navButton([icon(offer.open ? 'heart' : 'lock'), t('shrine.accept', { hp: hpCost })], () => { if (offer.open) accept(); }, 'btn danger', { id: 'btn-shrine-accept', 'aria-disabled': offer.open ? undefined : 'true' }),
        ),
      ),
    );
    this.onBack = decline;
  }

  onBack: () => void;
}

/** Pad hint text for the Loom footer ("A select / place · B close"). */
export function loomPadHint(ctx: UiContext): string {
  return ctx.input.lastDevice === 'gamepad' ? t('loom.helpPad', { confirm: padLabel(0), back: padLabel(1) }) : '';
}

function lastBossName(run: RunState): string {
  // The floor's own guardian when no boss was recorded, so the sentence never starts without a name.
  const id = run.bossesDefeated[run.bossesDefeated.length - 1] ?? BIOME_BY_ID.get(run.floorPlan.biomeId)?.bossId;
  const def = id ? ENEMY_BY_ID.get(id) : undefined;
  return def ? contentName(def.id, def.name) : biomeName(run);
}

function biomeName(run: RunState): string {
  const b = BIOME_BY_ID.get(run.floorPlan.biomeId);
  return b ? contentName(b.id, b.name) : run.floorPlan.biomeId;
}
