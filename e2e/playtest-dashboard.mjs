// Playtest dashboard check: empty state, then a SYNTHETIC file through the file picker, at desktop and phone width.
// Usage: node e2e/playtest-dashboard.mjs      (starts its own dev server on port 4520 and stops it)
// The synthetic sessions are invented here, live only in this run and are labeled as such in every picture.
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
import path from 'node:path';

const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch {
  console.error('Playwright is not installed. Run: npm i -D playwright && npx playwright install chromium');
  process.exit(2);
}

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(root, 'docs', 'playtest');
const PORT = 4520;
const URL_ = `http://localhost:${PORT}/playtest.html`;
const SYNTHETIC = 'DADOS-SINTETICOS-teste-do-painel.json';
let failed = false;
const check = (name, ok, detail = '') => { if (!ok) failed = true; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`); };

// ------------------------------------------------------------------ synthetic data
let seed = 20260101;
const rnd = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 2 ** 32; };
const pick = (l) => l[Math.floor(rnd() * l.length)];
const BIOMES = [
  ['biome.forgotten_forest', 'enemy.warden', 0.3], ['biome.abyssal_catacombs', 'enemy.morvane', 0.5], ['biome.crimson_citadel', 'enemy.hemora', 0.65],
];
const HEROES = ['char.kaizz', 'char.kaizz', 'char.kaizz', 'char.brann', 'char.vessa'];
const SIGILS = ['sigil.spark_bolt', 'sigil.rune_burst', 'sigil.multishot', 'sigil.ricochet', 'sigil.homing', 'sigil.piercing'];
const RELICS = ['relic.ember_heart', 'relic.titan_heart', 'relic.mana_lotus', 'relic.second_breath', 'relic.glass_focus'];
const CAUSES = [
  { kind: 'enemy', id: 'enemy.thornling', element: 'nature', certainty: 'certain' }, { kind: 'ranged', id: null, element: 'arcane', certainty: 'unknown' },
  { kind: 'status', id: null, element: 'poison', certainty: 'certain' }, { kind: 'ranged', id: 'enemy.sporecaster', element: 'poison', certainty: 'inferred' },
];

function syntheticExport() {
  const sessions = [];
  const base = { v: 1, gameVersion: 'sintetico', revision: 1, end: 'closed', clean: true, device: { platform: 'desktop', width: 1920, height: 1080, pixelRatio: 1 }, settings: { quality: 'medium', locale: 'pt', uiScale: 1 }, inputs: ['kbm'], unlocks: [], roomsTrimmed: false };
  for (let p = 0; p < 14; p++) {
    const who = `${String(p + 1).padStart(2, '0')}-sintetico`;
    const runs = [];
    const attempts = {};
    let open = 1;
    let active = 0;
    let firstVictory = null;
    for (let i = 0; i < 6; i++) {
      const [biome, boss, danger] = BIOMES[Math.floor(rnd() * open)];
      const x = rnd();
      const result = x < 0.1 ? 'abandoned' : x < 0.1 + danger ? 'defeat' : 'victory';
      const metBoss = result === 'victory' || rnd() < 0.5;
      const seconds = 300 + rnd() * 900;
      active += seconds;
      attempts[biome] = (attempts[biome] ?? 0) + 1;
      const offered = [pick(SIGILS), pick(SIGILS), pick(SIGILS)];
      const relicsOffered = [pick(RELICS), pick(RELICS)];
      runs.push({
        id: `run-${who}-${i}`, number: i + 1, attempt: attempts[biome], hero: pick(HEROES), biome, traversal: false, startedAt: `2026-01-0${1 + (i % 3)}T10:0${i}:00.000Z`, endedAt: `2026-01-0${1 + (i % 3)}T10:3${i}:00.000Z`,
        result, reason: result === 'abandoned' ? pick(['menu', 'closed']) : null, activeSeconds: seconds, wallSeconds: seconds + 40, simSeconds: seconds * 0.8, floorsReached: 1, floorsTotal: 1,
        rooms: [{ floor: 1, index: 0, biome, type: 'start', seconds: 20, cleared: true, damage: 0 }], kills: 40, elites: 1,
        bosses: metBoss ? [{ id: boss, biome, floor: 1, outcome: result === 'victory' ? 'won' : result === 'defeat' ? 'lost' : 'left', seconds: 70, damage: 40 }] : [],
        relics: [relicsOffered[0]], sigils: offered, loom: [offered[0]], fusions: [], paths: [],
        offers: [{ kind: 'sigil', offered, taken: offered[0] }, { kind: 'relic', offered: relicsOffered, taken: relicsOffered[0] }], shopPurchases: 0, secrets: 0, flawlessRooms: 0, revives: 0, damage: [],
        defeat: result === 'defeat' ? { biome, floor: 1, roomType: metBoss ? 'boss' : pick(['combat', 'elite']), cause: pick(CAUSES), foes: [] } : null,
        context: { heroes: 1, biomesOpen: open, constellation: 0, hearthLevels: 0, clearedBefore: false },
      });
      if (result === 'victory') { firstVictory ??= active; open = Math.min(3, open + 1); }
    }
    const t = { owned: open, total: 20 };
    sessions.push({
      ...base, id: `session-${who}`, participant: who, group: 'ABC'[p % 3], build: 'human', startedAt: `2026-01-0${1 + (p % 9)}T10:00:00.000Z`,
      time: { play: active, menu: 200, hearth: 300, loading: 60, paused: 120, idle: 240, hidden: 90 }, runs,
      progress: { activeSeconds: active + 300, heroes: t, biomes: t, bosses: t, constellation: t, hearth: t, achievements: t, sigils: t, relics: t, share: 0.1 + rnd() * 0.2, biomeBest: {}, milestones: { firstVictory, firstTraversal: null, allHeroes: null, allBiomes: null, nearlyAll: null, full: null } },
    });
  }
  sessions.push({ ...base, id: 'session-bot', participant: 'robo-sintetico', group: null, build: 'automated', startedAt: '2026-01-01T09:00:00.000Z', time: { play: 60, menu: 0, hearth: 0, loading: 0, paused: 0, idle: 0, hidden: 0 }, runs: [], progress: null });
  return JSON.stringify({ format: 'kzs-playtest', version: 1, exportedAt: '2026-01-10T10:00:00.000Z', gameVersion: 'sintetico', trimmedSessions: 0, sessions });
}

/** Burned into the page before each picture, so a picture taken out of context cannot pass for player data. */
const caption = (page) => page.evaluate(() => {
  const el = document.createElement('p');
  el.textContent = 'DADOS SINTÉTICOS: números inventados para testar o painel. Não são de jogadores.';
  el.style.cssText = 'margin:0;padding:10px 16px;background:#ffb547;color:#0f0e16;font-weight:600;text-align:center';
  document.body.prepend(el);
});

// ------------------------------------------------------------------ run
const server = spawn(process.execPath, [path.join(root, 'node_modules', 'vite', 'bin', 'vite.js'), '--port', String(PORT), '--strictPort'], { cwd: root, stdio: ['ignore', 'ignore', 'pipe'] });
let serverErr = '';
server.stderr.on('data', (d) => { serverErr += d; });
process.on('exit', () => { try { server.kill(); } catch { /* already gone */ } });

let browser;
try {
  const end = Date.now() + 30000;
  let up = false;
  while (!up && Date.now() < end && server.exitCode === null) {
    try { up = (await fetch(URL_)).ok; } catch { await new Promise((r) => setTimeout(r, 250)); }
  }
  if (!up) throw new Error(`the dev server did not start: ${serverErr}`);
  browser = await chromium.launch();
  for (const [size, viewport] of [['1280', { width: 1280, height: 900 }], ['telefone', { width: 390, height: 844 }]]) {
    const page = await browser.newPage({ viewport });
    const errors = [];
    const outside = [];
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('request', (r) => { if (!/^(http:\/\/localhost:4520\/|data:|blob:)/.test(r.url())) outside.push(r.url()); });
    const fits = () => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
    await page.goto(URL_, { waitUntil: 'load' });
    await page.waitForSelector('.empty');
    await page.evaluate(() => document.fonts.ready);
    check(`${size}: the empty state explains how to get data`, (await page.textContent('.empty')).includes('Exportar arquivo do playtest'));
    check(`${size}: no filter or export without data`, !(await page.isVisible('.filters')) && !(await page.isVisible('.exports')));
    check(`${size}: the empty page fits the width`, await fits());
    await page.screenshot({ path: path.join(out, `painel-vazio-${size}.png`), fullPage: true });

    const json = syntheticExport();
    await page.setInputFiles('#files', [{ name: SYNTHETIC, mimeType: 'application/json', buffer: Buffer.from(json) }, { name: 'quebrado.json', mimeType: 'application/json', buffer: Buffer.from('{"a":') }]);
    await page.waitForSelector('.chart .bar');
    check(`${size}: a broken file is reported by name`, (await page.textContent('.messages')).includes('quebrado.json'));
    check(`${size}: every indicator has a card`, (await page.$$eval('.cards > section', (l) => l.map((x) => x.id))).join() === 'targets,outcomes,time,biomes,bosses,attempts,heroes,places,causes,sigils,relics,participants');
    check(`${size}: each card states its sample`, await page.$$eval('.cards > section', (l) => l.every((x) => /Amostra: \d/.test(x.querySelector('.sample')?.textContent ?? ''))));
    check(`${size}: the bot session is left out and said so`, (await page.textContent('.tiles')).includes('Participantes14') && (await page.textContent('.summary')).includes('automação'));
    check(`${size}: rows below the minimum say so`, (await page.locator('.lack, .left-out').count()) > 0 || (await page.textContent('.cards')).includes('Dados insuficientes'));
    check(`${size}: the page with data fits the width`, await fits());
    await page.evaluate(() => document.querySelector('.messages').replaceChildren());
    await caption(page);
    await page.screenshot({ path: path.join(out, `painel-SINTETICO-${size}.png`), fullPage: true });

    if (size === '1280') {
      await page.setInputFiles('#files', { name: 'copia.json', mimeType: 'application/json', buffer: Buffer.from(json) });
      await page.waitForFunction(() => document.querySelector('.summary').textContent.includes('repetidas'));
      check('the same sessions in a second file are not counted twice', (await page.textContent('.tiles')).includes('Participantes14'));
      await page.focus('#biomes .bar');
      check('keyboard focus opens the tooltip', await page.isVisible('.tip'));
      // In one step: the browser reports an opened table a moment later, and the filter must not depend on that.
      await page.evaluate(() => {
        document.querySelector('#biomes summary').click();
        const group = document.querySelector('.filters select');
        group.value = 'A'; group.dispatchEvent(new Event('change', { bubbles: true }));
      });
      check('the group filter applies, and an open table stays open', (await page.textContent('.tiles')).includes('Participantes5') && await page.$eval('#biomes details', (d) => d.open));
      check('five people are too few runs for a biome rate', (await page.textContent('#biomes')).includes('Dados insuficientes'));
      await page.click('text=Limpar filtros');
      await page.check('#automated');
      check('including automation shows the warning', await page.isVisible('.banner'));
      for (const [button, starts] of [['JSON unificado', '{'], ['sessions.csv', '\uFEFFsession;'], ['runs.csv', '\uFEFFrun;'], ['rooms.csv', '\uFEFFrun;']]) {
        const [d] = await Promise.all([page.waitForEvent('download'), page.click(`text="${button}"`)]);
        const text = readFileSync(await d.path(), 'utf8');
        check(`export ${button}`, text.startsWith(starts), `${d.suggestedFilename()}, ${text.length} characters`);
      }
      check('the dashboard writes nothing to storage', (await page.evaluate(() => localStorage.length)) === 0);
    }
    check(`${size}: no console error`, errors.length === 0, errors.join(' | '));
    check(`${size}: no request leaves the page`, outside.length === 0, outside.join(' '));
    await page.close();
  }
} catch (e) {
  check('the run finished', false, e.stack);
} finally {
  await browser?.close();
  server.kill();
}
process.exit(failed ? 1 : 0);
