// What is worn shows on the hero, in the real game (docs/equipment/VISUAL_PROJETO.md, request §11): every slot in every rarity, swaps,
// death and a new expedition, a new floor, a saved journey, and the equipment screen against the hero in the world.
// Usage: npm run build && node e2e/worn.mjs [--heroes kaizz,brann,…] [--dist folder] [--port n]
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const { chromium } = createRequire(import.meta.url)('playwright');
const arg = (name, fallback) => { const i = process.argv.indexOf(`--${name}`); return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback; };
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(arg('port', '4205'));
const HEROES = arg('heroes', 'kaizz,brann,vessa,orin,sefa,ilune').split(',');
const SLOTS = { head: ['vigil_hood', 'iron_brow', 'archivists_eye'], body: ['guardian_plate', 'arcanist_mantle', 'colossus_cage'], hands: ['quick_wraps', 'smith_grips', 'harvest_hands'], feet: ['hunter_boots', 'root_greaves', 'void_treads'], ring: ['harvest_ring', 'duelist_band', 'convergence'], neck: ['ember_locket', 'tidewater_charm', 'last_breath'] };
/** Software rendering is slow: the world is drawn small, and only the equipment screen at its real size. */
const SMALL = { width: 320, height: 200 };
const RARITIES = ['common', 'uncommon', 'rare', 'epic', 'legendary'];

const server = spawn(process.execPath, [path.join(root, 'node_modules', 'vite', 'bin', 'vite.js'), 'preview', '--port', String(PORT), '--strictPort', '--bypass-lock', '--outDir', path.resolve(arg('dist', path.join(root, 'dist')))], { cwd: root, stdio: 'ignore' });
process.on('exit', () => server.kill());
for (let i = 0; i < 100; i++) { try { if ((await fetch(`http://localhost:${PORT}/`)).ok) break; } catch { /* not up yet */ } await new Promise((r) => setTimeout(r, 200)); }
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
let failed = 0;
const check = (name, ok, detail = '') => { if (!ok) failed++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` (${detail})` : ''}`); };

for (const hero of HEROES) {
  const ctx = await browser.newContext({ viewport: SMALL }), id = `char.${hero}`;
  const errors = [];
  let page;
  const stage = (fn, ...a) => page.evaluate(([f, args]) => window.__kzs.stage[f](...args), [fn, a]);
  const frame = () => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  const wait = (fn, ...a) => page.waitForFunction(fn, a, { timeout: 25000 }).then(() => true, () => false);
  const open = async () => {
    page = await ctx.newPage();
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(`http://localhost:${PORT}/?debug=1&seed=8919`, { waitUntil: 'load' });
    await wait(() => !!window.__kzs?.stage);
    await stage('heroReady', id);
    await stage('quality', 'low');
  };
  /** Puts pieces on (or takes a slot off) by the game's own rules. */
  let serial = 0;
  const wear = (list) => page.evaluate((items) => { const r = window.__kzs.world().run; for (const it of items) { r.findGear(it); r.equip(it); } }, list.map(([def, rarity]) => ({ uid: `t.${serial++}`, def: `gear.${def}`, rarity, temper: 0, rolls: [] })));
  /** What the rules say is worn, and what the hero is drawn with. */
  const both = () => page.evaluate(() => {
    const w = window.__kzs.world().run.worn, d = window.__kzs.dressed();
    return { rules: Object.entries(w).filter(([s, it]) => s !== 'weapon' && it).map(([, it]) => `${it.def}:${it.rarity}`).sort().join(), drawn: d.world.map((o) => [...o.pieces].sort().join()).join('|'), figure: d.figure.map((o) => [...o.pieces].sort().join()).join('|'), triangles: d.world[0]?.triangles ?? 0 };
  });
  const same = async (name) => { await frame(); const b = await both(); check(`${hero}: ${name}`, b.rules === b.drawn, b.rules === b.drawn ? '' : `rules ${b.rules} · drawn ${b.drawn}`); return b; };

  await open();
  await stage('start', id);
  await stage('setGod', true);
  await same('sets out in the clothes of the hero');

  const cost = () => page.evaluate(() => { const s = window.__kzs.renderStats(); return [s.calls, s.triangles]; });
  const plain = await cost();
  let wrong = '';
  for (const [slot, defs] of Object.entries(SLOTS)) for (const def of defs) for (const rarity of RARITIES) {
    await wear([[def, rarity]]);
    await frame();
    const b = await both();
    if (b.rules !== b.drawn || !b.drawn.includes(`gear.${def}:${rarity}`)) wrong += ` ${slot}/${def}/${rarity}`;
  }
  check(`${hero}: 18 pieces in 5 rarities, each on the hero one frame later`, !wrong, wrong);

  const stats = () => page.evaluate(() => { const s = window.__kzs.renderStats(); return [s.geometries, s.textures, s.programs]; });
  const before = await stats();
  for (let k = 0; k < 12; k++) { await wear([['iron_brow', RARITIES[k % 5]], ['guardian_plate', RARITIES[(k + 1) % 5]], ['smith_grips', RARITIES[(k + 2) % 5]]]); await frame(); }
  await wear([['archivists_eye', 'legendary'], ['colossus_cage', 'legendary'], ['harvest_hands', 'legendary'], ['void_treads', 'legendary'], ['convergence', 'legendary'], ['last_breath', 'legendary']]);
  await frame();
  const after = await stats();
  check(`${hero}: 36 swaps leave nothing behind`, after.every((n, i) => n <= before[i] + 2), `geometries, textures, programs ${before} → ${after}`);
  await same('a whole legendary set');
  const full = await cost();
  check(`${hero}: a whole set is one mesh more, seen and in shadow`, full[0] - plain[0] <= 3, `draws ${plain[0]} → ${full[0]}, triangles ${plain[1]} → ${full[1]}`);

  await page.evaluate(() => window.__kzs.world().run.unequip('head'));
  const bare = await same('a piece taken off goes at once');
  check(`${hero}: and it is off`, !bare.drawn.includes('archivists_eye'));

  // Found on the floor: the figure beside it has it on before the hero does, and the hero from the moment it is taken.
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.evaluate(() => window.__kzs.debugLoot({ offer: { kind: 'gearDrop', gear: [{ uid: 't.find', def: 'gear.iron_brow', rarity: 'epic', temper: 0, rolls: [] }] } }));
  if (await wait(() => !!document.querySelector('.gear-find .figure-live.drawn'))) {
    await page.waitForTimeout(400);
    let b = await both();
    check(`${hero}: a piece found is tried on beside its card`, b.figure.includes('iron_brow:epic') && !b.drawn.includes('iron_brow'), b.figure);
    await page.click('.gear-find [data-act="wear"]');
    await page.waitForTimeout(400);
    b = await both();
    check(`${hero}: collected and worn`, b.rules === b.drawn && b.drawn.includes('iron_brow:epic'), b.drawn);
  } else check(`${hero}: a piece found opens with the hero beside it`, false);
  await page.setViewportSize(SMALL);

  await stage('finish', true);
  check(`${hero}: the next floor`, await wait(() => { const s = window.__kzs.state(); return s.floor === 1; }), JSON.stringify(await page.evaluate(() => { const s = window.__kzs.state(); return [s.state, s.floor, s.biome]; })));
  await page.waitForTimeout(500);
  await same('the clothes come along to the next scene');

  // Closed in the middle of a journey, opened again, continued.
  const kept = (await both()).rules;
  await page.close({ runBeforeUnload: true });
  await open();
  if (await wait(() => !!document.querySelector('.shown #btn-continue'))) {
    await page.click('#btn-continue');
    await wait(() => { const s = window.__kzs.state(); return s.state === 'run' && s.demo === false; });
    await page.waitForTimeout(800);
    const b = await same('a saved journey opens with its clothes on');
    check(`${hero}: the very same clothes`, b.rules === kept, kept);
  } else check(`${hero}: a saved journey is offered`, false);

  // Beaten, then home and out again with what the arsenal holds.
  await page.evaluate((hid) => window.__kzs.patchProfile({ arsenal: { items: [['w.1', 'iron_brow', 'rare'], ['w.2', 'arcanist_mantle', 'epic'], ['w.3', 'root_greaves', 'uncommon'], ['w.4', 'archivists_eye', 'legendary']].map(([uid, d, rarity]) => ({ uid, def: `gear.${d}`, rarity, temper: 0, rolls: [] })), filings: 0, serial: 9, loadouts: { [hid]: { head: 'w.1', body: 'w.2', feet: 'w.3' } } } }), id);
  await stage('finish', false);
  await page.waitForTimeout(1500);
  await stage('hearth', id);
  await page.waitForTimeout(500);
  const home = await same('after a defeat, home in what the arsenal holds');
  check(`${hero}: which is what the loadout says`, home.rules.includes('iron_brow') && home.rules.includes('arcanist_mantle') && home.rules.includes('root_greaves'), home.rules);

  // The equipment screen: a piece looked at is tried on by the figure alone; worn, both have it.
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.keyboard.press('Tab');
  if (await wait(() => !!document.querySelector('.wardrobe .figure-live.drawn'))) {
    await page.click('.gear-pack [data-uid="w.4"]');
    await page.waitForTimeout(500);
    let b = await both();
    check(`${hero}: the figure tries on what is looked at`, b.figure.includes('archivists_eye') && !b.drawn.includes('archivists_eye'), b.figure);
    await page.click('[data-act="wear"]');
    await page.waitForTimeout(500);
    b = await both();
    check(`${hero}: worn, the figure, the hero and the rules agree`, b.figure === b.rules && b.drawn === b.rules && b.rules.includes('archivists_eye'), `${b.figure} · ${b.drawn}`);
  } else check(`${hero}: the figure is drawn`, false);
  check(`${hero}: no errors`, errors.length === 0, errors.slice(0, 3).join(' | '));
  await ctx.close();
}
await browser.close();
server.kill();
console.log(failed ? `${failed} FAILED` : 'ALL PASSED');
process.exit(failed ? 1 : 0);
