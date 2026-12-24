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
}

const CAP = 40;
const LIFE = 0.85;

export class DamageNumbers {
  private readonly pool: Num[] = [];
  private readonly pos = { x: 0, y: 0 };
  enabled = true;

  constructor(layer: HTMLElement) {
    for (let i = 0; i < CAP; i++) {
      const el = document.createElement('div');
      el.className = 'dmg';
      el.style.display = 'none';
      layer.appendChild(el);
      this.pool.push({ el, x: 0, y: 0, h: 0, life: 0, vx: 0, value: 0, targetId: 0, age: 0, active: false });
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
  }

  update(dt: number, cam: IsoCamera, width: number, height: number): void {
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
      n.el.style.transform = `translate(${(this.pos.x + n.vx * n.age).toFixed(1)}px, ${this.pos.y.toFixed(1)}px) translate(-50%, -50%) scale(${pop.toFixed(2)})`;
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
