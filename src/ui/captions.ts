import { CAPTION_RULES, SOUND_CAPTIONS, type CaptionId } from '../data/soundCaptions';
import { clear, h } from './dom';
import { t, type StringKey } from './i18n';

export interface CaptionLine { id: CaptionId; side: -1 | 0 | 1 }

/** What is written now, apart from the page so that tests can drive it. Times in seconds of one clock. */
export class CaptionFeed {
  private readonly kept: Array<CaptionLine & { until: number }> = [];
  private readonly last = new Map<CaptionId, number>();
  /** Goes up whenever the lines change. */
  changes = 0;

  say(id: CaptionId, pan: number, now: number): void {
    if (now - (this.last.get(id) ?? -Infinity) < SOUND_CAPTIONS[id].gap) return;
    this.last.set(id, now);
    this.kept.push({ id, side: Math.abs(pan) < CAPTION_RULES.side ? 0 : pan < 0 ? -1 : 1, until: now + CAPTION_RULES.stays });
    if (this.kept.length > CAPTION_RULES.most) this.kept.shift();
    this.changes++;
  }

  expire(now: number): void {
    while (this.kept.length > 0 && this.kept[0].until <= now) { this.kept.shift(); this.changes++; }
  }

  lines(now: number): CaptionLine[] {
    this.expire(now);
    return this.kept.map(({ id, side }) => ({ id, side }));
  }

  clear(): void {
    this.kept.length = 0;
    this.last.clear();
    this.changes++;
  }
}

/** The lines on the screen. The sign at a line's end points to the side the sound comes from. */
export class Captions {
  readonly root = h('div', { class: 'captions' });
  private readonly feed = new CaptionFeed();
  private now = 0;
  private drawn = 0;

  say(id: CaptionId, pan: number): void {
    this.feed.say(id, pan, this.now);
  }

  clear(): void {
    this.feed.clear();
  }

  update(dt: number): void {
    this.now += dt;
    this.feed.expire(this.now);
    if (this.feed.changes === this.drawn) return;
    this.drawn = this.feed.changes;
    clear(this.root);
    for (const { id, side } of this.feed.lines(this.now)) {
      const words = t(`caption.${id}` as StringKey);
      this.root.append(h('div', { class: 'caption', text: side < 0 ? `‹ ${words}` : side > 0 ? `${words} ›` : words }));
    }
  }
}
