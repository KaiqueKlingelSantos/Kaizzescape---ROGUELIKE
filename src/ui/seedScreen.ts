import type { Profile } from '../save/save';
import { lastSeeds, parseSeed, SEED_DIGITS } from '../meta/seeds';
import { h, navButton, type Screen } from './dom';
import { seamTargetName } from './hearthText';
import { t } from './i18n';
import { icon } from './icons';

/**
 * Typing a seed (docs/specs/HUB_AND_PROGRESSION.md §6b): the keyboard types and pastes, and ten buttons serve the mouse,
 * a finger and the pad. It says before anything starts that the run pays nothing.
 */
export class SeedScreen implements Screen {
  readonly root: HTMLElement;
  private digits = '';
  private readonly shown = h('output', { class: 'seed-value', id: 'seed-value', 'aria-live': 'polite' });
  private readonly why = h('p', { class: 'small seed-why', id: 'seed-why' });
  private readonly go: HTMLButtonElement;

  constructor(p: Profile, target: string, start: (seed: number) => void, private readonly leave: () => void, private readonly refuse: () => void) {
    const key = (n: number) => navButton(String(n), () => this.type(String(n)), 'btn seed-key', { 'data-digit': n, 'data-autofocus': n === 1 ? true : undefined });
    const last = lastSeeds(p, target);
    this.go = navButton(t('seed.start'), () => {
      const seed = parseSeed(this.digits);
      if (seed === null) this.refuse();
      else start(seed);
    }, 'btn primary big', { id: 'btn-seed-start', 'aria-describedby': 'seed-why' });
    this.root = h('div', { class: 'center dim' },
      h('div', { class: 'panel modal seed-modal', role: 'dialog', 'aria-label': t('seed.title') },
        h('h2', { class: 'title-m', text: `${t('seed.title')} · ${seamTargetName(target)}` }),
        h('p', { class: 'modal-text', text: t('seed.body') }),
        h('p', { class: 'row seed-unpaid' }, icon('echoes'), t('seed.unpaid')),
        this.shown,
        this.why,
        h('div', { class: 'seed-keys' }, ...[1, 2, 3, 4, 5, 6, 7, 8, 9].map(key),
          navButton(t('seed.clear'), () => this.set(''), 'btn seed-key ghost', { id: 'btn-seed-clear' }), key(0),
          navButton(t('seed.erase'), () => this.set(this.digits.slice(0, -1)), 'btn seed-key ghost', { id: 'btn-seed-erase' })),
        last.length ? h('div', { class: 'seed-last' }, h('div', { class: 'section-title', text: t('seed.last') }),
          h('div', { class: 'row wrap' }, ...last.map((n) => navButton(String(n), () => { this.set(String(n)); this.go.focus(); }, 'btn seed-again', { 'data-seed': n })))) : null,
        h('div', { class: 'row end' }, navButton(t('common.back'), leave, 'btn ghost'), this.go),
      ),
    );
    this.set('');
  }

  onShow(): void {
    window.addEventListener('keydown', this.onKey);
    window.addEventListener('paste', this.onPaste);
  }

  onHide(): void {
    window.removeEventListener('keydown', this.onKey);
    window.removeEventListener('paste', this.onPaste);
  }

  onBack(): void {
    this.leave();
  }

  private type(digit: string): void {
    if (this.digits.length >= SEED_DIGITS) this.refuse();
    else this.set(this.digits + digit);
  }

  private set(digits: string): void {
    this.digits = digits;
    const ready = parseSeed(digits) !== null;
    this.shown.textContent = digits || '–';
    this.shown.classList.toggle('empty', !digits);
    this.why.textContent = ready ? t('seed.ready') : t(digits ? 'seed.tooBig' : 'seed.empty');
    this.why.classList.toggle('warn', !ready && digits !== '');
    if (ready) this.go.removeAttribute('aria-disabled');
    else this.go.setAttribute('aria-disabled', 'true');
  }

  private readonly onKey = (e: KeyboardEvent): void => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (/^\d$/.test(e.key)) {
      this.type(e.key);
      this.go.focus(); // so that Enter starts what was just typed
    } else if (e.key === 'Backspace') {
      e.preventDefault();
      this.set(this.digits.slice(0, -1));
    }
  };

  private readonly onPaste = (e: ClipboardEvent): void => {
    const seed = parseSeed(e.clipboardData?.getData('text') ?? '');
    if (seed === null) { this.refuse(); return; }
    this.set(String(seed));
    this.go.focus();
  };
}
