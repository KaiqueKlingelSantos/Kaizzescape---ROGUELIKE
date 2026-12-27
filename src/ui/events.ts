import type { ClosedReason, EventQuote, OptionQuote, QuotedCost, QuotedEffect } from '../sim/explore';
import { EVENT_TEXT, type EventText } from '../data/eventText';
import { getTrace, isTrace } from '../data/traces';
import { getSigil } from '../data/sigils';
import { clear, focusFirst, h, navButton, type Screen, type UiSound } from './dom';
import { language, t, type StringKey } from './i18n';
import { icon, sigilIcon } from './icons';
import { echoText } from './traceText';
import { rarityClass, sigilName } from './widgets';

/** Name and sentences of an event in the player's language. */
export function eventText(id: string): EventText {
  return isTrace(id) ? echoText(id) : EVENT_TEXT[language()][id];
}

/** An echo's question (data/traces.ts): two answers that cost and pay nothing. */
export function echoQuote(id: string): EventQuote {
  return { eventId: id, options: getTrace(id).answers!.map((a) => ({ id: a, costs: [], effects: [], needsElement: null, closed: null, picks: [] })) };
}

export interface OptionLines {
  /** What must be paid or held now. */
  costs: string[];
  /** What is received now. */
  gains: string[];
  /** What comes for it later. */
  later: string[];
  closed: string | null;
}

/** The sentences of one option. They come from the rule's own quote, so a price on screen is the price paid. */
export function optionLines(o: OptionQuote, hero: { hp: number; gold: number }): OptionLines {
  const needs = o.needsElement ? [t(`event.needs.${o.needsElement}` as StringKey)] : [];
  return {
    costs: [...needs, ...o.costs.map((c) => costLine(c, hero.hp))],
    gains: o.effects.filter((e) => e.op !== 'nextFight').map(effectLine),
    later: o.effects.filter((e) => e.op === 'nextFight').map(effectLine),
    closed: o.closed && closedLine(o.closed, o, hero.gold),
  };
}

function costLine(c: QuotedCost, hp: number): string {
  if (c.op === 'gold') return t('event.cost.gold', { n: c.amount });
  if (c.op === 'hpShare') return t('event.cost.health', { n: c.amount, from: Math.round(hp), to: Math.round(hp) - c.amount });
  return t('event.cost.sigil');
}

function effectLine(e: QuotedEffect): string {
  switch (e.op) {
    case 'gold': return t('event.gain.gold', { n: e.amount });
    case 'healShare': return t('event.gain.heal', { n: Math.round(e.amount) });
    case 'catalyst': return t('event.gain.catalyst', { n: e.count });
    case 'relicChoice': return t('event.gain.relics', { n: e.count });
    case 'sigilChoice':
      if (e.aboveGiven) return t('event.gain.sigilsAbove', { n: e.count });
      return e.min && e.min !== 'common' ? t('event.gain.sigilsFrom', { n: e.count, rarity: t(`rarity.${e.min}` as StringKey) }) : t('event.gain.sigils', { n: e.count });
    case 'readTheFloor': return t('event.gain.map');
    case 'openGate': return t('event.gain.gate');
    case 'nextFight': return t(e.add === 'wave' ? 'event.later.wave' : 'event.later.elite');
  }
}

function closedLine(reason: ClosedReason, o: OptionQuote, gold: number): string {
  return reason === 'element' ? t(`event.closed.element.${o.needsElement}` as StringKey) : t(`event.closed.${reason}`, { n: gold });
}

/**
 * One event: its name, its two or three sentences and its options, each with what it costs now, what it gives now and
 * what comes later. A closed option stays in view with its reason. Walking away is always free and focused first.
 */
export class EventScreen implements Screen {
  readonly root: HTMLElement;
  private readonly body = h('div', { class: 'event-options' });
  private readonly text: EventText;
  private choosing: OptionQuote | null = null;

  /** `answer` closes the screen and pays: the game is paused meanwhile, so what was open stays open. */
  constructor(
    private readonly quote: EventQuote, private readonly hero: { hp: number; gold: number },
    private readonly answer: (option: string, pick?: string) => void, private readonly leave: () => void, private readonly sound: UiSound,
  ) {
    this.text = eventText(quote.eventId);
    this.root = h('div', { class: 'center dim' },
      h('div', { class: 'panel modal event-panel', role: 'dialog', 'aria-label': this.text.name, 'data-event': quote.eventId },
        h('h2', { class: 'title-l', text: this.text.name }),
        h('p', { class: 'event-text', text: this.text.text }),
        this.body,
      ),
    );
    this.showOptions();
  }

  /** Back from the bag returns to the options; back from the options walks away. */
  onBack = (): void => {
    if (!this.choosing) return this.leave();
    this.choosing = null;
    this.showOptions();
    focusFirst(this.root);
  };

  private showOptions(): void {
    clear(this.body);
    this.body.append(
      ...this.quote.options.map((o) => this.option(o)),
      h('div', { class: 'row end' }, navButton(t('shrine.decline'), this.leave, 'btn ghost', { 'data-autofocus': true, id: 'btn-event-leave' })),
    );
  }

  private option(o: OptionQuote): HTMLElement {
    const lines = optionLines(o, this.hero);
    const line = (cls: string, key: string) => (text: string) => h('span', { class: `event-line ${cls}` }, icon(key), text);
    return navButton([
      h('b', { class: 'event-name', text: this.text.options[o.id] }),
      ...lines.costs.map(line('cost', 'minus')), ...lines.gains.map(line('gain', 'plus')), ...lines.later.map(line('later', 'skull')),
      ...(lines.closed ? [h('span', { class: 'event-line shut' }, icon('lock'), lines.closed)] : []),
    ], () => this.choose(o), `event-option${o.closed ? ' closed' : ''}`, { 'data-option': o.id, 'aria-disabled': o.closed ? 'true' : undefined });
  }

  private choose(o: OptionQuote): void {
    if (o.closed) return this.sound('error');
    if (o.picks.length === 0) return this.answer(o.id);
    this.choosing = o;
    clear(this.body);
    this.body.append(
      h('p', { class: 'small muted', text: t('event.pick') }),
      h('div', { class: 'event-picks' }, ...o.picks.map((id, i) => {
        const s = getSigil(id);
        return navButton([sigilIcon(id, 'icon lg'), h('span', { text: sigilName(id) }), h('span', { class: `small rl-${s.rarity}`, text: t(`rarity.${s.rarity}` as StringKey) })],
          () => this.answer(o.id, id), `event-pick ${rarityClass(s.rarity)}`, { 'data-pick': id, 'data-autofocus': i === 0 ? true : undefined });
      })),
      h('div', { class: 'row end' }, navButton(t('common.back'), this.onBack, 'btn ghost')),
    );
    focusFirst(this.root);
    this.sound('confirm');
  }
}
