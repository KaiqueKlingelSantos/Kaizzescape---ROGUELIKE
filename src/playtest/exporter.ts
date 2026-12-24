import { PLAYTEST_FORMAT, SCHEMA_VERSION, sessionSeconds, type PlaytestExport, type SessionRecord } from './schema';

/**
 * Export files: one JSON with everything, and three CSV tables for spreadsheets. `br` is what a spreadsheet in
 * Brazilian Portuguese opens directly: semicolons between cells and a decimal comma.
 */
export type CsvStyle = 'intl' | 'br';
type Cell = string | number | boolean | null | undefined;

export function toExport(sessions: SessionRecord[], meta: { at: string; gameVersion: string; trimmed: number }): PlaytestExport {
  return { format: PLAYTEST_FORMAT, version: SCHEMA_VERSION, exportedAt: meta.at, gameVersion: meta.gameVersion, trimmedSessions: meta.trimmed, sessions };
}

export function toJson(e: PlaytestExport): string {
  return JSON.stringify(e, null, 1);
}

/** Named by the random id and the day, so an organizer can tell files apart and find one to delete. */
export function exportName(participant: string, at: string): string {
  return `kaizzescape-playtest-${participant.slice(0, 8)}-${at.slice(0, 10)}.json`;
}

/**
 * One CSV cell. Text that a spreadsheet would run as a formula (it starts with = + - @, a tab or a line break) gets a
 * leading apostrophe. Numbers are written by us, so a negative one stays a number.
 */
export function csvCell(v: Cell, style: CsvStyle = 'intl'): string {
  if (v === null || v === undefined) return '';
  if (typeof v === 'number') return style === 'br' ? String(v).replace('.', ',') : String(v);
  let s = String(v);
  if (/^[=+\-@\t\r\n]/.test(s)) s = `'${s}`;
  return /[",;\r\n\t]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function table(header: string[], rows: Cell[][], style: CsvStyle): string {
  const sep = style === 'br' ? ';' : ',';
  return [header, ...rows].map((r) => r.map((c) => csvCell(c, style)).join(sep)).join('\r\n') + '\r\n';
}

const s1 = (n: number) => Math.round(n * 10) / 10;
/** Ids in one cell. Ids hold no spaces, so the cell needs no quotes in either style. */
const join = (list: readonly string[]) => list.join(' ');

export function sessionsCsv(sessions: SessionRecord[], style: CsvStyle = 'intl'): string {
  const header = ['session', 'participant', 'group', 'build', 'version', 'started_at', 'end', 'clean', 'total_s', 'play_s', 'menu_s', 'hearth_s', 'loading_s', 'paused_s', 'idle_s', 'hidden_s',
    'runs', 'platform', 'width', 'height', 'pixel_ratio', 'quality', 'locale', 'ui_scale', 'inputs', 'progress_share', 'active_total_s'];
  return table(header, sessions.map((s) => [
    s.id, s.participant, s.group, s.build, s.gameVersion, s.startedAt, s.end, s.clean, s1(sessionSeconds(s.time)), s1(s.time.play), s1(s.time.menu), s1(s.time.hearth), s1(s.time.loading), s1(s.time.paused),
    s1(s.time.idle), s1(s.time.hidden), s.runs.length, s.device.platform, s.device.width, s.device.height, s.device.pixelRatio, s.settings.quality, s.settings.locale, s.settings.uiScale,
    join(s.inputs), s.progress ? Math.round(s.progress.share * 1000) / 1000 : null, s.progress ? s1(s.progress.activeSeconds) : null,
  ]), style);
}

export function runsCsv(sessions: SessionRecord[], style: CsvStyle = 'intl'): string {
  const header = ['run', 'session', 'participant', 'group', 'build', 'version', 'number', 'attempt', 'hero', 'biome', 'traversal', 'started_at', 'result', 'reason', 'active_s', 'wall_s', 'game_clock_s',
    'floors_reached', 'floors_total', 'rooms', 'kills', 'elites', 'bosses_met', 'bosses_won', 'relics', 'loom', 'sigils', 'fusions', 'paths', 'shop_purchases', 'revives', 'damage_taken',
    'died_biome', 'died_floor', 'died_room', 'died_by', 'died_by_id', 'died_element', 'died_certainty', 'heroes_owned', 'biomes_open', 'constellation_nodes', 'hearth_levels', 'cleared_before'];
  return table(header, sessions.flatMap((s) => s.runs.map((r) => [
    r.id, s.id, s.participant, s.group, s.build, s.gameVersion, r.number, r.attempt, r.hero, r.biome, r.traversal, r.startedAt, r.result, r.reason, s1(r.activeSeconds), s1(r.wallSeconds), s1(r.simSeconds),
    r.floorsReached, r.floorsTotal, r.rooms.length, r.kills, r.elites, join(r.bosses.map((b) => b.id)), join(r.bosses.filter((b) => b.outcome === 'won').map((b) => b.id)),
    join(r.relics), join(r.loom), join(r.sigils), join(r.fusions), join(r.paths), r.shopPurchases, r.revives, s1(r.damage.reduce((n, d) => n + d.amount, 0)),
    r.defeat?.biome, r.defeat?.floor, r.defeat?.roomType, r.defeat?.cause.kind, r.defeat?.cause.id, r.defeat?.cause.element, r.defeat?.cause.certainty,
    r.context.heroes, r.context.biomesOpen, r.context.constellation, r.context.hearthLevels, r.context.clearedBefore,
  ])), style);
}

export function roomsCsv(sessions: SessionRecord[], style: CsvStyle = 'intl'): string {
  const header = ['run', 'session', 'participant', 'build', 'floor', 'room', 'biome', 'type', 'active_s', 'cleared', 'damage_taken'];
  return table(header, sessions.flatMap((s) => s.runs.flatMap((r) => r.rooms.map((x) => [
    r.id, s.id, s.participant, s.build, x.floor, x.index, x.biome, x.type, s1(x.seconds), x.cleared, s1(x.damage),
  ]))), style);
}
