import { h } from '../../ui/dom';
import type { Filter, ItemRow, Metrics, Rate, Sample } from '../metrics';
import { MILESTONES, TIME_BUCKETS, type SessionRecord } from '../schema';
import { compareTargets } from '../targets';
import { barChart, niceTicks, segmentedBar, type Bar, type BarOptions } from './charts';
import { BUCKETS, causeName, count, duration, MILESTONE_NAMES, missingText, nameOf, num, pct, persons, roomName, RUNS, sampleText, TARGET_NAMES, VERDICTS, type Unit } from './labels';

/** The cards of the dashboard: each one carries its sample, says when there is too little data, and has its table. */
type Cell = string | Node;
type Draw = (width: number) => Node;
const slots = new WeakMap<Element, { draw: Draw; width: number }>();
/** Tables the reader opened stay open when a filter changes. */
const opened = new Set<string>();

const FIGHTS: Unit = ['encontro', 'encontros'];
const DEFEATS: Unit = ['derrota', 'derrotas'];
const OFFERS: Unit = ['oferta', 'ofertas'];
const TOP = 10;

/** A chart is drawn once its card is in the page and has a width, and again when that width changes. */
export function drawCharts(root: HTMLElement): void {
  for (const el of root.querySelectorAll('.plot')) {
    const s = slots.get(el);
    const width = Math.floor(el.clientWidth);
    if (!s || width === 0 || width === s.width) continue;
    s.width = width;
    el.replaceChildren(s.draw(width));
  }
}

function plot(draw: Draw): HTMLElement {
  const el = h('div', { class: 'plot' });
  slots.set(el, { draw, width: 0 });
  return el;
}

function table(caption: string, head: string[], rows: Cell[][]): HTMLElement {
  return h('div', { class: 'scroll', tabindex: 0, role: 'region', 'aria-label': caption },
    h('table', null, h('caption', { class: 'visually-hidden', text: caption }),
      h('thead', null, h('tr', null, ...head.map((t) => h('th', { scope: 'col', text: t })))),
      h('tbody', null, ...rows.map((r) => h('tr', null, ...r.map((c, i) => (i === 0 ? h('th', { scope: 'row' }, c) : h('td', null, c))))))));
}

function details(id: string, content: HTMLElement): HTMLElement {
  return h('details', { open: opened.has(id), 'data-table': id }, h('summary', null, 'Ver tabela'), content);
}

/** Read from the page itself: the browser announces an opened table a moment later, after a quick filter has redrawn it. */
function rememberOpened(root: HTMLElement): void {
  for (const d of root.querySelectorAll<HTMLDetailsElement>('details[data-table]')) { if (d.open) opened.add(d.dataset.table!); else opened.delete(d.dataset.table!); }
}

function card(o: { id: string; title: string; question: string; sample?: string; wide?: boolean }, ...body: Array<Node | null | false>): HTMLElement {
  return h('section', { class: o.wide ? 'card wide' : 'card', 'aria-labelledby': `c-${o.id}`, id: o.id },
    h('h2', { id: `c-${o.id}`, text: o.title }), h('p', { class: 'question', text: o.question }), o.sample !== undefined && h('p', { class: 'sample', text: `Amostra: ${o.sample}` }), ...body);
}

function insufficient(s: Sample, u: Unit | null): HTMLElement {
  return h('div', { class: 'lack' }, h('b', { text: 'Dados insuficientes' }), h('span', { text: `${missingText(s, u)} (mínimo).` }));
}

/** What a chart left out for lack of data, so an absent bar is never read as a zero. */
function missing(rows: Array<{ name: string; s: Sample }>, u: Unit | null): HTMLElement | null {
  if (rows.length === 0) return null;
  return h('div', { class: 'left-out' }, h('b', { text: 'Dados insuficientes:' }),
    h('ul', null, ...rows.slice(0, TOP).map((r) => h('li', { text: `${r.name}: ${missingText(r.s, u)}` })), rows.length > TOP && h('li', { text: `e mais ${rows.length - TOP} (na tabela)` })));
}

const PERCENT = (title: string): BarOptions => ({ max: 1, ticks: () => [0, 0.25, 0.5, 0.75, 1], tickText: (v) => pct(v), title });
const COUNT = (title: string): BarOptions => ({ ticks: (max) => niceTicks(max).filter((v) => Number.isInteger(v)), tickText: num, title });

const interval = (r: Rate) => (r.sufficient && r.low !== null && r.high !== null ? `${pct(r.low)} a ${pct(r.high)}` : '—');
const shown = (r: Rate) => (r.sufficient ? pct(r.rate) : 'insuficiente');

/** One rate per row, with its interval; rows without enough data go below the chart. */
function rateBody(title: string, rows: Array<{ name: string; r: Rate }>, u: Unit, verb: string): Array<Node | null> {
  const ok = rows.filter((x) => x.r.sufficient);
  const bars = ok.map(({ name, r }): Bar => ({
    label: name, value: r.rate!, text: pct(r.rate), detail: `${num(r.hits)} ${verb} em ${sampleText(r, u)} · intervalo de 95 %: ${interval(r)}`, low: r.low!, high: r.high!,
  }));
  return [ok.length ? plot((w) => barChart(bars, w, PERCENT(title))) : null, missing(rows.filter((x) => !x.r.sufficient).map((x) => ({ name: x.name, s: x.r })), u)];
}

function empty(filtered: boolean): HTMLElement {
  if (filtered) return h('section', { class: 'card wide empty' }, h('h2', { text: 'Nenhuma sessão com estes filtros' }), h('p', { text: 'Mude ou limpe os filtros acima.' }));
  return h('section', { class: 'card wide empty' },
    h('h2', { text: 'Ainda não há dados de jogadores' }),
    h('p', { text: 'Este painel só mostra sessões reais. Nada aqui é exemplo ou simulação. Para obter dados:' }),
    h('ol', null,
      h('li', { text: 'Entregue a versão de playtest do jogo a cada participante.' }),
      h('li', { text: 'Na primeira abertura, o jogo pergunta se pode registrar as sessões. Só há dados de quem concordar.' }),
      h('li', { text: 'Ao terminar, a pessoa abre Configurações → Jogabilidade → Exportar arquivo do playtest e entrega o arquivo a você.' }),
      h('li', { text: 'Abra aqui todos os arquivos recebidos, de uma vez ou aos poucos. Repetições são descartadas.' })),
    h('p', { text: 'Se alguém jogou neste mesmo navegador e endereço, os dados já aparecem sem arquivo.' }));
}

export function renderCards(root: HTMLElement, m: Metrics, all: readonly SessionRecord[], f: Filter): void {
  rememberOpened(root);
  if (m.sessions === 0) {
    root.replaceChildren(empty(all.some((s) => s.build === 'human')));
    return;
  }
  const byRun = f.hero !== null || f.biome !== null;
  const aboutPeople = byRun ? ' Este quadro ignora os filtros de herói e bioma.' : '';
  root.replaceChildren(
    tiles(m), targets(m, aboutPeople), outcomes(m), time(m, byRun),
    ...rates(m), attempts(m, byRun), heroes(m), ...deaths(m),
    items('sigils', 'Sigilos', 'sigilo', 'no Tear', m.sigils), items('relics', 'Relíquias', 'relíquia', 'na partida', m.relics),
    participants(all, f, m),
  );
}

// ------------------------------------------------------------------ cards
function tiles(m: Metrics): HTMLElement {
  const tile = (label: string, value: string, note: string) => h('div', { class: 'tile' }, h('dt', { text: label }), h('dd', null, h('strong', { text: value }), h('span', { text: note })));
  const lack = (label: string, s: Sample, u: Unit | null) => h('div', { class: 'tile lacking' }, h('dt', { text: label }), h('dd', null, h('strong', { text: 'Dados insuficientes' }), h('span', { text: missingText(s, u) })));
  const first = m.milestones.firstVictory;
  const L = m.runLength;
  return h('dl', { class: 'tiles wide' },
    tile('Participantes', num(m.participants), 'códigos diferentes, sem nome'),
    tile('Sessões', num(m.sessions), 'cada abertura do jogo'),
    tile('Partidas encerradas', num(m.runs), m.running ? `e ${num(m.running)} em andamento` : 'vitórias, derrotas e abandonos'),
    L.sufficient ? tile('Duração da partida', duration(L.median), `mediana · média ${duration(L.mean)} · ${sampleText(L, RUNS)}, sem abandonos`) : lack('Duração da partida', L, RUNS),
    !first.sufficient ? lack('Tempo até a 1ª vitória', first, null)
      : tile('Tempo até a 1ª vitória', first.meanOfReached === null ? 'Ninguém venceu' : duration(first.meanOfReached), `média de ${persons(first.reached)} que venceram · ${persons(first.notYet)} ainda não`),
    m.progress.sufficient ? tile('Progresso médio', pct(m.progress.mean), `de tudo que se desbloqueia · mediana ${pct(m.progress.median)} · ${persons(m.progress.n)}`) : lack('Progresso médio', m.progress, null));
}

function targets(m: Metrics, note: string): HTMLElement {
  const rows = compareTargets(m).map((t): Cell[] => {
    const v = VERDICTS[t.verdict];
    const n = TARGET_NAMES[t.target.id];
    return [h('span', { class: 'two' }, h('b', { text: n.name }), h('small', { text: n.how })), h('span', { class: `verdict ${t.verdict}` }, h('i', { 'aria-hidden': 'true', text: v.icon }), v.text),
      `${duration(t.target.min)} a ${duration(t.target.max)}`, t.sample.sufficient ? duration(t.value) : '—',
      // Enough people and still no verdict: say that they have not got there yet.
      !t.sample.sufficient ? missingText(t.sample, null) : t.verdict === 'insufficient' ? `${persons(t.sample.n)}, menos da metade chegou lá` : persons(t.sample.n)];
  });
  const milestones = MILESTONES.map((k): Cell[] => {
    const t = m.milestones[k];
    return [MILESTONE_NAMES[k], num(t.reached), num(t.notYet), t.sufficient ? duration(t.meanOfReached) : 'insuficiente', t.sufficient ? duration(t.median) : 'insuficiente', duration(t.longestWithout)];
  });
  return card({ id: 'targets', wide: true, title: 'Hipóteses de duração', question: `São palpites iniciais do dono do jogo, não medições nem metas. Tempo ativo: jogando ou no Lar, sem menus, pausas e ausências.${note}`, sample: persons(m.milestones.firstVictory.n) },
    table('Hipóteses de duração comparadas com os dados', ['Marco', 'Situação', 'Hipótese', 'Medido (mediana)', 'Amostra'], rows),
    h('h3', { text: 'Quando cada marco é alcançado' }),
    table('Tempo ativo até cada marco', ['Marco', 'Alcançaram', 'Ainda não', 'Média de quem alcançou', 'Mediana de todos', 'Maior tempo sem alcançar'], milestones),
    h('p', { class: 'foot', text: 'A média conta só quem chegou lá e por isso parece mais rápida do que é. A mediana inclui quem ainda não chegou (Kaplan–Meier) e fica em “—” enquanto menos da metade tiver chegado. Só entram pessoas registradas desde a primeira partida.' }));
}

function outcomes(m: Metrics): HTMLElement {
  const { victory, defeat, abandoned } = m.outcomes;
  const parts = [{ label: 'Vitória', r: victory, cls: 's1' }, { label: 'Derrota', r: defeat, cls: 's2' }, { label: 'Abandono', r: abandoned, cls: 's3' }];
  const { menu, closed, stopped } = m.reasons;
  return card({ id: 'outcomes', title: 'Como as partidas terminam', question: 'Conclusão, derrota e abandono.', sample: sampleText(victory, RUNS) },
    victory.sufficient ? plot((w) => segmentedBar(parts.map((p) => ({ label: p.label, value: p.r.hits, text: `${count(p.r.hits, RUNS)} · intervalo de 95 %: ${interval(p.r)}`, cls: p.cls })), w, 'Como as partidas terminam')) : insufficient(victory, RUNS),
    h('p', { class: 'foot', text: `Abandonos: ${num(menu)} pelo menu de pausa, ${num(closed)} fechando o jogo, ${num(stopped)} ao desligar o registro.` }),
    details('outcomes', table('Resultados das partidas', ['Resultado', 'Partidas', 'Taxa', 'Intervalo de 95 %'], parts.map((p) => [p.label, num(p.r.hits), shown(p.r), interval(p.r)]))));
}

function time(m: Metrics, byRun: boolean): HTMLElement {
  const total = TIME_BUCKETS.reduce((n, b) => n + m.time[b], 0);
  const rows = TIME_BUCKETS.map((b) => ({ name: BUCKETS[b], s: m.time[b] })).sort((a, b) => b.s - a.s);
  const share = (s: number) => (total > 0 ? s / total : 0);
  return card({ id: 'time', title: 'Onde o tempo é gasto', question: `Soma de todas as sessões: ${duration(total)}.${byRun ? ' Conta a sessão inteira em que houve partida com estes filtros.' : ''}`, sample: `${count(m.sessions, ['sessão', 'sessões'])} de ${persons(m.participants)}` },
    plot((w) => barChart(rows.map((r) => ({ label: r.name, value: share(r.s), text: pct(share(r.s)), detail: duration(r.s) })), w, PERCENT('Onde o tempo é gasto'))),
    details('time', table('Tempo por situação', ['Situação', 'Tempo', 'Parte'], rows.map((r) => [r.name, duration(r.s), pct(share(r.s))]))));
}

function rates(m: Metrics): HTMLElement[] {
  const biomes = m.biomes.map((b) => ({ name: nameOf(b.key), r: b.defeat }));
  const bosses = m.bosses.map((b) => ({ name: nameOf(b.id), r: b.lost }));
  return [
    card({ id: 'biomes', title: 'Derrota por bioma', question: 'Partidas perdidas entre as encerradas. O traço claro é a incerteza: se dois traços se cruzam, a diferença pode ser acaso.', sample: sampleText(m.outcomes.defeat, RUNS) },
      ...rateBody('Taxa de derrota por bioma', biomes, RUNS, 'derrotas'),
      details('biomes', table('Resultados por bioma', ['Bioma', 'Partidas', 'Pessoas', 'Derrota', 'Intervalo de 95 %', 'Vitória', 'Abandono', 'Duração mediana', 'Duração média'],
        m.biomes.map((b) => [nameOf(b.key), num(b.defeat.n), num(b.defeat.participants), shown(b.defeat), interval(b.defeat), shown(b.victory), shown(b.abandoned),
          b.length.sufficient ? duration(b.length.median) : 'insuficiente', b.length.sufficient ? duration(b.length.mean) : 'insuficiente'])))),
    card({ id: 'bosses', title: 'Chefes por taxa de derrota', question: 'Derrotas divididas por encontros com o chefe.', sample: count(m.bosses.reduce((n, b) => n + b.lost.n, 0), FIGHTS) },
      m.bosses.length === 0 ? h('p', { class: 'foot', text: 'Ninguém encontrou um chefe ainda.' }) : null,
      ...rateBody('Taxa de derrota por chefe', bosses, FIGHTS, 'derrotas'),
      m.bosses.length > 0 && details('bosses', table('Encontros com chefes', ['Chefe', 'Encontros', 'Derrotas', 'Vitórias', 'Saídas', 'Taxa de derrota', 'Intervalo de 95 %', 'Luta vencida (mediana)'],
        m.bosses.map((b) => [nameOf(b.id), num(b.lost.n), num(b.lost.hits), num(b.won), num(b.left), shown(b.lost), interval(b.lost), duration(b.medianSeconds)])))),
  ];
}

function attempts(m: Metrics, byRun: boolean): HTMLElement {
  // With most people still losing, the mean of the few winners would draw the hardest biome as the easiest one.
  const ok = m.attempts.filter((a) => a.sufficient && a.winners * 2 >= a.n);
  const hard = m.attempts.filter((a) => a.sufficient && a.winners * 2 < a.n);
  const bars = ok.map((a): Bar => ({
    label: nameOf(a.key), value: a.meanOfWinners!, text: num(a.meanOfWinners!), detail: `média de ${persons(a.winners)} que venceram · ${persons(a.notYet)} ainda não · mediana de todos: ${a.median === null ? 'desconhecida' : num(a.median)}`,
  }));
  return card({ id: 'attempts', title: 'Tentativas até vencer cada bioma', question: `Média de quem venceu. Quem ainda não venceu aparece à parte: sem isso, o bioma pareceria mais fácil.${byRun ? ' Conta partidas com todos os heróis.' : ''}`, sample: count(m.attempts.reduce((n, a) => n + a.n, 0), ['caso de pessoa e bioma', 'casos de pessoa e bioma']) },
    ok.length ? plot((w) => barChart(bars, w, COUNT('Tentativas até a primeira vitória'))) : null,
    ok.length ? h('ul', { class: 'pending' }, ...ok.filter((a) => a.notYet > 0).map((a) => h('li', { text: `${nameOf(a.key)}: ${persons(a.notYet)} de ${num(a.n)} ainda não venceram` }))) : null,
    missing(m.attempts.filter((a) => !a.sufficient).map((a) => ({ name: nameOf(a.key), s: a })), null),
    hard.length > 0 && h('div', { class: 'left-out' }, h('b', { text: 'Menos da metade venceu, a média enganaria:' }),
      h('ul', null, ...hard.map((a) => h('li', { text: `${nameOf(a.key)}: ${num(a.winners)} de ${persons(a.n)} venceram até agora` })))),
    details('attempts', table('Tentativas até a primeira vitória', ['Bioma', 'Pessoas', 'Venceram', 'Ainda não', 'Média de quem venceu', 'Mediana de todos', 'Histórico incompleto'],
      m.attempts.map((a) => [nameOf(a.key), num(a.n), num(a.winners), num(a.notYet), !a.sufficient ? 'insuficiente' : a.meanOfWinners === null ? '—' : num(a.meanOfWinners), !a.sufficient ? 'insuficiente' : a.median === null ? '—' : num(a.median), num(a.unknown)]))));
}

function heroes(m: Metrics): HTMLElement {
  const s = m.outcomes.victory;
  return card({ id: 'heroes', title: 'Heróis usados', question: 'Parte das partidas com cada herói. Heróis se desbloqueiam aos poucos: pouco uso pode ser só falta de acesso.', sample: sampleText(s, RUNS) },
    s.sufficient ? plot((w) => barChart(m.heroes.map((x) => ({ label: nameOf(x.id), value: x.share, text: pct(x.share), detail: `${count(x.runs, RUNS)} · vitória: ${shown(x.victory)}` })), w, PERCENT('Uso de cada herói'))) : insufficient(s, RUNS),
    details('heroes', table('Uso e resultado por herói', ['Herói', 'Partidas', 'Pessoas', 'Uso', 'Vitória', 'Intervalo de 95 %', 'Duração mediana'],
      m.heroes.map((x) => [nameOf(x.id), num(x.runs), num(x.victory.participants), s.sufficient ? pct(x.share) : 'insuficiente', shown(x.victory), interval(x.victory), x.length.sufficient ? duration(x.length.median) : 'insuficiente']))));
}

function deaths(m: Metrics): HTMLElement[] {
  const { sample: s, places, causes } = m.deaths;
  const make = (id: string, title: string, question: string, rows: Array<{ name: string; count: number; extra?: string }>, extraHead?: string) => card({ id, title, question, sample: sampleText(s, DEFEATS) },
    s.sufficient ? plot((w) => barChart(rows.slice(0, TOP).map((r) => ({ label: r.name, value: r.count, text: num(r.count), detail: `${pct(r.count / s.n)} das derrotas${r.extra ? ` · ${r.extra}` : ''}` })), w, COUNT(title))) : insufficient(s, DEFEATS),
    s.sufficient && rows.length > TOP && h('p', { class: 'foot', text: `As ${TOP} maiores; todas estão na tabela.` }),
    rows.length > 0 && details(id, table(title, ['Item', 'Derrotas', ...(extraHead ? [extraHead] : [])], rows.map((r) => [r.name, num(r.count), ...(extraHead ? [r.extra ?? ''] : [])]))));
  const sure = { certain: 'autor confirmado', inferred: 'autor deduzido', unknown: 'autor desconhecido' } as const;
  return [
    make('places', 'Onde as pessoas morrem', 'Bioma, andar e tipo de sala da derrota.', places.map((p) => ({ name: `${nameOf(p.biome)} · andar ${p.floor} · ${roomName(p.roomType)}`, count: p.count }))),
    make('causes', 'O que derruba as pessoas', 'O último golpe. O jogo não informa quem lançou um projétil; quando dá para deduzir, o painel avisa.', causes.map((c) => ({ name: causeName(c), count: c.count, extra: sure[c.certainty] })), 'Certeza'),
  ];
}

function items(id: string, title: string, one: string, where: string, rows: ItemRow[]): HTMLElement {
  const offers = rows.filter((r) => r.picked.n > 0).sort((a, b) => (b.picked.rate ?? 0) - (a.picked.rate ?? 0));
  const ok = offers.filter((r) => r.picked.sufficient);
  const lack = offers.length - ok.length;
  const bars = ok.slice(0, TOP).map((r): Bar => ({
    label: nameOf(r.id), value: r.picked.rate!, text: pct(r.picked.rate), detail: `${num(r.picked.hits)} escolhas em ${sampleText(r.picked, OFFERS)} · intervalo de 95 %: ${interval(r.picked)}`, low: r.picked.low!, high: r.picked.high!,
  }));
  const need = rows[0]?.picked.need;
  return card({ id, title: `${title}: escolha e vitória`, question: `Quantas vezes cada ${one} foi escolhido quando oferecido.`.replace('relíquia foi escolhido quando oferecido', 'relíquia foi escolhida quando oferecida'), sample: `${count(offers.reduce((n, r) => n + r.picked.n, 0), ['oferta', 'ofertas'])} de ${num(offers.length)} itens` },
    bars.length ? plot((w) => barChart(bars, w, PERCENT(`${title}: taxa de escolha`))) : h('div', { class: 'lack' }, h('b', { text: 'Dados insuficientes' }), h('span', { text: need ? `Nenhum item chegou a ${count(need.n, OFFERS)} de ${persons(need.participants)}.` : 'Nenhuma oferta registrada.' })),
    ok.length > 0 && h('p', { class: 'foot', text: `${ok.length > TOP ? `Os ${TOP} mais escolhidos. ` : ''}${lack ? `${num(lack)} sem amostra suficiente (na tabela).` : ''}` }),
    rows.length > 0 && details(id, table(title, [title === 'Sigilos' ? 'Sigilo' : 'Relíquia', 'Ofertas', 'Escolhas', 'Taxa de escolha', `Partidas com o item ${where}`, 'Vitórias', 'Taxa de vitória'],
      [...rows].sort((a, b) => b.picked.n - a.picked.n || b.wins.n - a.wins.n).map((r) => [nameOf(r.id), num(r.picked.n), num(r.picked.hits), shown(r.picked), num(r.wins.n), num(r.wins.hits), shown(r.wins)]))),
    h('p', { class: 'foot', text: 'Cuidado: partidas longas vencem mais e juntam mais itens. Vitória alta com um item não prova que ele causa a vitória.' }));
}

/** Coverage at a glance, and the short code that names a person's file when they ask for it to be deleted. */
function participants(all: readonly SessionRecord[], f: Filter, m: Metrics): HTMLElement {
  const mine = new Map<string, SessionRecord[]>();
  for (const s of all) {
    if ((s.build === 'automated' && !f.includeAutomated) || (f.group && s.group !== f.group) || (f.version && s.gameVersion !== f.version)) continue;
    mine.set(s.participant, [...(mine.get(s.participant) ?? []), s]);
  }
  const rows = [...mine].map(([id, l]): Cell[] => {
    const last = l[l.length - 1];
    const active = l.reduce((n, s) => n + s.time.play + s.time.hearth, 0);
    return [id.slice(0, 8), last.group ?? '—', num(l.length), num(l.reduce((n, s) => n + s.runs.length, 0)), duration(active), last.progress ? pct(last.progress.share) : '—', last.clean ? 'sim' : 'não'];
  });
  return card({ id: 'participants', wide: true, title: 'Participantes', question: 'Códigos sorteados, sem nome. O código também está no nome do arquivo exportado: use-o para apagar os dados de quem pedir.', sample: persons(m.participants) },
    details('participants', table('Participantes', ['Código', 'Grupo', 'Sessões', 'Partidas', 'Tempo ativo', 'Progresso', 'Registrado desde o início'], rows)));
}
