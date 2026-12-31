import type { IsoCamera } from '../render/isoCamera';

/**
 * Pooled DOM damage numbers projected from world space. Hits on the same target within 0.1 s merge,
 * the on-screen count is capped, crits and reactions get distinct styles, and the whole layer can be
 * disabled in settings. Elements are created once and recycled (no per-hit allocation of nodes).
 */
interface Num {
  el: HTMLDivElement;
  x: number;
  y: number;
  h: number;
  life: number;
  vx: number;
  value: number;
  targetId: number;
  age: number;
  active: boolean;
  /** A name's size on the screen, measured once; 0 for a number, which is small and passes over anything. */
  w: number;
  tall: number;
}

/** Where the hero stands on the screen, in pixels. */
export interface HeroOnScreen {
  x: number;
  top: number;
  bottom: number;
  halfWidth: number;
}

/** The hero's height in meters and half width as a share of it, for the space a name must leave free. */
const HERO_HEIGHT = 2.1, HERO_HALF = 0.3;
const NAME_GAP = 4;

/** The height at which a name of w × h pixels centered at (x, y) shows: its own, or just over the head when it would cover the hero. */
export function clearOfHero(x: number, y: number, w: number, h: number, hero: HeroOnScreen): number {
  const over = Math.abs(x - hero.x) < hero.halfWidth + w / 2 && y - h / 2 < hero.bottom && y + h / 2 > hero.top - NAME_GAP;
  return over ? hero.top - NAME_GAP - h / 2 : y;
}

const CAP = 40;
const LIFE = 0.85;

export class DamageNumbers {
  private readonly pool: Num[] = [];
  private readonly pos = { x: 0, y: 0 };
  private readonly hero: HeroOnScreen = { x: 0, top: 0, bottom: 0, halfWidth: 0 };
  enabled = true;

  constructor(layer: HTMLElement) {
    for (let i = 0; i < CAP; i++) {
      const el = document.createElement('div');
      el.className = 'dmg';
      el.style.display = 'none';
      layer.appendChild(el);
      this.pool.push({ el, x: 0, y: 0, h: 0, life: 0, vx: 0, value: 0, targetId: 0, age: 0, active: false, w: 0, tall: 0 });
    }
  }

  spawn(x: number, y: number, amount: number, opts: { crit?: boolean; color?: string; targetId?: number; toPlayer?: boolean; text?: string; big?: boolean; dot?: boolean; lift?: number }): void {
    if (!this.enabled && !opts.text) return;
    if (opts.targetId && !opts.text) {
      const merge = this.pool.find((n) => n.active && n.targetId === opts.targetId && n.age < 0.1 && !opts.crit);
      if (merge) {
        merge.value += amount;
        merge.el.textContent = String(Math.round(merge.value));
        return;
      }
    }
    let n = this.pool.find((p) => !p.active);
    if (!n) n = this.pool.reduce((a, b) => (a.life < b.life ? a : b));
    n.active = true;
    n.x = x + (Math.random() - 0.5) * 0.4;
    n.y = y + (Math.random() - 0.5) * 0.4;
    n.h = 1.6 + (opts.lift ?? 0);
    n.life = opts.text ? 1.2 : LIFE;
    n.age = 0;
    n.vx = (Math.random() - 0.5) * 30;
    n.value = amount;
    n.targetId = opts.targetId ?? 0;
    n.el.textContent = opts.text ?? String(Math.max(1, Math.round(amount)));
    n.el.className = `dmg${opts.crit ? ' crit' : ''}${opts.toPlayer ? ' hurt' : ''}${opts.text ? ' label' : ''}${opts.big ? ' big' : ''}${opts.dot ? ' dot' : ''}`;
    n.el.style.color = opts.color ?? '';
    n.el.style.display = 'block';
    n.w = opts.text ? n.el.offsetWidth : 0;
    n.tall = opts.text ? n.el.offsetHeight : 0;
  }

  /** `hero`: where the hero stands in the world, or null when there is none to keep in sight. */
  update(dt: number, cam: IsoCamera, width: number, height: number, hero: { x: number; y: number } | null = null): void {
    const at = this.hero;
    at.halfWidth = 0;
    if (hero && cam.toScreen(hero.x, hero.y, 0, width, height, this.pos)) {
      at.x = this.pos.x;
      at.bottom = this.pos.y;
      if (cam.toScreen(hero.x, hero.y, HERO_HEIGHT, width, height, this.pos)) {
        at.top = this.pos.y;
        at.halfWidth = (at.bottom - at.top) * HERO_HALF;
      }
    }
    for (const n of this.pool) {
      if (!n.active) continue;
      n.life -= dt;
      n.age += dt;
      if (n.life <= 0) {
        n.active = false;
        n.el.style.display = 'none';
        continue;
      }
      n.h += dt * 1.6;
      if (!cam.toScreen(n.x, n.y, n.h, width, height, this.pos)) {
        n.el.style.display = 'none';
        continue;
      }
      n.el.style.display = 'block';
      const total = n.el.classList.contains('label') ? 1.2 : LIFE;
      const k = n.life / total;
      const pop = n.age < 0.08 ? 1.35 - n.age * 4 : 1;
      const px = this.pos.x + n.vx * n.age, py = n.w > 0 && at.halfWidth > 0 ? clearOfHero(px, this.pos.y, n.w, n.tall, at) : this.pos.y;
      n.el.style.transform = `translate(${px.toFixed(1)}px, ${py.toFixed(1)}px) translate(-50%, -50%) scale(${pop.toFixed(2)})`;
      n.el.style.opacity = String(Math.min(1, k * 2.5));
    }
  }

  clear(): void {
    for (const n of this.pool) {
      n.active = false;
      n.el.style.display = 'none';
    }
  }
}
