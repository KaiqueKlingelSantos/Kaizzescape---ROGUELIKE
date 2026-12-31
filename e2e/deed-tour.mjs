// Relic deeds at work (docs/balance/RELIQUIAS_QUE_AGEM.md): each one set off by what a player does, frame by frame.
// Usage: npm run build && node e2e/deed-tour.mjs --out <folder> [--only bell,star,…] [--hero kaizz] [--biome forgotten_forest] [--dist folder] [--port n] [--reduce] [--zoom 1.7] [--full] [--preset medium]
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const { chromium } = createRequire(import.meta.url)('playwright');
const arg = (name, fallback) => { const i = process.argv.indexOf(`--${name}`); return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback; };
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.resolve(arg('out', path.join(root, 'e2e', 'artifacts', 'deeds')));
const PORT = Number(arg('port', '4198'));
const HERO = arg('hero', 'kaizz');
const BIOME = `biome.${arg('biome', 'forgotten_forest').replace(/^biome\./, '')}`;
mkdirSync(OUT, { recursive: true });

/** Relic; the foes around the hero; what sets the deed off (runs in the page, with `k` = __kzs and `ids` = the foes). */
const DEEDS = {
  dashRoot: { relic: 'thornheart', foes: [[2, 0], [3.4, 0.3], [2.6, 2]], act: 'dash' },
  bell: { relic: 'loomkeeper_seal', foes: [[1.8, 0], [-1.5, 1.4], [0.4, -2.2], [4.5, 1]], act: 'recharge' },
  star: { relic: 'star_anvil', foes: [[2.6, 0], [3.6, 0.8], [1, 2.5]], act: 'stagger' },
  unmake: { relic: 'wraith_mantle', foes: [[5, 0]], act: 'shots' },
  grail: { relic: 'crimson_grail', foes: [[1.8, 0.4], [-1.6, 1.2], [0.6, -2.2]], act: 'grail' },
  contagion: { relic: 'prism_core', foes: [[2, -1], [3.4, 1.4]], act: 'crit' },
  undertow: { relic: 'void_compass', foes: [[3, 0], [4.8, 1.6], [2, 2.6], [3.4, -2.8]], act: 'kill' },
  dashEcho: { relic: 'echo_choir', foes: [[4, 0], [4.8, 1]], act: 'echo' },
  emberTrail: { relic: 'ember_heart', foes: [[2, 0.2], [3.6, -0.2]], act: 'dash' },
  shatter: { relic: 'frost_lattice', foes: [[2.2, 0], [3.4, 0.6], [2.6, -1.4]], act: 'frozen' },
  recoil: { relic: 'titan_heart', foes: [[1.2, 0], [-1, 0.9], [0.2, -1.3]], act: 'hurt' },
  critDash: { relic: 'ashen_vow', foes: [[2.6, 0.4]], act: 'critKill' },
};
const ONLY = arg('only', Object.keys(DEEDS).join(',')).split(',');
/** Seconds after the act at which a picture is taken. */
const AT = arg('at', '0.05,0.18,0.34,0.5').split(',').map(Number);

const server = spawn(process.execPath, [path.join(root, 'node_modules', 'vite', 'bin', 'vite.js'), 'preview', '--port', String(PORT), '--strictPort', '--bypass-lock', '--outDir', path.resolve(arg('dist', path.join(root, 'dist')))], { cwd: root, stdio: 'ignore' });
process.on('exit', () => server.kill());
for (let i = 0; i < 100; i++) { try { if ((await fetch(`http://localhost:${PORT}/`)).ok) break; } catch { /* not up yet */ } await new Promise((r) => setTimeout(r, 200)); }
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const errors = [];
const page = await browser.newPage({ viewport: { width: 960, height: 540 }, deviceScaleFactor: Number(arg('dpr', '1')) });
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(e.message));
const stage = (fn, ...a) => page.evaluate(([f, args]) => window.__kzs.stage[f](...args), [fn, a]);

await page.goto(`http://localhost:${PORT}/?debug=1&seed=8919&biome=${BIOME}`, { waitUntil: 'load' });
await page.waitForFunction(() => !!window.__kzs?.stage, null, { timeout: 30000 });
await page.addStyleTag({ content: '.toasts, .toast, .banner, .prompt { display: none !important; }' });
if (process.argv.includes('--reduce')) await page.evaluate(() => { const p = window.__kzs.profile(); window.__kzs.patchProfile({ settings: { ...p.settings, reduceFlashing: true } }); });
await stage('heroReady', `char.${HERO}`);

for (const id of ONLY) {
  const d = DEEDS[id];
  await stage('start', `char.${HERO}`);
  const at = await page.evaluate(() => window.__kzs.world().biome.id);
  if (at !== BIOME) { console.error(`asked for ${BIOME}, the game opened ${at}`); process.exit(1); }
  await stage('freeze', true);
  await stage('quality', arg('preset', 'medium'));
  await stage('zoom', Number(arg('zoom', '1.7')));
  for (const [dx, dy] of d.foes) await stage('spawn', 'enemy.thornling', dx, dy);
  await stage('script', { aimDx: 4, aimDy: 0 });
  await stage('seconds', 1.2);
  await stage('dummies', 1e6);
  const said = await page.evaluate(([relic, act]) => {
    const { stage, world } = window.__kzs, w = world(), p = w.player;
    const foes = w.actors.filter((a) => a !== p && a.alive);
    w.run.addRelic(`relic.${relic}`);
    w.hitStopEnabled = false;
    w.ps.dashCharges = 2;
    window.__said = [];
    w.events.on('deed', (e) => window.__said.push(e.kind));
    const dash = { aimDx: 4, aimDy: 0, moveX: 1, moveY: 0, dashPressed: true };
    const still = { aimDx: 4, aimDy: 0 };
    if (act === 'dash') stage.script(dash);
    if (act === 'recharge') { w.ps.recharge = 0.03; stage.step(2); }
    if (act === 'stagger') { w.staggerActor(foes[0]); }
    if (act === 'shots') { stage.shots(5, 2.2, 0, 0.9); stage.step(1); stage.script(dash); }
    if (act === 'grail') { p.hp = p.maxHp; w.healPlayer(40); stage.step(30); w.ps.mana = 100; w.ps.recharge = w.ps.castCooldown = 0; stage.script({ ...still, castHeld: true }); }
    if (act === 'crit') { for (const s of ['burning', 'poisoned', 'cursed']) stage.inflict(foes[0].id, s, 4, 4); stage.step(1); stage.wound(foes[0].id, 0.0001, true); }
    if (act === 'kill') stage.wound(foes[0].id, 3);
    if (act === 'critKill') { w.ps.dashCharges = 0; stage.wound(foes[0].id, 3, true); }
    if (act === 'frozen') { for (const f of foes) stage.inflict(f.id, 'chilled', 4, 3); stage.step(1); stage.wound(foes[0].id, 3); }
    if (act === 'hurt') { p.invuln = 0; stage.setGod(false); stage.hurt(0.05, 1, 0); }
    if (act === 'echo') { w.ps.mana = 100; w.ps.recharge = w.ps.castCooldown = 0; stage.script({ ...still, castHeld: true }); stage.step(1); stage.script(still); stage.step(25); w.ps.castCooldown = 9; stage.script({ ...dash, moveX: 0, moveY: 1 }); }
    stage.step(1);
    stage.script(still);
    return window.__said.slice();
  }, [d.relic, d.act]);
  let t = 0;
  for (const [i, at] of AT.entries()) {
    await stage('step', Math.max(1, Math.round((at - t) * 60)));
    t = at;
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    await page.screenshot({ path: path.join(OUT, `${id}-${i}.png`), clip: process.argv.includes('--full') ? undefined : { x: 240, y: 70, width: 480, height: 400 } });
  }
  const all = await page.evaluate(() => window.__said);
  console.log(`${id}: said ${said.length ? said.join(' ') : '-'}; by the end ${all.join(' ') || 'NOTHING'}`);
  if (!all.length) errors.push(`${id}: the deed did not happen`);
}
await browser.close();
for (const e of errors) console.error(e);
process.exit(errors.length ? 1 : 0);
