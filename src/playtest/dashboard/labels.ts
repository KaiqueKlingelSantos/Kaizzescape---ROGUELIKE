import { CONTENT_PT } from '../../data/contentText';
import type { DamageCause, Milestone, TimeBucket } from '../schema';
import { TRAVERSAL_KEY, type Sample } from '../metrics';
import type { Target, Verdict } from '../targets';

/** The dashboard speaks Portuguese (its reader is the owner); ids stay as they are in the data. */
export const ROOMS: Readonly<Record<string, string>> = {
  start: 'Entrada', combat: 'Combate', elite: 'Elite', treasure: 'Tesouro', shop: 'Loja', event: 'Santuário', secret: 'Secreta', boss: 'Chefe',
};
const ELEMENTS: Readonly<Record<string, string>> = {
  fire: 'fogo', ice: 'gelo', lightning: 'raio', poison: 'veneno', arcane: 'arcano', shadow: 'sombra', light: 'luz', gravity: 'gravidade', blood: 'sangue', nature: 'natureza',
};
export const BUCKETS: Readonly<Record<TimeBucket, string>> = {
  play: 'Jogando', hearth: 'No Lar dos Tecelões', menu: 'Menus', paused: 'Em pausa', loading: 'Carregando', idle: 'Parado (60 s sem comando)', hidden: 'Janela oculta',
};
export const MILESTONE_NAMES: Readonly<Record<Milestone, string>> = {
  firstVictory: 'Primeira vitória', firstTraversal: 'Primeira Travessia completa', allBiomes: 'Todos os biomas vencidos', allHeroes: 'Todos os heróis', nearlyAll: 'Quase tudo (90 %)', full: '100 %',
};
export const TARGET_NAMES: Readonly<Record<Target['id'], { name: string; how: string }>> = {
  firstExpedition: { name: 'Primeira expedição', how: 'duração da 1ª partida que terminou em vitória ou derrota' },
  mainCampaign: { name: 'Campanha principal', how: 'tempo até vencer os seis biomas' },
  relevantUnlocks: { name: 'Desbloqueios relevantes', how: 'tempo até 90 % de tudo que se desbloqueia' },
  completionist: { name: 'Completar tudo', how: 'tempo até 100 %' },
};
export const VERDICTS: Readonly<Record<Verdict, { icon: string; text: string }>> = {
  insufficient: { icon: '…', text: 'Dados insuficientes' }, below: { icon: '▼', text: 'Abaixo da hipótese' }, within: { icon: '✓', text: 'Dentro da hipótese' }, above: { icon: '▲', text: 'Acima da hipótese' },
};

/** Name of a hero, biome, boss, sigil, relic or object; an id the catalog no longer has is shown as it is. */
export function nameOf(id: string): string {
  if (id === TRAVERSAL_KEY) return 'Travessia';
  return CONTENT_PT[id]?.name ?? id;
}

export const roomName = (type: string) => ROOMS[type] ?? type;

export function causeName(c: DamageCause): string {
  const el = c.element ? ` (${ELEMENTS[c.element] ?? c.element})` : '';
  switch (c.kind) {
    case 'enemy': return `${c.id ? nameOf(c.id) : 'Inimigo'}${el}`;
    case 'ranged': return c.id ? `Ataque à distância, provável: ${nameOf(c.id)}${el}` : `Ataque à distância, autor desconhecido${el}`;
    case 'status': return `Efeito contínuo${el}`;
    case 'hazard': return `Perigo do cenário: ${c.id ? nameOf(c.id) : '?'}`;
    case 'object': return `Objeto: ${c.id ? nameOf(c.id) : '?'}`;
    case 'offering': return 'Oferenda no santuário';
  }
}

const NUM = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 });
export const num = (n: number) => NUM.format(n);
export const pct = (r: number | null) => (r === null ? '—' : `${Math.round(r * 100)} %`);

export function duration(seconds: number | null): string {
  if (seconds === null) return '—';
  const s = Math.round(seconds);
  if (s < 60) return `${s} s`;
  if (s < 3600) return s % 60 ? `${Math.floor(s / 60)} min ${s % 60} s` : `${s / 60} min`;
  const m = Math.round(s / 60);
  return m % 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m / 60} h`;
}

const plural = (n: number, one: string, many: string) => `${num(n)} ${n === 1 ? one : many}`;
/** What one observation is, in singular and plural. */
export type Unit = readonly [string, string];
export const RUNS: Unit = ['partida', 'partidas'];

export const count = (n: number, u: Unit) => plural(n, u[0], u[1]);
export const persons = (n: number) => plural(n, 'pessoa', 'pessoas');

/** "34 partidas de 11 pessoas"; for one observation per person, just "11 pessoas". */
export function sampleText(s: Sample, u: Unit | null): string {
  return u ? `${count(s.n, u)} de ${persons(s.participants)}` : persons(s.participants);
}

export function missingText(s: Sample, u: Unit | null): string {
  const who = `${s.participants} de ${persons(s.need.participants)}`;
  return u ? `${num(s.n)} de ${count(s.need.n, u)} · ${who}` : who;
}
