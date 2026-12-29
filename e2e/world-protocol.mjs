/**
 * The playtest protocol of the world's interactions, played with real keys, mouse or gamepad on a built game
 * (docs/world-interaction/PLAYTEST_REPORT.md). The hero walks by the same input as a player; the script only decides where.
 *
 *   node e2e/world-protocol.mjs --biome forgotten_forest [--device keyboard|gamepad] [--open mechanism|blow] [--dist dist]
 *     [--port N] [--out <folder>] [--seeds 1-60] [--part 1|2]
 *
 * `--part`: 1 is the fight, the object, the mechanism, the wall and its room; 2 is magic, the trace, the shrine and the boss.
 *
 * What is staged, and not played: the way between two tests (the hero is set down in the room), foes that fall by
 * themselves, and health that comes back. Prints PASS or FAIL for each item and how long it took on the game's clock.
 */
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const arg = (name, d) => { const i = process.argv.indexOf(`--${name}`); return i < 0 ? d : process.argv[i + 1]; };
const BIOME = arg('biome', 'forgotten_forest'), PAD = arg('device', 'keyboard') === 'gamepad', BLOW = arg('open', 'mechanism') === 'blow';
const PORT = Number(arg('port', 4394)), OUT = arg('out', ''), [FIRST, LAST] = arg('seeds', '1-60').split('-').map(Number);
const ELEMENT = { forgotten_forest: 'fire', abyssal_catacombs: 'ice', crimson_citadel: 'blood', arcane_ruins: 'arcane', void_dimension: 'gravity' }[BIOME];
const W = 640, H = 400, PART = Number(arg('part', 0)), first = PART !== 2, second = PART !== 1;
if (OUT) mkdirSync(OUT, { recursive: true });

const server = spawn(process.execPath, [path.join(root, 'node_modules', 'vite', 'bin', 'vite.js'), 'preview', '--port', String(PORT), '--strictPort', '--bypass-lock', '--outDir', path.resolve(arg('dist', path.join(root, 'dist')))], { cwd: root, stdio: 'ignore' });
process.on('exit', () => server.kill());
for (let i = 0; i < 100; i++) { try { if ((await fetch(`http://localhost:${PORT}/`)).ok) break; } catch { /* not up yet */ } await new Promise((r) => setTimeout(r, 200)); }
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: W, height: H }, locale: 'pt-BR' });
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(e.message));
if (PAD) await page.addInitScript(() => {
  const pad = { id: 'E2E Virtual Pad (standard)', index: 0, connected: true, mapping: 'standard', timestamp: 0, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0, touched: false })) };
  window.__pad = pad;
  navigator.getGamepads = () => [pad, null, null, null];
});
let failed = 0, clock = 0;
const now = () => page.evaluate(() => window.__kzs.world()?.time ?? 0);
const check = async (n, name, ok, detail = '') => {
  const t = await now();
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${String(n).padStart(2)} ${name}${detail ? ` - ${detail}` : ''} [${Math.max(0, t - clock).toFixed(1)} s]`);
  clock = t;
  if (!ok) failed++;
  if (OUT) await page.screenshot({ path: path.join(OUT, `${BIOME}-${PAD ? 'pad' : 'key'}-${String(n).padStart(2, '0')}-${name.replace(/\W+/g, '-').slice(0, 30)}.png`) });
  return ok;
};
const stage = (fn, ...a) => page.evaluate(([f, args]) => window.__kzs.stage[f](...args), [fn, a]);
const nap = (ms) => page.waitForTimeout(ms);
const until = async (f, a = null, ms = 15000) => { try { await page.waitForFunction(f, a, { timeout: ms, polling: 60 }); return true; } catch { return false; } };

// ---------------------------------------------------------------- hands
const held = new Set();
async function button(i, on) { await page.evaluate(([b, v]) => { window.__pad.buttons[b].pressed = v; window.__pad.buttons[b].value = v ? 1 : 0; }, [i, on]); }
/** Leans toward a direction of the screen: the stick, or up to two of the four keys. */
async function lean(x, y) {
  if (PAD) { await page.evaluate(([a, b]) => { window.__pad.axes[0] = a; window.__pad.axes[1] = -b; }, [x, y]); return; }
  const want = new Set([x > 0.38 && 'KeyD', x < -0.38 && 'KeyA', y > 0.38 && 'KeyW', y < -0.38 && 'KeyS'].filter(Boolean));
  for (const k of [...held]) if (!want.has(k)) { await page.keyboard.up(k); held.delete(k); }
  for (const k of want) if (!held.has(k)) { await page.keyboard.down(k); held.add(k); }
}
async function press(what) {
  const [key, pad] = { interact: ['KeyE', 2], strike: ['KeyF', 5], back: ['Escape', 1], ok: ['Enter', 0] }[what];
  if (PAD) { await button(pad, true); await nap(130); await button(pad, false); } else await page.keyboard.press(key, { delay: 130 });
  await nap(110);
}
/** Points at a place of the world. */
async function aim(at) {
  const d = await page.evaluate(({ x, y }) => { const p = window.__kzs.world().player, r = window.basis, dx = x - p.x, dy = y - p.y, l = Math.hypot(dx, dy) || 1; return [(dx * r.rx + dy * r.ry) / l, (dx * r.fx + dy * r.fy) / l]; }, at);
  if (PAD) await page.evaluate(([x, y]) => { window.__pad.axes[2] = x; window.__pad.axes[3] = -y; }, d);
  else await page.mouse.move(W / 2 + d[0] * 130, H / 2 - d[1] * 80);
}
async function fire(on) { if (PAD) await button(7, on); else if (on) await page.mouse.down(); else await page.mouse.up(); }
const at = () => page.evaluate(() => { const p = window.__kzs.world().player; return [p.x, p.y]; });
/** Walks round what stands in the way until `near` tiles from there. `shun`: places kept clear of. */
async function walk(to, near = 0.4, shun = [], ms = 40000) {
  const end = Date.now() + ms;
  let still = 0, was = [0, 0];
  while (Date.now() < end) {
    const d = await page.evaluate(({ to, near, shun }) => window.heading(to, near, shun), { to, near, shun });
    if (!d) break;
    const here = await at();
    still = Math.hypot(here[0] - was[0], here[1] - was[1]) < 0.02 ? still + 1 : 0;
    was = here;
    if (still === 25) console.log(`      stopped: ${await page.evaluate(({ to, d }) => {
      const w = window.__kzs.world(), p = w.player, rows = [];
      for (let y = -3; y <= 3; y++) rows.push(Array.from({ length: 7 }, (_, i) => w.map.get(Math.floor(p.x) + i - 3, Math.floor(p.y) + y)).join(' '));
      return JSON.stringify({ at: [p.x, p.y], to, d, screens: window.__kzs.state().screens, alive: p.alive, props: w.props.filter((o) => !o.broken && Math.hypot(o.x - p.x, o.y - p.y) < 2).map((o) => [o.kind, o.x, o.y]), rows });
    }, { to, d })}`);
    await lean(d[0], d[1]);
    await nap(40);
  }
  await lean(0, 0);
  await nap(80);
  return page.evaluate(({ to, near }) => { const p = window.__kzs.world().player; return Math.hypot(p.x - to.x, p.y - to.y) <= near + 0.5; }, { to, near });
}

// ---------------------------------------------------------------- a floor with everything on it
let seed = 0;
for (let s = FIRST; s <= LAST && !seed; s++) {
  await page.goto(`http://localhost:${PORT}/?debug=1&seed=${s}&biome=biome.${BIOME}`, { waitUntil: 'load' });
  await page.waitForFunction(() => !!window.__kzs?.stage, null, { timeout: 30000 });
  await stage('start', 'char.kaizz');
  if (await page.evaluate(() => { const { floor } = window.__kzs.world(), m = floor.map; return !!floor.mechanism && [...m.tiles].some((t, i) => t === 6 && !['boss', 'secret'].includes(floor.rooms[m.roomOf[i]]?.type)); })) seed = s;
}
if (!seed) { console.log(`FAIL  no floor of ${BIOME} with a mechanism and dangerous ground`); process.exit(1); }
console.log(`${BIOME} · seed ${seed} · ${PAD ? 'gamepad' : 'keyboard and mouse'}`);
await stage('quality', 'low');
await stage('setGod', true);
await page.evaluate(() => {
  const w = window.__kzs.world();
  window.seen = {};
  for (const k of ['roomLocked', 'roomCleared', 'propBreak', 'mechanism', 'secretRevealed', 'secretStruck', 'chestOpen', 'loot', 'groundCalmed', 'traceFound', 'offering', 'interactRefused', 'bossIntro', 'floorComplete', 'victory']) { window.seen[k] = []; w.events.on(k, (e) => window.seen[k].push({ ...e })); }
  const ok = (x, y) => w.map.circleFree(x, y, 0.42, w.map.walkablePredicate) && !w.props.some((o) => !o.broken && Math.hypot(o.x - x, o.y - y) < 0.8);
  /** Which way to lean now, on the screen, to come `near` a place; null once there. */
  window.heading = (to, near, shun) => {
    const p = w.player, S = 2, N = w.map.width * S, id = (x, y) => Math.round(y * S) * N + Math.round(x * S);
    if (Math.hypot(p.x - to.x, p.y - to.y) <= near) return null;
    const goal = id(to.x, to.y), from = id(p.x, p.y), prev = new Map([[goal, goal]]), todo = [goal];
    for (let i = 0; i < todo.length && !prev.has(from); i++) {
      const c = todo[i], cx = c % N, cy = (c / N) | 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        const n = (cy + dy) * N + cx + dx, x = (cx + dx) / S, y = (cy + dy) / S;
        if (prev.has(n) || n !== from && !(ok(x, y) || Math.hypot(x - to.x, y - to.y) < near) || shun.some((q) => Math.hypot(q.x - x, q.y - y) < 1.2)) continue;
        prev.set(n, c);
        todo.push(n);
      }
    }
    let next = prev.get(from);
    if (next === undefined) return [0, 0];
    // As far along the way as a straight walk goes, as anyone would.
    const free = (n) => { const x = (n % N) / S, y = ((n / N) | 0) / S, l = Math.hypot(x - p.x, y - p.y); for (let k = 0.25; k < l; k += 0.25) { const qx = p.x + (x - p.x) * k / l, qy = p.y + (y - p.y) * k / l; if (!ok(qx, qy) || shun.some((q) => Math.hypot(q.x - qx, q.y - qy) < 1.1)) return false; } return true; };
    for (let k = 0, n = next; k < 16; k++) { const m = prev.get(n); if (m === undefined || m === n) break; n = m; if (free(n)) next = n; }
    const dx = (next % N) / S - p.x, dy = ((next / N) | 0) / S - p.y, l = Math.hypot(dx, dy) || 1, b = window.basis;
    return [(dx * b.rx + dy * b.ry) / l, (dx * b.fx + dy * b.fy) / l];
  };
  window.near = (room) => w.floor.rooms[room];
  window.basis = { rx: Math.SQRT1_2, ry: -Math.SQRT1_2, fx: -Math.SQRT1_2, fy: -Math.SQRT1_2 };
});
// Which way is up: by walking.
for (const [x, y, a, b] of [[0, 1, 'fx', 'fy'], [1, 0, 'rx', 'ry']]) {
  const [x0, y0] = await at(), t0 = await now();
  await lean(x, y); await until((t) => window.__kzs.world().time > t + 0.35, t0); await lean(0, 0);
  const [x1, y1] = await at(), l = Math.hypot(x1 - x0, y1 - y0);
  if (l > 0.5) await page.evaluate(([a, b, u, v]) => { window.basis[a] = u; window.basis[b] = v; }, [a, b, (x1 - x0) / l, (y1 - y0) / l]);
  await nap(150);
}
clock = await now();

// 7: into the first fight on foot.
const fight = first && await page.evaluate(() => { const { floor } = window.__kzs.world(), start = floor.rooms[floor.startRoom]; const d = start.doors.find((q) => floor.rooms[q.toRoom].type === 'combat' && !q.secret); const r = d && floor.rooms[d.toRoom]; return r ? { room: r.index, x: r.cx + 0.5, y: r.cy + 0.5 } : null; });
if (fight) {
  await walk(fight, 3);
  await until(() => window.seen.roomLocked.length > 0);
  await check(7, 'the doors shut behind the hero', await page.evaluate((r) => { const w = window.__kzs.world(); return w.floor.rooms[r].doors.every((d) => d.secret || d.tiles.every((t) => w.map.get(t.x, t.y) === 4)); }, fight.room));
  await page.evaluate(() => { const w = window.__kzs.world(); window.reaper = setInterval(() => { for (const a of [...w.actors]) if (a !== w.player && a.alive && a.ai?.state !== 'dormant') w.killActor(a); }, 200); });
  await until(() => window.seen.roomCleared.length > 0, null, 40000);
  await page.evaluate(() => clearInterval(window.reaper));
  await check(7, 'and open when it is won', await page.evaluate((r) => { const w = window.__kzs.world(); return w.floor.rooms[r].doors.every((d) => d.secret || d.tiles.every((t) => w.map.get(t.x, t.y) === 3)); }, fight.room));
}

// 8: an object, by hand.
const thing = first && await page.evaluate(() => { const w = window.__kzs.world(); const o = w.props.map((p, i) => ({ i, x: p.x, y: p.y, room: w.map.roomAt(p.x, p.y), broken: p.broken })).find((p) => !p.broken && !['boss', 'secret'].includes(w.floor.rooms[p.room]?.type)); return o; });
if (thing) {
  await page.evaluate((o) => { const r = window.near(o.room); window.__kzs.stage.teleport(o.room, { quiet: true, dx: 0.5, dy: 0.5 }); void r; }, thing);
  await walk(thing, 1.35);
  await aim(thing);
  for (let i = 0; i < 25 && !(await page.evaluate((i) => window.__kzs.world().props[i].broken, thing.i)); i++) await press('strike');
  await check(8, 'an object breaks under the hero’s own blows', await page.evaluate((i) => window.__kzs.world().props[i].broken, thing.i));
}

if (first) {
  // 4 and 6: the mechanism, asleep and then solved on foot.
  const m = await page.evaluate(() => { const w = window.__kzs.world(), s = w.rooms.mechanism.state, d = w.floor.rooms[s.room].doors.find((q) => q.secret); return { room: s.room, rule: s.def.rule, id: s.def.id, post: s.def.part === 'post', parts: s.parts.map((p) => ({ x: p.x, y: p.y })), order: [...s.order], turns: s.def.amount, wall: { x: d.tiles[1].x + 0.5, y: d.tiles[1].y + 0.5 }, secret: d.toRoom }; });
  await stage('teleport', m.room, { quiet: true, dx: 0.5, dy: 0.5 });
  if (m.post) {
    await page.evaluate((r) => { const s = window.__kzs.world().rooms.state[r]; s.phase = 'active'; s.waveDelay = 1e9; s.wave = 99; window.__kzs.world().rooms.state[r].hold = true; }, m.room);
    await walk(m.parts[0], 1.45);
    await press('interact');
    await until(() => window.seen.interactRefused.length > 0, null, 4000);
    const said = await page.evaluate(() => [...document.querySelectorAll('.toast')].map((e) => e.textContent).join(' | '));
    await check(4, 'asleep, it says why it will not move', said.includes('até a sala ser vencida'), said);
    await page.evaluate((r) => { window.__kzs.world().rooms.state[r].phase = 'cleared'; }, m.room);
  }
  const state = () => page.evaluate(() => { const s = window.__kzs.world().rooms.mechanism.state; return { on: s.parts.map((p) => p.on), progress: s.progress, done: s.done }; });
  if (BLOW) {
    await walk(m.wall, 1.5);
    await check(1, 'the wall gives itself away without a word on the screen', await page.evaluate(() => !document.querySelector('.prompt.visible')));
    await aim(m.wall);
    for (let i = 0; i < 15 && !(await page.evaluate(() => window.seen.secretRevealed.length)); i++) await press('strike');
    await check(2, 'a blow opens it', await page.evaluate(() => window.seen.secretRevealed.length === 1));
  } else {
    for (let go = 0; go < 4 && !(await state()).done; go++) {
      if (m.rule === 'haul') { await walk(m.parts[0], 1.45); for (let i = 0; i < 24 && !(await state()).done; i++) await press('interact'); }
      else if (m.rule === 'still') { await walk(m.parts[0], 0.35); await until(() => window.__kzs.world().rooms.mechanism.state.done, null, 20000); }
      else for (const i of m.order) {
        const others = m.rule === 'sequence' ? m.parts.filter((_, k) => k !== i && !(m.order.indexOf(k) < m.order.indexOf(i))) : [];
        await walk(m.parts[i], m.post ? 1.45 : 0.4, others);
        if (m.post) for (let k = 0; k < 6 && !(await state()).on[i] && !(await state()).done; k++) await press('interact');
        if (!(await state()).on[i]) break;
      }
    }
    const s = await state();
    await check(6, `${m.id} is solved on foot`, s.done, `${m.rule}, ${s.progress}`);
    await until(() => window.seen.secretRevealed.length > 0, null, 10000);
    await check(2, 'and opens the wall', await page.evaluate(() => window.seen.secretRevealed.length === 1));
  }

  // 3 and 10: in, to the chest, and once only.
  await page.evaluate((r) => { const s = window.__kzs.world().rooms.state[r]; if (s.phase !== 'cleared') window.guarded = window.__kzs.world().floor.rooms[r].waves.length > 0; }, m.secret);
  const chestAt = () => page.evaluate((r) => { const c = window.__kzs.world().interactables.find((i) => i.kind === 'chest' && i.room === r); return c ? { x: c.x, y: c.y } : null; }, m.secret);
  if (await page.evaluate(() => window.guarded)) { await walk(await page.evaluate((r) => { const q = window.near(r); return { x: q.cx + 0.5, y: q.cy + 0.5 }; }, m.secret), 2); await page.evaluate(() => { const w = window.__kzs.world(); window.reaper = setInterval(() => { for (const a of [...w.actors]) if (a !== w.player && a.alive && a.ai?.state !== 'dormant') w.killActor(a); }, 200); }); await until((r) => window.__kzs.world().rooms.state[r].phase === 'cleared', m.secret, 40000); await page.evaluate(() => clearInterval(window.reaper)); }
  const chest = await chestAt();
  const there = chest && await walk(chest, 1.2);
  await check(3, 'the hero walks in through the opening', !!there && await page.evaluate((r) => { const w = window.__kzs.world(); return w.map.roomAt(w.player.x, w.player.y) === r; }, m.secret));
  const opened = () => page.evaluate(() => window.seen.chestOpen.length);
  for (let i = 0; i < 8 && !(await opened()); i++) await press('interact');
  await nap(900);
  const loot = await page.evaluate(() => window.seen.loot.length);
  for (let i = 0; i < 3; i++) { await press('interact'); if (await page.evaluate(() => window.__kzs.state().screens > 0)) { await nap(400); await press('back'); await nap(300); } }
  await check(10, 'the chest gives what it holds, once', (await opened()) === 1 && (await page.evaluate(() => window.seen.loot.length)) === loot, `${await page.evaluate(() => window.seen.loot.map((l) => l.id ?? l.kind).join(', '))}`);
}

if (second) {
  // 5: magic on the ground.
  await stage('loom', [`sigil.element.${ELEMENT}`, 'sigil.spark_bolt']);
  const spot = await page.evaluate(() => {
    const w = window.__kzs.world(), { map } = w;
    for (let i = 0; i < map.tiles.length; i++) {
      const r = w.floor.rooms[map.roomOf[i]], x = (i % map.width) + 0.5, y = Math.floor(i / map.width) + 0.5;
      if (map.tiles[i] !== 6 || !r || ['boss', 'secret'].includes(r.type)) continue;
      for (const [dx, dy] of [[-3, 0], [3, 0], [0, -3], [0, 3]]) if ([1, 2, 3].every((k) => map.circleFree(x + (dx * k) / 3, y + (dy * k) / 3, 0.45, (t) => t === 1 || k < 3 && t === 6)) && !w.props.some((o) => !o.broken && Math.hypot(o.x - x - dx / 2, o.y - y - dy / 2) < 2)) return { room: r.index, x, y, dx: x + dx - r.cx, dy: y + dy - r.cy };
    }
    return null;
  });
  if (spot) {
    await stage('teleport', spot.room, { quiet: true, dx: spot.dx, dy: spot.dy });
    await aim(spot); await nap(200); await fire(true);
    const calm = await until(() => window.seen.groundCalmed.length > 0, null, 12000);
    await fire(false);
    await check(5, `${ELEMENT} calms the ground that hurts`, calm, `${await page.evaluate(() => window.seen.groundCalmed.length)} tiles`);
  }

  // 9: something left along the way.
  const trace = await page.evaluate(() => { const w = window.__kzs.world(), t = w.interactables.find((i) => i.kind === 'trace' && !i.used && !i.itemId.endsWith('.echo')); return t && { room: t.room, x: t.x, y: t.y, id: t.itemId }; });
  if (trace) {
    await stage('teleport', trace.room, { quiet: true, dx: 0.5, dy: 0.5 });
    await walk(trace, 1.2);
    for (let i = 0; i < 8 && !(await page.evaluate(() => window.seen.traceFound.length)); i++) await press('interact');
    await until(() => !!document.querySelector('.slip.visible'), null, 6000);
    await check(9, 'a trace is read without stopping the game', await page.evaluate(() => !!document.querySelector('.slip.visible') && window.__kzs.state().screens === 0), trace.id);
  }

  // 4 and 10: the shrine and its price.
  const shrine = await page.evaluate(() => { const w = window.__kzs.world(), t = w.interactables.find((i) => i.kind === 'shrine'); return t && { room: t.room, x: t.x, y: t.y, id: t.id }; });
  if (shrine) {
    await stage('setGod', false);
    await stage('teleport', shrine.room, { quiet: true, dx: 2.5, dy: 2.5 });
    const before = await page.evaluate(() => { const w = window.__kzs.world(); w.player.hp = w.player.maxHp; return { relics: w.run.relics.length }; });
    await walk(shrine, 1.35);
    for (let i = 0; i < 8 && !(await page.evaluate(() => window.__kzs.state().screens)); i++) await press('interact');
    await nap(500);
    // It opens on "walk away": the hand has to go to the price.
    const focused = () => page.evaluate(() => document.activeElement?.id ?? '');
    const careful = (await focused()) !== 'btn-shrine-accept' && await page.evaluate(() => window.__kzs.state().screens > 0);
    for (let i = 0; i < 6 && (await focused()) !== 'btn-shrine-accept'; i++) { if (PAD) { await button(15, true); await nap(130); await button(15, false); } else await page.keyboard.press('ArrowRight', { delay: 100 }); await nap(200); }
    await press('ok');
    const paid = await until(() => window.seen.offering.length === 1, null, 5000);
    await until(() => window.__kzs.state().screens > 0, null, 12000);
    await nap(600);
    await press('ok');
    await until((n) => window.__kzs.world().run.relics.length > n, before.relics, 6000);
    await check(10, 'the shrine takes its price once and gives one relic', paid && careful && await page.evaluate((n) => window.__kzs.world().run.relics.length === n + 1 && window.seen.offering.length === 1, before.relics));
    await stage('setGod', true);
  }

  // 11: the boss's door, its fall and the way out.
  const boss = await page.evaluate(() => { const { floor } = window.__kzs.world(), r = floor.rooms[floor.bossRoom], d = r.doors[0]; return { room: r.index, x: r.cx + 0.5, y: r.cy + 0.5, from: d.toRoom }; });
  await page.evaluate(() => { window.seen.roomLocked.length = 0; });
  await stage('teleport', boss.from, { quiet: true, dx: 0.5, dy: 0.5 });
  await walk(boss, 3, [], 60000);
  await until(() => window.seen.roomLocked.length > 0);
  await check(11, 'the boss’s room shuts and the boss is named', await until(() => window.seen.bossIntro.length > 0, null, 8000), await page.evaluate(() => window.seen.bossIntro[0]?.id));
  await until(() => window.__kzs.world().actors.some((a) => a.alive && a.def?.archetype === 'boss'), null, 20000);
  await page.evaluate(() => { const w = window.__kzs.world(); window.reaper = setInterval(() => { for (const a of [...w.actors]) if (a !== w.player && a.alive && a.ai?.state !== 'dormant') w.killActor(a); }, 200); });
  await until(() => window.__kzs.world().interactables.some((i) => i.kind === 'exitPortal'), null, 40000);
  await page.evaluate(() => clearInterval(window.reaper));
  const portal = await page.evaluate(() => { const t = window.__kzs.world().interactables.find((i) => i.kind === 'exitPortal'); return t && { x: t.x, y: t.y }; });
  if (portal) { await walk(portal, 0.9); for (let i = 0; i < 8 && !(await page.evaluate(() => window.seen.floorComplete.length + window.seen.victory.length)); i++) await press('interact'); }
  await check(11, 'the way out opens and is taken', !!portal && await page.evaluate(() => window.seen.floorComplete.length + window.seen.victory.length === 1));
}
await check(PAD ? 12 : 13, 'no console error', errors.length === 0, errors.slice(0, 2).join(' | '));
await browser.close();
process.exit(failed ? 1 : 0);
