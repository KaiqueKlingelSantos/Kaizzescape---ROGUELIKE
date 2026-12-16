import { describe, expect, it } from 'vitest';
import { RunTracker } from '../src/app/runTracker';
import { ELEMENTS } from '../src/data/elements';
import { SIGILS } from '../src/data/sigils';
import { Autopilot } from '../src/dev/autopilot';
import { formatTime, setLanguage, STRING_TABLES, t, type StringKey } from '../src/ui/i18n';
import { HERO_ASSETS } from '../src/data/heroAssets';
import { HERO_ICON, ICON_KEYS, iconKeyForSigil, iconPath } from '../src/ui/icons';
import { DT, makeWorld } from './helpers';

const placeholders = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

describe('UI string tables (EN / PT-BR)', () => {
  const en = STRING_TABLES.en;
  const pt = STRING_TABLES.pt;
  const keys = Object.keys(en) as StringKey[];

  it('every key is translated and non-empty in both languages', () => {
    expect(Object.keys(pt).sort()).toEqual(keys.slice().sort());
    for (const k of keys) {
      expect(en[k].trim(), `EN ${k}`).not.toBe('');
      expect(pt[k].trim(), `PT ${k}`).not.toBe('');
    }
  });

  it('translations keep exactly the same {placeholders}', () => {
    for (const k of keys) expect(placeholders(pt[k]), k).toEqual(placeholders(en[k]));
  });

  it('t() substitutes variables and follows the active language', () => {
    const key = keys.find((k) => placeholders(en[k]).length > 0)!;
    const vars = Object.fromEntries(placeholders(en[key]).map((p) => [p, `<${p}>`]));
    setLanguage('pt');
    const out = t(key, vars);
    setLanguage('en');
    for (const p of placeholders(en[key])) expect(out).toContain(`<${p}>`);
    expect(out).not.toMatch(/\{\w+\}/);
    expect(t('settings.title')).toBe(en['settings.title']);
  });

  it('formats run times as m:ss', () => {
    expect(formatTime(0)).toBe('0:00');
    expect(formatTime(65.9)).toBe('1:05');
    expect(formatTime(600)).toBe('10:00');
  });
});

describe('Icon set', () => {
  it('every sigil resolves to a dedicated icon (never the generic fallback)', () => {
    for (const s of SIGILS) {
      const key = iconKeyForSigil(s);
      expect(ICON_KEYS, `${s.id} → ${key}`).toContain(key);
      expect(key, s.id).not.toBe('info');
    }
  });

  it('every element has an icon, and every icon path is a non-empty SVG path', () => {
    for (const id of Object.keys(ELEMENTS)) expect(ICON_KEYS).toContain(id);
    for (const k of ICON_KEYS) expect(iconPath(k), k).toMatch(/^[MmLlHhVvCcSsQqTtAaZz0-9.,\s-]+$/);
  });

  it('every hero with an authored model has a profile icon: a shape and an accent thread, inside the 24×24 box', () => {
    const svgPath = /^[MmLlHhVvCcSsQqTtAaZz0-9.,\s-]+$/;
    for (const e of HERO_ASSETS.entries) {
      const ic = HERO_ICON[e.characterId];
      expect(ic, e.characterId).toBeDefined();
      for (const d of [ic.shape, ic.thread]) {
        expect(d, e.characterId).toMatch(svgPath);
        // Absolute commands only, so every number is a coordinate inside the view box.
        expect(d, e.characterId).not.toMatch(/[mlhvcsqta]/);
        for (const n of d.match(/-?\d+(\.\d+)?/g) ?? []) {
          expect(Number(n)).toBeGreaterThanOrEqual(0);
          expect(Number(n)).toBeLessThanOrEqual(24);
        }
      }
    }
  });
});

describe('RunTracker (achievement facts)', () => {
  it('counts flawless rooms only when the player took no damage between lock and clear', () => {
    const w = makeWorld();
    const tr = new RunTracker(w);
    w.events.emit('roomLocked', { room: 3 });
    w.events.emit('roomCleared', { room: 3, reward: 'gold' });
    w.events.emit('roomLocked', { room: 4 });
    w.events.emit('playerHurt', { amount: 5, hp: 95 });
    w.events.emit('roomCleared', { room: 4, reward: 'gold' });
    w.events.emit('roomLocked', { room: 5 });
    w.events.emit('playerHurt', { amount: 0, hp: 95 }); // fully absorbed hits don't break "flawless"
    w.events.emit('roomCleared', { room: 5, reward: 'gold' });
    expect(tr.flawlessRooms).toBe(2);
    tr.dispose();
    w.events.emit('roomLocked', { room: 6 });
    w.events.emit('roomCleared', { room: 6, reward: 'gold' });
    expect(tr.flawlessRooms).toBe(2); // disposed trackers stop listening
  });

  it('tracks secrets, shrines, peak gold and a fully woven Loom', () => {
    const w = makeWorld();
    const tr = new RunTracker(w);
    w.events.emit('secretRevealed', { x: 1, y: 1, room: 2 });
    tr.noteShrineAccepted();
    w.run.gold = 140; tr.update();
    w.run.gold = 20; tr.update();
    expect(tr.loomFilled).toBe(false);
    const filler = w.run.bag.slice();
    for (let i = 0; i < w.run.loom.length; i++) if (!w.run.loom[i]) w.run.loom[i] = filler.pop() ?? SIGILS[0].id;
    tr.update();
    const f = tr.facts(true);
    expect(f).toMatchObject({ victory: true, secretsFound: 1, shrinesAccepted: 1, maxGold: 140, loomFilled: true });
  });

  it('produces consistent facts over a real autopilot run', () => {
    const w = makeWorld(16838);
    const tr = new RunTracker(w);
    const bot = new Autopilot(w, { godMode: true });
    for (let i = 0; i < 600 * 60 && !w.victory; i++) { w.update(DT, bot.next(DT)); tr.update(); }
    expect(w.victory).toBe(true);
    const f = tr.facts(true);
    expect(f.flawlessRooms).toBeLessThanOrEqual(w.run.roomsCleared);
    expect(f.maxGold).toBeGreaterThanOrEqual(w.run.gold);
    expect(f.secretsFound).toBeLessThanOrEqual(w.floor.rooms.filter((r) => r.type === 'secret').length);
  });
});
