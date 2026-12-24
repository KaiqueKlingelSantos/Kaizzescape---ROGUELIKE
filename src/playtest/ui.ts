import type { Profile } from '../save/save';
import { confirmDialog, h, navButton, type Screen, type ScreenStack } from '../ui/dom';
import { language, t } from '../ui/i18n';
import { download } from './browser';
import type { Playtest } from './playtest';
import { GROUP_CODES, type GroupCode, type Phase } from './schema';
import { ORGANIZER, PLAYTEST_EN, PLAYTEST_PT } from './text';

/**
 * What the player sees of the playtest, in the game's own widgets: consent screen, "recording" badge, settings rows.
 * Its texts stay out of the i18n tables so a normal build, which drops this folder, holds no trace of the recorder.
 */
type TextKey = keyof typeof PLAYTEST_EN;

function tx(key: TextKey, vars: Record<string, string> = {}): string {
  const all: Record<string, string> = { name: ORGANIZER.name, contact: ORGANIZER.contact, days: String(ORGANIZER.retentionDays), ...vars };
  return (language() === 'pt' ? PLAYTEST_PT : PLAYTEST_EN)[key].replace(/\{(\w+)\}/g, (m, k: string) => all[k] ?? m);
}

export interface PlaytestUi {
  playtest: Playtest;
  stack: ScreenStack;
  /** Read at the time of use: a reset replaces the profile. */
  profile(): Profile;
  toast(text: string, warn: boolean): void;
  /** Another person at the same computer: wipes the game progress and asks that person. */
  newParticipant(): void;
}

/** Shown once, over the main menu. Nothing is recorded before an answer, and focus opens on "no". */
export function openConsent(ui: PlaytestUi, group: GroupCode | null, answered: () => void = () => {}): void {
  const answer = (yes: boolean) => {
    ui.stack.remove(screen);
    if (yes) ui.playtest.grant(ui.profile(), group); else ui.playtest.decline();
    answered();
  };
  const part = (key: TextKey) => h('p', { text: tx(key), style: { margin: '0', lineHeight: '1.45' } });
  const screen: Screen = {
    // Back is not an answer: the screen stays until one of the two buttons is chosen.
    onBack: () => {},
    root: h('div', { class: 'modal-backdrop' },
      h('div', { class: 'panel', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'playtest-title', style: { width: 'min(46rem, 94vw)', maxHeight: '94vh', display: 'flex', flexDirection: 'column', gap: '0.75rem' } },
        h('h2', { id: 'playtest-title', class: 'title-l', text: tx('playtest.title') }),
        // The text scrolls in a low window; the two answers stay in sight.
        h('div', { 'data-scroll': true, tabindex: 0, style: { minHeight: '0', overflowY: 'auto', display: 'grid', gap: '0.75rem' } },
          part('playtest.intro'), part('playtest.records'), part('playtest.never'), part('playtest.where'), part('playtest.rights')),
        h('div', { class: 'row end', style: { flexWrap: 'wrap' } },
          navButton(tx('playtest.decline'), () => answer(false), 'btn', { 'data-autofocus': true, id: 'playtest-no' }),
          navButton(tx('playtest.accept'), () => answer(true), 'btn', { id: 'playtest-yes' })))),
  };
  ui.stack.push(screen);
}

/** Tells the player that recording is on (or has failed) on every screen except the fight itself. */
export class RecordingBadge {
  readonly root = h('div', { class: 'playtest-badge', role: 'status', hidden: true, style: {
    position: 'fixed', top: '0.75rem', left: '50%', transform: 'translateX(-50%)', zIndex: '60', pointerEvents: 'none', padding: '0.3rem 0.8rem', borderRadius: '6px',
    background: '#13121bf2', border: '1px solid #a3acc6', color: '#ecf0fa', fontSize: '0.85rem',
  } });

  update(p: Playtest, phase: Phase): void {
    const key: TextKey | null = p.problem ? 'playtest.problem' : p.recording ? 'playtest.recording' : null;
    this.root.hidden = key === null || phase === 'play';
    const text = key ? `${p.problem ? '⚠' : '●'} ${tx(key)}` : '';
    if (this.root.textContent !== text) this.root.textContent = text;
  }
}

/** Rows for Settings → Gameplay. `refresh` draws the tab again, keeping focus on the control with that id. */
export function playtestRows(ui: PlaytestUi, refresh: (focusId?: string) => void): HTMLElement[] {
  const p = ui.playtest;
  const on = p.consent === 'granted';
  const row = (label: string, ...controls: HTMLElement[]) => h('div', { class: 'setting' }, h('label', { text: label }), h('div', { class: 'stepper' }, ...controls));
  const toggle = navButton(t(on ? 'common.on' : 'common.off'), () => {
    if (on) { p.turnOff(); ui.toast(tx('playtest.turnedOff'), false); refresh('playtest-toggle'); return; }
    // Turning it on is consent again, so the whole text is shown again.
    openConsent(ui, p.group, () => refresh('playtest-toggle'));
  }, `btn${on ? ' primary' : ''}`, { id: 'playtest-toggle', 'aria-pressed': String(on), style: 'min-width:8rem' });
  const file = p.exportFile();
  // Without an organizer the consent text would have holes: there is nothing to turn on.
  if (!p.canAsk && !on && !file) return [];
  const rows = [h('div', { class: 'thread' })];
  if (p.canAsk || on) rows.push(row(tx('playtest.setting'), toggle));
  if (on) {
    const groups: Array<GroupCode | null> = [null, ...GROUP_CODES];
    const next = groups[(groups.indexOf(p.group) + 1) % groups.length];
    rows.push(row(tx('playtest.group'), navButton(p.group ?? '—', () => { p.setGroup(next); refresh('playtest-group'); }, 'btn', { id: 'playtest-group', style: 'min-width:8rem' })));
  }
  if (file) {
    rows.push(h('div', { class: 'row', style: { flexWrap: 'wrap', gap: '0.5rem', marginTop: '0.75rem' } },
      navButton(tx('playtest.view'), () => openRecords(ui), 'btn', { id: 'playtest-view' }),
      navButton(tx('playtest.export'), () => {
        const f = p.exportFile();
        if (!f) { ui.toast(tx('playtest.exportEmpty'), true); return; }
        download(f.name, f.text);
        ui.toast(tx('playtest.exported', { name: f.name }), false);
      }, 'btn', { id: 'playtest-export' }),
      navButton(tx('playtest.erase'), () => confirmDialog(ui.stack, tx('playtest.eraseConfirm'), tx('playtest.erase'), t('common.back'), () => {
        p.erase(on ? ui.profile() : undefined);
        ui.toast(tx('playtest.erased'), false);
        refresh('playtest-toggle');
      }), 'btn danger', { id: 'playtest-erase' })));
  }
  if (on) {
    rows.push(h('div', { class: 'row', style: { flexWrap: 'wrap', gap: '0.5rem', marginTop: '0.75rem', alignItems: 'center' } },
      h('span', { class: 'small muted', text: p.participant ? tx('playtest.id', { id: p.participant.slice(0, 8) }) : '' }),
      navButton(tx('playtest.newParticipant'), () => confirmDialog(ui.stack, tx('playtest.newParticipantConfirm'), tx('playtest.newParticipant'), t('common.back'), () => ui.newParticipant()), 'btn danger', { id: 'playtest-new' })));
  }
  return rows;
}

/** The exported text itself, so a person can read what they are about to hand over. */
function openRecords(ui: PlaytestUi): void {
  const close = navButton(t('common.close'), () => ui.stack.pop(), 'btn', { 'data-autofocus': true });
  ui.stack.push({ root: h('div', { class: 'modal-backdrop' },
    h('div', { class: 'panel', role: 'dialog', 'aria-modal': 'true', style: { width: 'min(60rem, 94vw)', display: 'grid', gap: '0.75rem' } },
      h('h2', { class: 'title-l', text: tx('playtest.view') }),
      h('pre', { tabindex: 0, text: ui.playtest.exportFile()?.text ?? tx('playtest.exportEmpty'), style: { margin: '0', maxHeight: '60vh', overflow: 'auto', fontSize: '0.8rem' } }),
      h('div', { class: 'row end' }, close))) });
}
