/// <reference types="node" />
import { readdirSync, readFileSync } from 'node:fs';
import { LETTER_SHAPES } from '../src/ui/letters';
import { describe, expect, it } from 'vitest';
import { FLASH_LIMITS, UI_TOKENS } from '../src/data/artDirection';
import { HERO_ASSETS } from '../src/data/heroAssets';
import { setLanguage, t } from '../src/ui/i18n';
import { uiRootPx } from '../src/ui/scale';

// ART_BIBLE §10.1: the UI system. These tests read styles.css and the UI modules the way a reviewer would.
const css = readFileSync(new URL('../src/ui/styles.css', import.meta.url), 'utf8');
const uiDir = new URL('../src/ui/', import.meta.url);
const uiTs = readdirSync(uiDir).filter((f) => f.endsWith('.ts')).map((f) => ({ f, src: readFileSync(new URL(f, uiDir), 'utf8') }));
const cssVar = (name: string): string => {
  const m = css.match(new RegExp(`--${name}:\\s*([^;]+);`));
  if (!m) throw new Error(`missing --${name}`);
  return m[1].trim();
};
/** Declarations outside :root (the tokens themselves are defined there). */
const body = css.slice(css.indexOf('}', css.indexOf(':root')) + 1);
const decls = (prop: RegExp): Array<{ prop: string; value: string }> =>
  [...body.matchAll(new RegExp(`(?:^|[\\s;{])(${prop.source}):\\s*([^;}]+)`, 'g'))].map((m) => ({ prop: m[1], value: m[2].trim() }));

const FS = Object.keys(UI_TOKENS.type);
const fsToken = /^var\(--fs-([a-z0-9]+)\)$/;
const fsInClamp = /^clamp\(var\(--fs-([a-z0-9]+)\),\s*[0-9.]+vw,\s*(?:var\(--fs-([a-z0-9]+)\)|calc\(var\(--fs-([a-z0-9]+)\) \* [0-9.]+\))\)$/;

describe('UI system: tokens mirror the CSS', () => {
  it('type scale, spacing grid, motion and loop tokens match UI_TOKENS', () => {
    for (const [k, rem] of Object.entries(UI_TOKENS.type)) expect(cssVar(`fs-${k}`), k).toBe(`${rem}rem`);
    UI_TOKENS.space.forEach((rem, i) => expect(cssVar(`sp-${i}`), `sp-${i}`).toBe(`${rem}rem`));
    expect(cssVar('reveal')).toBe(`${UI_TOKENS.motionMs.reveal}ms`);
    expect(cssVar('stagger')).toBe(`${UI_TOKENS.motionMs.stagger}ms`);
    expect(cssVar('scene')).toBe(`${UI_TOKENS.motionMs.scene}ms`);
    expect(cssVar('ease-loop')).toBe(UI_TOKENS.easeLoop);
    const loopVar = { legend: 'loop-legend', sever: 'loop-sever', lowHp: 'loop-low-hp', held: 'loop-held', thread: 'loop-thread', rays: 'loop-rays' } as const;
    for (const [k, s] of Object.entries(UI_TOKENS.loops)) expect(cssVar(loopVar[k as keyof typeof loopVar]), k).toBe(`${s}s`);
  });

  it('the type scale climbs, starts at the caption and the spacing grid climbs from a hairline', () => {
    const sizes = Object.values(UI_TOKENS.type);
    for (let i = 1; i < sizes.length; i++) expect(sizes[i]).toBeGreaterThan(sizes[i - 1]);
    expect(Math.min(...sizes)).toBe(UI_TOKENS.type.caption);
    for (let i = 1; i < UI_TOKENS.space.length; i++) expect(UI_TOKENS.space[i]).toBeGreaterThan(UI_TOKENS.space[i - 1]);
  });
});

describe('UI system: typography', () => {
  it('every font size in styles.css is a type token, or a clamp() between type tokens', () => {
    const sizes = decls(/font-size/);
    expect(sizes.length).toBeGreaterThan(50);
    for (const { value } of sizes) {
      const m = value.match(fsToken) ?? value.match(fsInClamp);
      expect(m, `font-size: ${value}`).not.toBeNull();
      for (const name of m!.slice(1).filter(Boolean)) expect(FS, `font-size: ${value}`).toContain(name);
    }
  });

  it('inline font sizes in UI modules use the type tokens too', () => {
    for (const { f, src } of uiTs) {
      for (const m of src.matchAll(/fontSize:\s*'([^']+)'/g)) expect(m[1], `${f}: fontSize ${m[1]}`).toMatch(fsToken);
    }
  });

  it('the root size floor keeps a caption at 9 px or more at 1280×800 and 80% UI scale', () => {
    const s = UI_TOKENS.scale;
    expect(UI_TOKENS.type.caption * s.minRootPx).toBeGreaterThanOrEqual(s.minTextPx);
    expect(UI_TOKENS.type.caption * uiRootPx(800, 0.8)).toBeGreaterThanOrEqual(s.minTextPx);
    expect(uiRootPx(800, 0.8)).toBe(s.minRootPx);
  });

  it('the root size follows the window height and the UI scale, within the fit and scale limits', () => {
    expect(uiRootPx(1080, 1)).toBeCloseTo(18);
    expect(uiRootPx(1440, 1)).toBeCloseTo(24);
    expect(uiRootPx(2160, 1)).toBeCloseTo(36);
    expect(uiRootPx(1080, 1.5)).toBeCloseTo(27);
    expect(uiRootPx(9999, 1)).toBeCloseTo(18 * UI_TOKENS.scale.maxFit);
    expect(uiRootPx(1080, 3)).toBeCloseTo(18 * UI_TOKENS.scale.uiMax);
    expect(uiRootPx(1080, 0.1)).toBeCloseTo(18 * UI_TOKENS.scale.uiMin);
  });
});

describe('UI system: spacing grid', () => {
  const ok = (v: string) => v === '0' || /^var\(--sp-[0-8]\)$/.test(v) || /^[0-9.]+vw$/.test(v);
  it('every gap and padding in styles.css is a grid step, 0 or a viewport inset', () => {
    const all = decls(/(?:row-|column-)?gap|padding(?:-(?:top|right|bottom|left))?/);
    expect(all.length).toBeGreaterThan(80);
    for (const { prop, value } of all) for (const part of value.split(/\s+/)) expect(ok(part), `${prop}: ${value}`).toBe(true);
  });

  it('inline gaps and paddings in UI modules use the grid too', () => {
    for (const { f, src } of uiTs) {
      for (const m of src.matchAll(/\b(gap|padding)\s*:\s*'([^']+)'/g)) {
        for (const part of m[2].split(/\s+/)) expect(ok(part), `${f}: ${m[1]} ${m[2]}`).toBe(true);
      }
    }
  });
});

describe('UI system: motion', () => {
  it('no animation, transition or delay in styles.css writes a raw duration', () => {
    const timed = decls(/animation|animation-delay|transition/);
    expect(timed.length).toBeGreaterThan(20);
    for (const { prop, value } of timed) expect(value, `${prop}: ${value}`).not.toMatch(/(^|[\s,(])[0-9.]+m?s\b/);
  });

  it('every looping animation takes its period from a loop token, and no period is under the flash limit', () => {
    const loops = decls(/animation/).filter((d) => d.value.includes('infinite'));
    expect(loops.length).toBeGreaterThanOrEqual(6);
    for (const { value } of loops) expect(value, value).toMatch(/var\(--loop-[a-z-]+\) var\(--ease-loop\) infinite/);
    for (const [k, s] of Object.entries(UI_TOKENS.loops)) expect(1 / s, `${k}: ${s}s`).toBeLessThanOrEqual(FLASH_LIMITS.maxHz);
    for (const s of Object.values(UI_TOKENS.loops)) expect(s).toBeGreaterThanOrEqual(1 / 3);
  });
});

describe('UI system: focus', () => {
  it('every focus rule of a navigable component draws the shared focus ring', () => {
    const rules = [...body.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
      .map((m) => ({ sel: m[1].trim().replace(/^\/\*[\s\S]*?\*\/\s*/g, ''), decl: m[2] }))
      .filter((r) => /:focus(?![-\w])/.test(r.sel) && !r.sel.includes('::') && !r.sel.startsWith('[data-nav]'));
    expect(rules.length).toBeGreaterThanOrEqual(12);
    for (const r of rules) expect(r.decl, r.sel).toMatch(/var\(--focus-ring(-inset)?\)/);
  });

  it('the ring is a dark gap and then the accent, outside the element (inside rarity frames)', () => {
    const f = UI_TOKENS.focus;
    expect(cssVar('focus-ring')).toBe(`0 0 0 ${f.gapPx}px var(--bg), 0 0 0 ${f.gapPx + f.ringPx}px var(--accent)`);
    expect(cssVar('focus-ring-inset')).toBe(`inset 0 0 0 ${f.ringPx}px var(--accent), inset 0 0 0 ${f.gapPx + f.ringPx}px var(--bg)`);
  });

  it('screens focus their first element quietly, so no tooltip opens by itself on open', () => {
    const dom = uiTs.find((x) => x.f === 'dom.ts')!.src;
    expect(dom).toMatch(/addEventListener\('focus', \(\) => \{ if \(!quietFocus\) showTip\(el\); \}\)/);
    const first = dom.slice(dom.indexOf('export function focusFirst'), dom.indexOf('// ---', dom.indexOf('export function focusFirst')));
    expect(first).toContain('focusQuietly(target)');
    expect(first).not.toMatch(/\.focus\(/);
  });
});

describe('UI system: loading screen', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  it('shows the wordmark, the thread and the tagline in both languages, as the game writes it', () => {
    expect(html).toMatch(/<div class="loading-mark"><svg role="img" aria-label="KAIZZESCAPE"/);
    // Drawn by the same tool as the letters of the menu, so both must be the same shapes.
    for (const c of new Set('KAIZZESCAPE')) expect(html).toContain(LETTER_SHAPES[c].path);
    expect(html).toContain('class="loading-thread"');
    setLanguage('en');
    expect(html).toContain(`data-en="${t('app.tagline')}"`);
    setLanguage('pt');
    expect(html).toContain(`data-pt="${t('app.tagline')}"`);
    setLanguage('en');
  });

  it('the thread loops from a loop token and stops under reduced motion', () => {
    expect(css).toMatch(/\.loading-thread i \{[^}]*animation: loading-thread var\(--loop-thread\) var\(--ease-loop\) infinite/);
    const reduced = css.slice(css.indexOf('@media (prefers-reduced-motion: reduce)'));
    expect(reduced).toMatch(/\.loading-thread i \{ animation: none;/);
  });
});

describe('UI system: menu framing', () => {
  it('frames the hero in the free part of each screen and eases between them', () => {
    const f = UI_TOKENS.framing;
    expect(f.menu).toBeGreaterThan(0.5);
    expect(f.chars).toBeLessThan(0.5);
    for (const v of [f.menu, f.chars]) expect(v > 0.2 && v < 0.8).toBe(true);
    expect(f.sharpness).toBeGreaterThan(0);
  });
});

describe('UI system: health, mana and boss bars', () => {
  const lum = (hex: string): number => { const [r, g, b] = [1, 3, 5].map((i) => { const v = parseInt(hex.slice(i, i + 2), 16) / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const contrast = (a: string, b: string): number => { const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x); return (hi + 0.05) / (lo + 0.05); };

  it('the numbers printed on a bar keep 4.5:1 on every tone of its thread', () => {
    for (const v of ['hp-a', 'hp-b', 'mana-a', 'mana-b', 'boss-a', 'boss-b']) expect(contrast(cssVar('text'), cssVar(v)), v).toBeGreaterThanOrEqual(4.5);
  });

  it('every hero with a portrait says where the face is, inside the picture', () => {
    for (const { characterId: id, portrait } of HERO_ASSETS.entries) {
      const [x, y, w] = portrait!.face;
      expect(w, id).toBeGreaterThan(0.3);
      for (const v of [x - w / 2, y - w / 2]) expect(v, id).toBeGreaterThanOrEqual(0);
      for (const v of [x + w / 2, y + w / 2]) expect(v, id).toBeLessThanOrEqual(1);
    }
  });
});
