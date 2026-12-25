import type { LoadSource } from '../save/save';
import { h, navButton, type Screen, type ScreenStack } from './dom';
import { t, type StringKey } from './i18n';

/** Shown before the menu to a player without a save (spec docs/specs/SAFETY_AND_CREDITS.md §1). */
export function needsWarning(source: LoadSource, debug: boolean): boolean {
  return source === 'fresh' && !debug;
}

function warningPanel(...buttons: HTMLElement[]): HTMLElement {
  const part = (key: StringKey) => h('p', { text: t(key) });
  return h('div', { class: 'panel warning-panel', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'warning-title' },
    h('h2', { id: 'warning-title', class: 'title-l', text: t('warning.title') }),
    // The text scrolls in a low window; the answers stay in sight.
    h('div', { class: 'warning-text', 'data-scroll': true }, part('warning.what'), part('warning.signs'), part('warning.before'), part('warning.setting')),
    h('div', { class: 'row end warning-answers' }, ...buttons));
}

/** The first thing a new player sees. `answer` says whether to turn "Reduce flashing" on. */
export function openWarning(stack: ScreenStack, answer: (reduce: boolean) => void): void {
  const done = (reduce: boolean) => { stack.remove(screen); answer(reduce); };
  const screen: Screen = {
    hidesWorld: true,
    // Back is not an answer: the screen stays until one of the two buttons is chosen.
    onBack: () => {},
    root: h('div', { class: 'center warning-screen' }, warningPanel(
      navButton(t('warning.reduce'), () => done(true), 'btn', { id: 'btn-warning-reduce' }),
      navButton(t('warning.continue'), () => done(false), 'btn primary', { id: 'btn-warning-continue', 'data-autofocus': true }))),
  };
  stack.push(screen);
}

/** The same text again, from Settings. */
export function readWarning(stack: ScreenStack): void {
  stack.push({ root: h('div', { class: 'center dim' }, warningPanel(navButton(t('common.close'), () => stack.pop(), 'btn', { 'data-autofocus': true }))) });
}
