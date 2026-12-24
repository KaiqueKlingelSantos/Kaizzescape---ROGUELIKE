import '@fontsource/cinzel/600.css';
import '@fontsource/inter/400.css';
import '@fontsource/inter/600.css';
import './dashboard.css';
import { h } from '../../ui/dom';
import { browserStore, download } from '../browser';
import { roomsCsv, runsCsv, sessionsCsv, toExport, toJson, type CsvStyle } from '../exporter';
import { computeMetrics, mergeSessions, NO_FILTER, TRAVERSAL_KEY, type Filter } from '../metrics';
import { GROUP_CODES, readExport, type ExportProblem, type GroupCode, type SessionRecord } from '../schema';
import { PlaytestStore } from '../store';
import { drawCharts, renderCards } from './cards';
import { mountTooltip } from './charts';
import { count, nameOf, num, type Unit } from './labels';

/** The organizer's page. Everything is read, computed and exported in this browser; it never writes to storage. */
interface Source { name: string; sessions: SessionRecord[]; dropped: number; trimmed: number }

const SESSIONS: Unit = ['sessão', 'sessões'];
const PROBLEMS: Readonly<Record<ExportProblem, string>> = {
  json: 'não é um arquivo JSON válido (pode ter sido cortado no envio)',
  format: 'não é um arquivo exportado pelo playtest do Kaizzescape',
  version: 'foi gerado por uma versão mais nova do jogo; abra com o painel dessa versão',
};

let local: Source = readLocal();
const files: Source[] = [];
let filter: Filter = { ...NO_FILTER };
let merged = mergeSessions([]);

function readLocal(): Source {
  const store = new PlaytestStore(browserStore());
  return { name: 'Este navegador', sessions: store.sessions(), dropped: 0, trimmed: store.trimmed };
}

// ------------------------------------------------------------------ data in
const messages = h('div', { class: 'messages', role: 'status' });

async function addFiles(list: Iterable<File>): Promise<void> {
  messages.replaceChildren();
  for (const f of list) {
    let text: string;
    try { text = await f.text(); } catch { say(`${f.name}: não foi possível ler o arquivo.`); continue; }
    const r = readExport(text);
    if (!r.ok) { say(`${f.name}: ${PROBLEMS[r.problem]}.`); continue; }
    // The same name again is a newer copy of the same file.
    const at = files.findIndex((x) => x.name === f.name);
    const source = { name: f.name, sessions: r.data.sessions, dropped: r.dropped, trimmed: r.data.trimmedSessions };
    if (at >= 0) files[at] = source; else files.push(source);
    if (r.dropped > 0) say(`${f.name}: ${count(r.dropped, SESSIONS)} com defeito ficaram de fora.`);
  }
  refresh();
}

function say(text: string): void {
  messages.append(h('p', null, h('span', { 'aria-hidden': 'true' }, '⚠ '), text));
}

// ------------------------------------------------------------------ controls
const picker = h('input', { type: 'file', id: 'files', accept: '.json,application/json', multiple: true, class: 'visually-hidden' });
picker.addEventListener('change', () => { const l = [...(picker.files ?? [])]; picker.value = ''; void addFiles(l); });

const sourceList = h('ul', { class: 'sources' });
const summary = h('p', { class: 'summary' });

function select(label: string, onChange: (v: string) => void): { field: HTMLElement; set(options: Array<[string, string]>, value: string): void } {
  const el = h('select', { onchange: () => onChange(el.value) });
  return {
    field: h('label', { class: 'field' }, h('span', { text: label }), el),
    set(options, value) {
      el.replaceChildren(...options.map(([v, text]) => h('option', { value: v }, text)));
      el.value = value;
    },
  };
}

const update = (part: Partial<Filter>) => { filter = { ...filter, ...part }; render(); };
const groupSel = select('Grupo', (v) => update({ group: (v || null) as GroupCode | null }));
const versionSel = select('Versão', (v) => update({ version: v || null }));
const heroSel = select('Herói', (v) => update({ hero: v || null }));
const biomeSel = select('Bioma', (v) => update({ biome: v || null }));
const autoBox = h('input', { type: 'checkbox', id: 'automated', onchange: () => update({ includeAutomated: autoBox.checked }) });
const clearButton = h('button', { type: 'button', class: 'quiet', onclick: () => { filter = { ...NO_FILTER }; refresh(); } }, 'Limpar filtros');

let csvStyle: CsvStyle = 'br';
const styleSel = select('Formato do CSV', (v) => { csvStyle = v as CsvStyle; });
styleSel.set([['br', 'Planilha em português (; e vírgula)'], ['intl', 'Internacional (, e ponto)']], csvStyle);

function exportButton(label: string, run: () => void): HTMLButtonElement {
  return h('button', { type: 'button', onclick: run }, label);
}
/** Spreadsheets read accents correctly only with the byte order mark. */
const csv = (name: string, make: (s: SessionRecord[], style: CsvStyle) => string) =>
  exportButton(name, () => download(name, `\uFEFF${make(merged.sessions, csvStyle)}`, 'text/csv;charset=utf-8'));
const exportButtons = [
  exportButton('JSON unificado', () => {
    const at = new Date().toISOString();
    const trimmed = [local, ...files].reduce((n, s) => n + s.trimmed, 0);
    download(`kaizzescape-playtest-unificado-${at.slice(0, 10)}.json`, toJson(toExport(merged.sessions, { at, gameVersion: 'merged', trimmed })));
  }),
  csv('sessions.csv', sessionsCsv), csv('runs.csv', runsCsv), csv('rooms.csv', roomsCsv),
];

// ------------------------------------------------------------------ page
const banner = h('div', { class: 'banner', role: 'note', hidden: true });
const cards = h('div', { class: 'cards' });
const filters = h('section', { class: 'filters', 'aria-label': 'Filtros' },
  groupSel.field, versionSel.field, heroSel.field, biomeSel.field,
  h('label', { class: 'check', for: 'automated' }, autoBox, h('span', null, 'Incluir sessões automatizadas')), clearButton);
const exports = h('section', { class: 'panel exports', 'aria-labelledby': 'export-title' },
  h('h2', { id: 'export-title', text: 'Exportar' }),
  h('p', null, 'Tudo o que está carregado, sem repetições. Os filtros não mudam o arquivo; a coluna “build” separa pessoas de automação.'),
  h('div', { class: 'row' }, ...exportButtons, styleSel.field));

document.getElementById('app')!.append(
  h('header', null,
    h('p', { class: 'brand', text: 'KAIZZESCAPE' }),
    h('h1', { text: 'Painel do playtest' }),
    h('p', { class: 'lead', text: 'Página do organizador. Os arquivos são lidos neste navegador e nada é enviado.' })),
  h('main', null,
    h('section', { class: 'panel data', 'aria-labelledby': 'data-title' },
      h('h2', { id: 'data-title', text: 'Dados' }),
      h('div', { class: 'row' }, picker, h('label', { class: 'button', for: 'files' }, 'Abrir arquivos exportados'),
        h('button', { type: 'button', onclick: () => { local = readLocal(); refresh(); } }, 'Reler este navegador'),
        h('span', { class: 'hint', text: 'ou solte os arquivos .json em qualquer ponto da página' })),
      messages, sourceList, summary),
    filters, banner, cards, exports));
mountTooltip();

let dragging = 0;
const drag = (on: boolean) => document.body.classList.toggle('dropping', on);
window.addEventListener('dragenter', (e) => { e.preventDefault(); dragging++; drag(true); });
window.addEventListener('dragover', (e) => e.preventDefault());
window.addEventListener('dragleave', () => { dragging = Math.max(0, dragging - 1); if (dragging === 0) drag(false); });
window.addEventListener('drop', (e) => { e.preventDefault(); dragging = 0; drag(false); void addFiles([...(e.dataTransfer?.files ?? [])]); });

new ResizeObserver(() => drawCharts(cards)).observe(cards);

/** The data changed: merge again and offer the filter values it contains. */
function refresh(): void {
  merged = mergeSessions([local.sessions, ...files.map((f) => f.sessions)]);
  sourceList.replaceChildren(...[local, ...files].map((s) => h('li', null,
    h('b', { text: s.name }), h('span', { text: s.sessions.length ? count(s.sessions.length, SESSIONS) : 'nenhuma sessão' }),
    s.trimmed > 0 && h('span', { class: 'hint', text: `${count(s.trimmed, SESSIONS)} antigas já tinham sido descartadas por espaço` }),
    s !== local && h('button', { type: 'button', class: 'quiet', 'aria-label': `Remover ${s.name}`, onclick: () => { files.splice(files.indexOf(s), 1); refresh(); } }, 'Remover'))));
  const all = merged.sessions;
  const runs = all.flatMap((s) => s.runs);
  const options = (values: Array<string | null>, any: string, name: (v: string) => string): Array<[string, string]> =>
    [['', any], ...[...new Set(values.filter((v): v is string => v !== null))].map((v): [string, string] => [v, name(v)]).sort((a, b) => a[1].localeCompare(b[1], 'pt-BR'))];
  const keep = <T extends string>(v: T | null, o: Array<[string, string]>): T | null => (v !== null && o.some(([x]) => x === v) ? v : null);
  const versions = options(all.map((s) => s.gameVersion), 'Todas', (v) => v);
  const heroes = options(runs.map((r) => r.hero), 'Todos', nameOf);
  const biomes = options(runs.map((r) => (r.traversal ? TRAVERSAL_KEY : r.biome)), 'Todos', nameOf);
  filter = { ...filter, version: keep(filter.version, versions), hero: keep(filter.hero, heroes), biome: keep(filter.biome, biomes) };
  groupSel.set([['', 'Todos'], ...GROUP_CODES.map((g): [string, string] => [g, `Grupo ${g}`])], filter.group ?? '');
  versionSel.set(versions, filter.version ?? '');
  heroSel.set(heroes, filter.hero ?? '');
  biomeSel.set(biomes, filter.biome ?? '');
  autoBox.checked = filter.includeAutomated;
  filters.hidden = exports.hidden = all.length === 0;
  render();
}

function render(): void {
  const m = computeMetrics(merged.sessions, filter);
  clearButton.hidden = JSON.stringify(filter) === JSON.stringify(NO_FILTER);
  const notes: string[] = [];
  if (merged.duplicates > 0) notes.push(`${num(merged.duplicates)} ${merged.duplicates === 1 ? 'cópia repetida foi ignorada' : 'cópias repetidas foram ignoradas'}.`);
  if (m.automatedSessions > 0 && !filter.includeAutomated) notes.push(`${count(m.automatedSessions, SESSIONS)} de automação (testes e robôs) fora da conta.`);
  summary.textContent = notes.join(' ');
  banner.hidden = !(filter.includeAutomated && m.automatedSessions > 0);
  banner.replaceChildren(h('b', { text: '⚠ Inclui automação. ' }), `${count(m.automatedSessions, SESSIONS)} de robôs e testes estão somadas: estes números não descrevem jogadores.`);
  renderCards(cards, m, merged.sessions, filter);
  drawCharts(cards);
}

refresh();
