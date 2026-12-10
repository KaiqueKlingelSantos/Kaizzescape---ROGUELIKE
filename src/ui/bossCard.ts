import { FEEDBACK } from '../data/artDirection';
import { h } from './dom';

/** What the card is showing: the boss intro, or a phase change. */
export type BossCardKind = 'intro' | 'phase';

/** Roman numeral for a boss phase (1–3; other values fall back to digits). */
export function phaseNumeral(n: number): string {
  return ['I', 'II', 'III'][n - 1] ?? String(n);
}

/**
 * Timing of the boss title card (art bible §8.2), kept apart from the DOM so tests can drive it.
 * The card is cosmetic: the simulation and the player's control never stop while it shows.
 */
export class BossCardState {
  kind: BossCardKind | null = null;
  /** Seconds since the card appeared. */
  t = 0;
  private hold = 0;

  show(kind: BossCardKind): void {
    this.kind = kind;
    this.t = 0;
    this.hold = kind === 'intro' ? FEEDBACK.bossCard.introHold : FEEDBACK.bossCard.phaseHold;
  }

  /** Ends the card at once (any action press). */
  skip(): void {
    this.kind = null;
  }

  /** Total visible time of the current card, fade-out included. */
  total(): number {
    return this.hold + FEEDBACK.bossCard.fadeOut;
  }

  /** Advances the card and returns its opacity (0 when hidden). */
  update(dt: number): number {
    if (!this.kind) return 0;
    this.t += dt;
    const total = this.total();
    if (this.t >= total) {
      this.kind = null;
      return 0;
    }
    return Math.max(0, Math.min(1, this.t / FEEDBACK.bossCard.fadeIn, (total - this.t) / FEEDBACK.bossCard.fadeOut));
  }
}

/**
 * The boss title card: letterbox bars, the boss name, its epithet (the part of the name after the comma) and,
 * for a phase change, the phase line. Drawn under the HUD widgets, so the bars never hide health, mana or the Loom.
 */
export class BossCard {
  readonly root = h('div', { class: 'boss-card' });
  readonly state = new BossCardState();
  private readonly name = h('div', { class: 'boss-card-name' });
  private readonly epithet = h('div', { class: 'boss-card-epithet' });
  private readonly line = h('div', { class: 'boss-card-line' });
  private lastOpacity = -1;

  constructor() {
    const bar = FEEDBACK.bossCard.bars * 100;
    this.root.append(
      h('div', { class: 'boss-card-bar top', style: { height: `${bar}vh` } }),
      h('div', { class: 'boss-card-bar bottom', style: { height: `${bar}vh` } }),
      h('div', { class: 'boss-card-title' }, this.name, h('div', { class: 'boss-card-rule' }), this.epithet, this.line),
    );
  }

  /** Shows the intro card for a boss named "Name, the Epithet". */
  intro(fullName: string): void {
    const comma = fullName.indexOf(',');
    this.name.textContent = comma >= 0 ? fullName.slice(0, comma).trim() : fullName;
    this.epithet.textContent = comma >= 0 ? fullName.slice(comma + 1).trim() : '';
    this.line.textContent = '';
    this.state.show('intro');
    this.root.dataset.kind = 'intro';
  }

  /** Shows the phase card: the boss's short name, what changed, and the phase line ("Phase III"). */
  phase(name: string, subtitle: string, line: string): void {
    this.name.textContent = name;
    this.epithet.textContent = subtitle;
    this.line.textContent = line;
    this.state.show('phase');
    this.root.dataset.kind = 'phase';
  }

  skip(): void {
    this.state.skip();
    this.apply(0);
  }

  /** True while a card is showing (the app routes the first action press to `skip`). */
  get showing(): boolean {
    return this.state.kind !== null;
  }

  update(dt: number): void {
    this.apply(this.state.update(dt));
  }

  private apply(opacity: number): void {
    const o = Math.round(opacity * 100) / 100;
    if (o === this.lastOpacity) return;
    this.lastOpacity = o;
    this.root.style.opacity = String(o);
    this.root.style.setProperty('--card-in', String(o));
    this.root.classList.toggle('visible', o > 0);
  }
}
