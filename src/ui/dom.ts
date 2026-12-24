import type { UiNav } from '../input/input';
import { UI_TOKENS } from '../data/artDirection';

/**
 * Minimal DOM toolkit for the game UI: element builder, a screen stack with transitions, spatial
 * focus navigation (keyboard arrows / d-pad / stick) and focus-driven tooltips (never hover-only).
 */
type Child = Node | string | number | null | undefined | false;
type Attrs = Record<string, unknown>;

export function h<K extends keyof HTMLElementTagNameMap>(tag: K, attrs?: Attrs | null, ...children: Child[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  if (attrs) {
    for (const [k, v] of Object.entries(attrs)) {
      if (v === undefined || v === null || v === false) continue;
      if (k === 'class') el.className = String(v);
      else if (k === 'text') el.textContent = String(v);
      else if (k === 'style' && typeof v === 'object') {
        // Custom properties are not fields of the style object: they need setProperty.
        for (const [name, value] of Object.entries(v as Record<string, string>)) {
          if (name.startsWith('--')) el.style.setProperty(name, value);
          else (el.style as unknown as Record<string, string>)[name] = value;
        }
      }
      else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v as EventListener);
      else if (v === true) el.setAttribute(k, '');
      else el.setAttribute(k, String(v));
    }
  }
  for (const c of children) {
    if (c === null || c === undefined || c === false) continue;
    el.append(typeof c === 'number' ? String(c) : c);
  }
  return el;
}

export function clear(el: HTMLElement): void {
  while (el.firstChild) el.removeChild(el.firstChild);
}

/** A focusable control participating in spatial navigation. */
export function navButton(label: Child | Child[], onClick: () => void, cls = 'btn', attrs: Attrs = {}): HTMLButtonElement {
  const b = h('button', { class: cls, type: 'button', 'data-nav': true, ...attrs }, ...(Array.isArray(label) ? label : [label]));
  b.addEventListener('click', (e) => {
    e.stopPropagation();
    if (b.disabled) return;
    onClick();
  });
  return b;
}

// ------------------------------------------------------------------ tooltips
type TipSource = () => HTMLElement | string;
const tips = new WeakMap<Element, TipSource>();
let tipEl: HTMLElement | null = null;
let tipOwner: Element | null = null;
/** True while a screen focuses an element by itself (on open, or when a screen above closes). */
let quietFocus = false;

/**
 * Focuses an element without opening its tooltip (ART_BIBLE §10.1): tooltips open on navigation, never when a
 * screen focuses its own first element, so a tooltip never covers a screen title on open.
 */
export function focusQuietly(el: HTMLElement): void {
  quietFocus = true;
  try { el.focus({ preventScroll: true }); } finally { quietFocus = false; }
}

export function setTip(el: HTMLElement, source: TipSource): void {
  tips.set(el, source);
  el.addEventListener('focus', () => { if (!quietFocus) showTip(el); });
  el.addEventListener('blur', () => hideTip(el));
  el.addEventListener('mouseenter', () => {
    // Hovering focuses (hover and focus are one state), so the tooltip also works with a mouse.
    if (document.activeElement !== el && el.matches('[data-nav]')) el.focus({ preventScroll: true });
    else showTip(el);
  });
  el.addEventListener('mouseleave', () => hideTip(el));
}

function showTip(el: HTMLElement): void {
  const src = tips.get(el);
  if (!src) return;
  if (!tipEl) {
    tipEl = h('div', { class: 'tooltip', role: 'tooltip' });
    document.getElementById('ui')?.appendChild(tipEl);
  }
  clear(tipEl);
  const content = src();
  tipEl.append(typeof content === 'string' ? h('p', { text: content }) : content);
  tipEl.classList.add('show');
  tipOwner = el;
  const r = el.getBoundingClientRect();
  const tr = tipEl.getBoundingClientRect();
  const margin = 10;
  let x = r.left + r.width / 2 - tr.width / 2;
  // A Loom peg asks for its tooltip underneath, so the threads above it stay in view.
  const below = r.bottom + margin * 3;
  let y = el.dataset.tip === 'below' && below + tr.height + margin < window.innerHeight ? below : r.top - tr.height - margin;
  if (y < margin) y = r.bottom + margin;
  x = Math.max(margin, Math.min(window.innerWidth - tr.width - margin, x));
  y = Math.max(margin, Math.min(window.innerHeight - tr.height - margin, y));
  tipEl.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
}

function hideTip(el: Element): void {
  if (tipOwner !== el || !tipEl) return;
  tipEl.classList.remove('show');
  tipOwner = null;
}

export function hideAllTips(): void {
  if (tipEl) tipEl.classList.remove('show');
  tipOwner = null;
}

// ------------------------------------------------------------------ spatial navigation
function navigables(root: HTMLElement): HTMLElement[] {
  return Array.from(root.querySelectorAll<HTMLElement>('[data-nav]')).filter((el) => {
    if ((el as HTMLButtonElement).disabled && !el.hasAttribute('data-nav-disabled-ok')) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  });
}

/** Moves focus to the nearest navigable element in the given direction (inside root). */
export function moveFocus(root: HTMLElement, dir: 'up' | 'down' | 'left' | 'right'): boolean {
  const items = navigables(root);
  if (items.length === 0) return false;
  const active = document.activeElement as HTMLElement | null;
  if (!active || !root.contains(active) || !items.includes(active)) {
    items[0].focus({ preventScroll: false });
    return true;
  }
  const a = active.getBoundingClientRect();
  const ax = a.left + a.width / 2;
  const ay = a.top + a.height / 2;
  let best: HTMLElement | null = null;
  let bestScore = Infinity;
  for (const el of items) {
    if (el === active) continue;
    const r = el.getBoundingClientRect();
    const bx = r.left + r.width / 2;
    const by = r.top + r.height / 2;
    const dx = bx - ax;
    const dy = by - ay;
    let main: number;
    let cross: number;
    if (dir === 'left') { main = -dx; cross = Math.abs(dy); }
    else if (dir === 'right') { main = dx; cross = Math.abs(dy); }
    else if (dir === 'up') { main = -dy; cross = Math.abs(dx); }
    else { main = dy; cross = Math.abs(dx); }
    if (main <= 2) continue;
    const score = main + cross * 2.2;
    if (score < bestScore) { bestScore = score; best = el; }
  }
  if (best) {
    best.focus({ preventScroll: false });
    best.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    return true;
  }
  return false;
}

export function focusFirst(root: HTMLElement, selector = '[data-autofocus]'): void {
  const preferred = root.querySelector<HTMLElement>(selector);
  const target = preferred && !(preferred as HTMLButtonElement).disabled ? preferred : navigables(root)[0];
  if (target) focusQuietly(target);
}

// ------------------------------------------------------------------ screens
export interface Screen {
  readonly root: HTMLElement;
  /** Gameplay simulation keeps running under this screen (e.g. none of the current screens). */
  readonly passThrough?: boolean;
  /** The screen covers the world: its last frame stays on the canvas and nothing is drawn behind (long reads). */
  readonly hidesWorld?: boolean;
  onShow?(): void;
  onHide?(): void;
  /** Return true when the screen consumed the navigation event. */
  onNav?(nav: UiNav): boolean;
  /** Back / cancel. Default behaviour pops the screen. */
  onBack?(): void;
  update?(dt: number): void;
}

export type UiSound = (kind: 'hover' | 'confirm' | 'back' | 'error' | 'open') => void;

export class ScreenStack {
  private readonly stack: Screen[] = [];
  private lastFocus = new WeakMap<Screen, HTMLElement>();

  constructor(private readonly host: HTMLElement, private readonly sound: UiSound) {
    host.addEventListener('focusin', (e) => {
      const target = e.target as HTMLElement;
      if (target.matches('[data-nav]') && this.top && this.top.root.contains(target)) this.sound('hover');
    });
  }

  get top(): Screen | null {
    return this.stack[this.stack.length - 1] ?? null;
  }

  get size(): number {
    return this.stack.length;
  }

  has(screen: Screen): boolean {
    return this.stack.includes(screen);
  }

  push(screen: Screen): void {
    const prev = this.top;
    if (prev) {
      const f = document.activeElement as HTMLElement | null;
      if (f && prev.root.contains(f)) this.lastFocus.set(prev, f);
      prev.root.classList.add('covered');
      // Full-screen screens hide what is under them; dimmed overlays keep it visible behind the dim.
      prev.root.classList.toggle('under-full', !screen.root.classList.contains('dim'));
      // Only the top screen is interactive: covered screens can't be clicked, focused or read by AT.
      prev.root.inert = true;
    }
    this.stack.push(screen);
    screen.root.classList.add('screen');
    screen.root.classList.remove('leaving', 'covered');
    screen.root.inert = false;
    this.host.appendChild(screen.root);
    // Next frame: start the enter transition (fade + slide).
    requestAnimationFrame(() => screen.root.classList.add('shown'));
    hideAllTips();
    focusFirst(screen.root);
    screen.onShow?.();
  }

  pop(): Screen | null {
    const screen = this.stack.pop() ?? null;
    if (!screen) return null;
    hideAllTips();
    screen.onHide?.();
    screen.root.classList.remove('shown');
    screen.root.classList.add('leaving');
    // A screen fading out must not take clicks or focus during its exit transition.
    screen.root.inert = true;
    const el = screen.root;
    window.setTimeout(() => { if (!this.stack.includes(screen)) el.remove(); }, UI_TOKENS.motionMs.normal);
    const top = this.top;
    if (top) {
      top.root.classList.remove('covered', 'under-full');
      top.root.inert = false;
      const f = this.lastFocus.get(top);
      if (f && top.root.contains(f)) focusQuietly(f);
      else focusFirst(top.root);
    }
    return screen;
  }

  /** Pops screens until `screen` is removed (no-op if absent). */
  remove(screen: Screen): void {
    if (!this.stack.includes(screen)) return;
    while (this.stack.includes(screen)) this.pop();
  }

  replace(screen: Screen): void {
    this.clear();
    this.push(screen);
  }

  clear(): void {
    while (this.stack.length) this.pop();
  }

  /**
   * Scrolls the top screen's detail region (the element marked `data-scroll`) by a signed fraction of its
   * visible height. Keyboard (PageUp/PageDown) and gamepad (right stick) reach text that has no focusable
   * control, such as a hero's trait when the panel overflows at UI scale 150%.
   */
  scroll(fraction: number): void {
    const region = this.top?.root.querySelector<HTMLElement>('[data-scroll]');
    if (region && region.scrollHeight > region.clientHeight) region.scrollTop += fraction * region.clientHeight;
  }

  nav(n: UiNav): void {
    const top = this.top;
    if (!top) return;
    if (top.onNav?.(n)) return;
    if (n === 'back') {
      this.sound('back');
      if (top.onBack) top.onBack();
      else this.pop();
      return;
    }
    if (n === 'confirm') {
      const f = document.activeElement as HTMLElement | null;
      if (f && top.root.contains(f) && f.matches('[data-nav]')) {
        f.click();
      } else focusFirst(top.root);
      return;
    }
    if (n === 'up' || n === 'down' || n === 'left' || n === 'right') moveFocus(top.root, n);
  }

  update(dt: number): void {
    for (const s of this.stack) s.update?.(dt);
  }
}

/** Modal yes/no confirmation built from the shared widgets. */
export function confirmDialog(stack: ScreenStack, message: string, yes: string, no: string, onYes: () => void): void {
  const root = h('div', { class: 'modal-backdrop' });
  const screen: Screen = { root };
  root.append(
    h('div', { class: 'panel modal', role: 'dialog', 'aria-modal': 'true' },
      h('p', { class: 'modal-text', text: message }),
      h('div', { class: 'row end' },
        navButton(no, () => stack.pop(), 'btn ghost', { 'data-autofocus': true }),
        navButton(yes, () => { stack.pop(); onYes(); }, 'btn danger'),
      ),
    ),
  );
  stack.push(screen);
}
