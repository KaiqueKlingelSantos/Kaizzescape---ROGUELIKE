import { describe, expect, it } from 'vitest';
import { echoQuote, eventText } from '../src/ui/events';
import { setLanguage, t, type StringKey } from '../src/ui/i18n';
import { traceEntry } from '../src/ui/traceText';
import { RunTracker } from '../src/app/runTracker';
import { BIOMES } from '../src/data/biomes';
import { CHARACTERS } from '../src/data/characters';
import { MECHANISM_RULES as M } from '../src/data/mechanisms';
import { knownNote, noteTrace, OWN, TRACE_RULES as R, traceLeft, traceMark, TRACES, tracesOf } from '../src/data/traces';
import { makeExpeditionRun, resumeRun, settleOpenRun, settleRun } from '../src/meta/runSetup';
import { biomeChapter, CHAPTERS } from '../src/narrative/chapters';
import { bookPages, chapterProgress } from '../src/narrative/progress';
import { defaultProfile, MemoryStore, SaveStore } from '../src/save/save';
import { RunState } from '../src/sim/run';
import type { Interactable } from '../src/sim/types';
import { World } from '../src/sim/world';
import { generateFloor, validateFloor } from '../src/world/dungeon';
import { Tile } from '../src/world/tilemap';
import { step } from './helpers';

/** docs/world-interaction/NARRATIVE_DISCOVERIES.md */
const REALMS = BIOMES.filter((b) => tracesOf(b.id).length > 0);
const FOREST = 'biome.forgotten_forest';
const words = (s: string) => s.split(/\s+/).filter(Boolean).length;

function worldOn(seed: number, biomeId = FOREST, hero = 'char.kaizz', known: string[] = []): World {
  const run = new RunState(seed, hero, [], [], 0, [{ biomeId, kind: 'floor' }]);
  run.tracesKnown.push(...known);
  const w = new World(generateFloor(seed, BIOMES.find((b) => b.id === biomeId)!), run);
  w.ps.hazardTimer = 1e9;
  return w;
}
const left = (w: World) => w.interactables.filter((i) => i.kind === 'trace');
/** A world that has the trace `id`, the hero beside it and its room won. */
function beside(id: string, hero = 'char.kaizz', known: string[] = []): { w: World; it: Interactable } {
  const biome = TRACES.find((t) => t.id === id)!.biome;
  for (let seed = 1; seed < 300; seed++) {
    const w = worldOn(seed, biome, hero, known), it = left(w).find((i) => i.itemId === id);
    if (!it) continue;
    Object.assign(w.rooms.state[it.room], { phase: 'cleared', visited: true });
    w.player.x = it.x; w.player.y = it.y;
    step(w, 1);
    return { w, it };
  }
  throw new Error(`never found ${id}`);
}

describe('what was left, and its words', () => {
  it('five in each world that has rooms to walk: a message, a record, a keepsake, an echo and one before the boss; one per hero', () => {
    expect(REALMS).toHaveLength(5);
    for (const b of REALMS) expect(tracesOf(b.id).map((t) => t.kind).sort()).toEqual(['chamber', 'echo', 'keepsake', 'message', 'record']);
    expect(TRACES.flatMap((t) => (t.hero ? [t.hero] : [])).sort()).toEqual(CHARACTERS.map((c) => c.id).sort());
    for (const t of TRACES) expect(!!t.answers).toBe(t.kind === 'echo');
  });

  it('are written in both languages, short, in the manner of the Lore Bible, and no two alike', () => {
    const banned = /ancient evil|mal antigo|darkness (consumed|took)|escuridão tomou|destin(o|y)|legend says|diz a lenda|chosen one|escolhid[oa] /i;
    for (const lang of ['en', 'pt'] as const) {
      const openings = new Set<string>(), titles = new Set<string>();
      for (const c of CHAPTERS) {
        const text = c.text[lang].traces ?? {};
        expect(Object.keys(text).sort()).toEqual((c.kind === 'biome' ? c.traces.map((t) => t.id) : []).sort());
        if (c.kind !== 'biome') continue;
        for (const t of c.traces) {
          const x = text[t.id];
          expect(!!x.own, t.id).toBe(!!t.hero);
          expect(Object.keys(x.options ?? {})).toEqual(t.answers ?? []);
          expect(Object.keys(x.answers ?? {})).toEqual(t.answers ?? []);
          for (const s of [x.text, x.own ?? '', ...Object.values(x.answers ?? {})]) { expect([t.id, words(s) <= 45]).toEqual([t.id, true]); expect(s).not.toMatch(banned); }
          for (const s of Object.values(x.options ?? {})) expect(words(s)).toBeLessThanOrEqual(6);
          openings.add(x.text.split(' ').slice(0, 3).join(' ')); titles.add(x.title);
        }
      }
      expect(titles.size).toBe(TRACES.length);
      expect(openings.size).toBe(TRACES.length);
    }
  });
});

describe('where they lie', () => {
  it.each(REALMS.map((b) => [b.id, b] as const))('%s: on 200 floors, in reach, by a far wall, clear of everything, and the same for the same seed', (_id, biome) => {
    let way = 0, boss = 0;
    for (let s = 1; s <= 200; s++) {
      const f = generateFloor(s, biome), at = f.traces;
      if (!at) continue;
      if (s <= 20) expect(generateFloor(s, biome).traces).toEqual(at);
      expect(validateFloor(f)).toEqual([]);
      expect([...at.order].sort()).toEqual([0, 1, 2, 3, 4]);
      if (at.way) way++;
      if (at.boss) { boss++; expect(f.rooms[at.boss.room].doors.some((d) => d.toRoom === f.bossRoom)).toBe(true); }
      if (at.way && at.boss) expect(at.way.room).not.toBe(at.boss.room);
      const w = f.map.width;
      for (const spot of [at.way, at.boss]) {
        if (!spot) continue;
        const room = f.rooms[spot.room], x = spot.tile % w, y = (spot.tile / w) | 0;
        expect(['start', 'boss', 'secret']).not.toContain(room.type);
        expect(f.map.tiles[spot.tile]).toBe(Tile.Floor);
        expect([spot.tile - 1, spot.tile - w].some((i) => f.map.tiles[i] === Tile.Wall)).toBe(true);
        const seen = new Set([room.cy * w + room.cx]), todo = [...seen];
        while (todo.length) { const i = todo.pop()!; for (const j of [i + 1, i - 1, i + w, i - w]) if (!seen.has(j) && f.map.isWalkableTile(f.map.tiles[j])) { seen.add(j); todo.push(j); } }
        expect(seen.has(spot.tile)).toBe(true);
        for (const d of room.doors) for (const q of d.tiles) expect(Math.hypot(q.x - x, q.y - y)).toBeGreaterThanOrEqual(M.fromDoor);
        for (const p of f.props) expect(Math.hypot(p.x - x - 0.5, p.y - y - 0.5)).toBeGreaterThanOrEqual(M.fromProp);
        for (const m of f.mechanism?.tiles ?? []) expect(Math.hypot((m % w) - x, ((m / w) | 0) - y)).toBeGreaterThanOrEqual(R.fromMechanism);
      }
    }
    expect(way / 200).toBeGreaterThan(0.65);
    expect(boss / 200).toBeGreaterThan(0.45);
  });

  it('stand clear of everything else one can use', () => {
    for (const b of REALMS) for (let s = 1; s <= 30; s++) {
      const w = worldOn(s, b.id);
      for (const t of left(w)) for (const it of w.interactables) if (it !== t) expect(Math.hypot(it.x - t.x, it.y - t.y), `${s} ${it.kind}`).toBeGreaterThan(1.7);
    }
  });

  it('R2: only what is still to be found, and a hero’s own things come first and once more', () => {
    const forest = tracesOf(FOREST);
    for (let s = 1; s <= 40; s++) {
      const known = forest.filter((t) => t.kind !== 'record').map((t) => (t.answers ? `${t.id}:${t.answers[0]}` : t.id));
      for (const it of left(worldOn(s, FOREST, 'char.kaizz', known))) expect(it.itemId).toBe('trace.forest.ledger');
      expect(left(worldOn(s, FOREST, 'char.kaizz', forest.map((t) => t.id)))).toEqual([]);
      const way = left(worldOn(s, FOREST, 'char.orin', known)).filter((i) => i.itemId !== 'trace.forest.chips');
      for (const it of way) expect(it.itemId).toBe('trace.forest.lamp');
      expect(left(worldOn(s, FOREST, 'char.orin', [...known, 'trace.forest.lamp:own'].filter((n) => n !== 'trace.forest.lamp'))).every((i) => i.itemId === 'trace.forest.ledger')).toBe(true);
    }
  });
});

describe('finding one', () => {
  it('a thing is read at once, one time; its own hero says something', () => {
    for (const [hero, mark] of [['char.kaizz', ''], ['char.orin', OWN]] as const) {
      const { w, it } = beside('trace.forest.lamp', hero), got: string[] = [];
      w.events.on('traceFound', (e) => got.push(`${e.id}/${e.mark}`));
      w.rooms.interact(it); w.rooms.interact(it);
      expect(got).toEqual([`trace.forest.lamp/${mark}`]);
      expect(it.used).toBe(true);
    }
  });

  it('an echo asks first, takes one of its two answers, and only one', () => {
    const { w, it } = beside('trace.crypt.echo'), got: string[] = [];
    let asked = 0;
    w.events.on('traceFound', (e) => got.push(e.mark));
    w.events.on('interact', () => asked++);
    w.rooms.interact(it);
    expect([asked, got, it.used]).toEqual([1, [], false]);
    expect(w.rooms.traces.answer(it.id, 'nonsense')).toBe(false);
    expect(w.rooms.traces.answer(it.id, 'song')).toBe(true);
    expect(w.rooms.traces.answer(it.id, 'note')).toBe(false);
    expect([got, it.answer]).toEqual([['song'], 'song']);
  });

  it('R4: in a sealed fight it neither prompts nor answers', () => {
    for (const id of ['trace.forest.ledger', 'trace.forest.echo']) {
      const { w, it } = beside(id), room = w.rooms.state[it.room];
      let prompt: number | null = it.id, got = 0, refused = 0;
      w.events.on('interactRefused', (e) => { if (e.kind === 'trace') refused++; });
      w.events.on('interactPrompt', (e) => { prompt = e.id; });
      w.events.on('traceFound', () => got++);
      w.events.on('interact', () => got++);
      room.phase = 'active';
      (w.rooms as unknown as { current: number }).current = it.room;
      (w.rooms as unknown as { updateInteraction(i: unknown): void }).updateInteraction({ interactPressed: true });
      w.rooms.interact(it);
      expect([prompt, got, w.rooms.traces.answer(it.id, 'way')]).toEqual([null, 0, false]);
      expect(refused).toBe(1);
    }
  });

  it('R7: takes and gives nothing', () => {
    const { w, it } = beside('trace.ruins.echo');
    const state = () => JSON.stringify([w.run.snapshot(), w.player.hp, w.pickups.length, w.actors.length, w.interactables.length]);
    const before = state();
    w.rooms.interact(it);
    w.rooms.traces.answer(it.id, 'ask');
    expect(state()).toBe(before);
  });
});

describe('what the Chronicles keep', () => {
  it('marks: an answer stays, and only its own hero adds to a hero’s thing', () => {
    const n: string[] = [];
    noteTrace(n, 'trace.forest.echo', 'way'); noteTrace(n, 'trace.forest.echo', 'knot');
    noteTrace(n, 'trace.forest.lamp', ''); noteTrace(n, 'trace.forest.lamp', '');
    expect(n).toEqual(['trace.forest.echo:way', 'trace.forest.lamp']);
    const lamp = TRACES.find((t) => t.id === 'trace.forest.lamp')!;
    expect([traceLeft(lamp, n, 'char.kaizz'), traceLeft(lamp, n, 'char.orin')]).toEqual([false, true]);
    noteTrace(n, 'trace.forest.lamp', OWN); noteTrace(n, 'trace.forest.lamp', '');
    expect(n).toEqual(['trace.forest.echo:way', 'trace.forest.lamp:own']);
    expect([traceMark(n, 'trace.forest.echo'), traceMark(n, 'trace.forest.tally'), traceLeft(lamp, n, 'char.orin')]).toEqual(['way', null, false]);
  });

  it('a save keeps known notes and drops the rest; one from before has none', () => {
    expect(['trace.forest.tally', 'trace.forest.lamp', 'trace.forest.lamp:own', 'trace.forest.echo:way'].every(knownNote)).toBe(true);
    expect(['trace.forest.echo', 'trace.forest.echo:own', 'trace.forest.tally:own', 'trace.nope', ''].some(knownNote)).toBe(false);
    const store = new MemoryStore(), saves = new SaveStore(store), p = defaultProfile();
    p.chronicles.traces.push('trace.forest.lamp:own', 'trace.nope');
    saves.save(p);
    expect(new SaveStore(store).load().chronicles.traces).toEqual(['trace.forest.lamp:own']);
    delete (p.chronicles as Partial<typeof p.chronicles>).traces;
    saves.save(p);
    expect(new SaveStore(store).load().chronicles.traces).toEqual([]);
  });

  it('R6: a find survives death, giving up and coming back, and does not lie there again', () => {
    const p = defaultProfile();
    const play = () => {
      for (let seed = 1; ; seed++) {
        const w = new World(generateFloor(seed, REALMS[0]), makeExpeditionRun(p, 'char.kaizz', seed, FOREST));
        if (left(w).length) return { w, t: new RunTracker(w), it: left(w)[0] };
      }
    };
    const a = play();
    a.w.events.emit('traceFound', { id: 'trace.forest.tally', mark: '', x: 0, y: 0 });
    settleRun(p, a.t.facts(false));
    expect(p.chronicles.traces).toEqual(['trace.forest.tally']);
    const b = play();
    expect(b.w.run.tracesKnown).toEqual(['trace.forest.tally']);
    const start = b.w.run.snapshot(), startNotes = b.t.notes();
    b.w.events.emit('traceFound', { id: 'trace.forest.echo', mark: 'knot', x: 0, y: 0 });
    p.openRun = { start, startNotes, now: b.w.run.snapshot(), nowNotes: b.t.notes(), won: false };
    expect(resumeRun(p, start).tracesKnown).toEqual(['trace.forest.tally', 'trace.forest.echo:knot']);
    settleOpenRun(p);
    expect(p.chronicles.traces).toEqual(['trace.forest.tally', 'trace.forest.echo:knot']);
  });

  it('the page fills one expedition at a time until nothing is left', () => {
    const p = defaultProfile(), forest = biomeChapter(FOREST)!;
    expect(bookPages(p, forest).at(-1)!.id).toBe('traces');
    const start = chapterProgress(p, forest);
    let trips = 0;
    while (p.chronicles.traces.length < 5 && trips < 40) {
      const run = makeExpeditionRun(p, 'char.kaizz', 900 + trips++, FOREST), w = new World(generateFloor(run.seed, REALMS[0]), run), t = new RunTracker(w);
      for (const it of left(w)) { const def = TRACES.find((x) => x.id === it.itemId)!; if (def.answers) w.rooms.traces.answer(it.id, def.answers[0]); else w.rooms.interact(it); }
      settleRun(p, t.facts(false));
    }
    expect(trips).toBeLessThan(12);
    const end = chapterProgress(p, forest);
    expect([end.found - start.found, end.fresh, end.total]).toEqual([5, 5, start.total]);
    expect(bookPages(p, biomeChapter('biome.prison_heart')!).some((x) => x.id === 'traces')).toBe(false);
  });
});

describe('the words of a find', () => {
  const both = (fn: () => void) => { for (const lang of ['en', 'pt'] as const) { setLanguage(lang); fn(); } setLanguage('en'); };

  it('the prompt and the empty codex line say the kind, never the find', () => both(() => {
    const kinds = [...new Set(TRACES.map((x) => x.kind))];
    expect(new Set(kinds.map((k) => t(`prompt.trace.${k}` as StringKey))).size).toBe(5);
    expect(new Set(kinds.map((k) => t(`codex.trace.where.${k}` as StringKey))).size).toBe(5);
    for (const x of TRACES) expect(traceEntry([], x.id)).toBeNull();
  }));

  it('a hero adds a line to what was theirs, and another reads that it had an owner', () => both(() => {
    const spool = traceEntry(['trace.void.spool:own'], 'trace.void.spool')!;
    expect(spool.tail).toBeTruthy();
    expect(spool.whose).toBe(false);
    expect(traceEntry(['trace.void.spool'], 'trace.void.spool')).toMatchObject({ tail: null, whose: true });
    expect(traceEntry(['trace.void.slip'], 'trace.void.slip')).toMatchObject({ tail: null, whose: false });
  }));

  it('an echo asks for one of two free answers, and the codex keeps the one it was given', () => both(() => {
    for (const x of TRACES.filter((y) => y.answers)) {
      const q = echoQuote(x.id), said = eventText(x.id);
      expect(q.options.map((o) => o.id)).toEqual([...x.answers!]);
      expect(q.options.every((o) => o.costs.length === 0 && o.effects.length === 0 && o.closed === null)).toBe(true);
      expect(x.answers!.every((a) => said.options[a].length > 0)).toBe(true);
      const [a, b] = x.answers!.map((m) => traceEntry([`${x.id}:${m}`], x.id)!.tail);
      expect(a).toBeTruthy();
      expect(b).not.toBe(a);
    }
  }));
});
