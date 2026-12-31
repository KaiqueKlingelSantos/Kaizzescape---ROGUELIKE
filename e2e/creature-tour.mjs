/**
 * Films common enemies in the game (docs/enemy-boss-overhaul/INIMIGOS_COMUNS.md): one blow at a time, or a whole pack.
 *
 *   node e2e/creature-tour.mjs --out <folder> [--biome crimson_citadel] [--shots thornling:thorn_swipe,blood_hound*3]
 *     [--dist dist] [--port N] [--zoom 2.2] [--away 1.6] [--every 0] [--frames 120] [--quality high] [--with blood_hound] [--hurt 0.3] [--watch]
 *
 * `name:attack` is one creature allowed only that attack; `name:attack*3` three of them. Without `:attack` they do as they
 * please. With `--every 0` (default) a shot is five stills: standing, half drawn, drawn, struck, recovering; else one still
 * every so many ticks. `--with` puts one ally beside them, `--hurt` leaves it that much health; `--watch`: the hero keeps aiming at the first one. Without `--shots`, every blow of every creature of the biome.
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
const OUT = path.resolve(arg('out', 'creature-tour')), PORT = Number(arg('port', 4396)), EVERY = Number(arg('every', 0)), FRAMES = Number(arg('frames', 120)), AWAY = Number(arg('away', 1.6));
const HOME = {
  forgotten_forest: ['thornling', 'sporecaster', 'duskstalker', 'barkhide', 'shaman', 'gloomwing', 'bramblebomb', 'lantern_stag'],
  abyssal_catacombs: ['lamplighter', 'carillon', 'crawler', 'crawler_half', 'echo_thief'],
  crimson_citadel: ['standard_bearer', 'shieldbearer', 'executioner', 'gargoyle', 'blood_hound'],
  arcane_ruins: ['wandering_glyph', 'prism_sentinel', 'bibliophage', 'paper_bird', 'scribe'],
  void_dimension: ['inverse_shard', 'light_devourer', 'unthreaded_weaver', 'broken_hourglass'],
};
mkdirSync(OUT, { recursive: true });
const server = spawn(process.execPath, [path.join(root, 'node_modules', 'vite', 'bin', 'vite.js'), 'preview', '--port', String(PORT), '--strictPort', '--bypass-lock', '--outDir', path.resolve(arg('dist', path.join(root, 'dist')))], { cwd: root, stdio: 'ignore' });
process.on('exit', () => server.kill());
for (let i = 0; i < 100; i++) { try { if ((await fetch(`http://localhost:${PORT}/`)).ok) break; } catch { /* not up yet */ } await new Promise((r) => setTimeout(r, 200)); }
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const errors = [];
let most = 0;
for (const biome of (arg('biome') ?? Object.keys(HOME).join(',')).split(',')) {
  const page = await browser.newPage({ viewport: { width: 640, height: 480 }, deviceScaleFactor: Number(arg('scale', 1)) });
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(e.message));
  const stage = (fn, ...a) => page.evaluate(([f, args]) => window.__kzs.stage[f](...args), [fn, a]);
  await page.goto(`http://localhost:${PORT}/?debug=1&seed=${arg('seed', 8919)}&biome=biome.${biome}`, { waitUntil: 'load' });
  await page.waitForFunction(() => !!window.__kzs?.stage, null, { timeout: 30000 });
  await page.addStyleTag({ content: '#ui, .hud, .toasts, .toast, .banner { display: none !important; }' });
  await stage('start', 'char.kaizz');
  await stage('freeze', true);
  await stage('quality', arg('quality', 'high'));
  await stage('setGod', true);
  await stage('teleport', 'boss', { quiet: true });
  await stage('zoom', Number(arg('zoom', 2.2)));
  await stage('script', {});
  const shots = arg('shots')?.split(',') ?? await page.evaluate((ids) => {
    const { stage, world } = window.__kzs, out = [];
    for (const id of ids) { const a = world().actorById(stage.spawn(`enemy.${id}`, 1, 0)); for (const k of a.def.attacks) out.push(`${id}:${k.id.slice(4)}`); world().despawnActor(a); }
    return out;
  }, HOME[biome]);
  for (const shot of shots) {
    const [, id, attack, n] = shot.match(/^(\w+)(?::(\w+))?(?:\*(\d+))?$/);
    if (arg('shots') && !HOME[biome].includes(id)) continue;
    const began = await page.evaluate(([id, attack, n, away, ally, hurt, watch]) => {
      const { stage, world } = window.__kzs, w = world(), room = w.floor.rooms[w.floor.bossRoom];
      for (const a of [...w.actors]) if (a.alive && a !== w.player) w.despawnActor(a);
      w.player.x = room.cx; w.player.y = room.cy + 1; w.player.vx = w.player.vy = 0;
      window.foes = [];
      for (let i = 0; i < n; i++) { const t = (i / n) * 6.283 * (n > 3 ? 1 : 0.5); window.foes.push(stage.spawn(`enemy.${id}`, Math.cos(t) * away - 0.5 * away, -Math.sin(t) * away - 0.8 * away)); }
      const of = () => window.foes.map((x) => w.actorById(x)).filter(Boolean);
      window.held = () => { const f = of()[0]; if (watch && f) stage.script({ aimDx: f.x - w.player.x, aimDy: f.y - w.player.y }); for (const a of of()) { a.hp = a.maxHp; if (attack) for (const k of a.def.attacks) a.ai.cooldowns.set(k.id, k.id === `atk.${attack}` && !window.done ? 0 : w.time + 99); } };
      if (ally) { const o = w.actorById(stage.spawn(`enemy.${ally}`, -1, -3)); o.hp = o.maxHp * hurt; }
      window.done = false;
      stage.step(70);
      if (!attack) return true;
      // Filmed where it stands: one that keeps its distance would never come near enough for its short blow.
      if (n === 1) of()[0].speedMul = 0;
      const first = of()[0];
      if (attack === 'mend') { const hurt = w.actorById(stage.spawn('enemy.thornling', 2, 2)); hurt.hp = 5; hurt.ai.state = 'dormant'; }
      return !!first;
    }, [id, attack ?? '', Number(n ?? 1), AWAY, arg('with', ''), Number(arg('hurt', 1)), process.argv.includes('--watch')]);
    let still = 0;
    const take = async () => {
      await page.evaluate(() => { const w = window.__kzs.world(), f = w.actors.find((a) => a.id === window.foes[0]); if (f?.alive) { window.__kzs.stage.look?.(); } return new Promise((r) => requestAnimationFrame(r)); });
      most = Math.max(most, await page.evaluate(() => window.__kzs.renderStats().calls));
      await page.screenshot({ path: path.join(OUT, `${id}-${attack ?? 'free'}-${String(still++).padStart(3, '0')}.png`) });
    };
    if (EVERY) {
      for (let f = 0; f < FRAMES; f += EVERY) { await take(); await page.evaluate((n) => { for (let i = 0; i < n; i++) { window.held(); window.__kzs.stage.step(1); } }, EVERY); }
    } else {
      await take();
      // Until the state asked for, at most ten seconds.
      const until = (what, k) => page.evaluate(([what, k]) => {
        const { stage, world } = window.__kzs;
        for (let i = 0; i < 600; i++) {
          const a = world().actors.find((x) => x.id === window.foes[0]);
          if (!a?.alive) return false;
          const s = a.ai;
          if (s.state === what && (what !== 'windup' || 1 - s.timer / s.attack.telegraph >= k)) { window.done = true; return true; }
          window.held(); stage.step(1);
        }
        return false;
      }, [what, k]);
      for (const [what, k] of [['windup', 0.5], ['windup', 0.93], ['active', 0]]) { if (!(await until(what, k))) console.log(`${shot}: no ${what} ${k}`); if (what === 'active') await page.evaluate(() => window.__kzs.stage.step(4)); await take(); }
      await page.evaluate(() => window.__kzs.stage.step(14));
      await take();
    }
    console.log(`${biome} ${shot}: ${still} stills${began ? '' : ' (nobody there)'}`);
  }
  await page.close();
}
console.log(`at most ${most} draw calls`);
if (errors.length) { console.log('ERRORS', errors.slice(0, 5)); process.exitCode = 1; }
await browser.close();
server.kill();
