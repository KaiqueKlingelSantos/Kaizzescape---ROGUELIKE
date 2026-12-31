import { BIOME_BY_ID } from '../data/biomes';
import { HEARTH_STATION_BY_ID, HEARTH_UPGRADE_BY_ID, TRAVERSAL, type HearthUpgrade } from '../data/hearth';
import { HERO_STATS } from './heroStats';
import type { Bought } from '../meta/hearth';
import { NODE_BY_ID } from '../meta/progression';
import { contentDescription, contentName, t, type StringKey } from './i18n';

const KIND_KEY: Record<'forge' | 'peddler' | 'starTable' | 'hall' | 'codex', StringKey> = {
  forge: 'station.forge',
  peddler: 'station.peddler',
  starTable: 'station.starTable',
  hall: 'station.hall',
  codex: 'station.codex',
};

/**
 * The prompt name of a Weavers' Hearth station in the current language (spec D13): the forge and Garrow Vane, the
 * stall and Sel Marrow, the Star Table, the Hall of Weavers, and each seam with the localized name of its layer.
 */
export function stationName(id: string): string {
  const def = HEARTH_STATION_BY_ID.get(id);
  if (!def) throw new Error(`Unknown Hearth station ${id}`);
  if (def.kind !== 'seam') return t(KIND_KEY[def.kind]);
  if (def.target === TRAVERSAL.id) return t('station.traversal');
  const biome = BIOME_BY_ID.get(def.target!);
  if (!biome) throw new Error(`Hearth station ${id} opens an unknown biome ${def.target}`);
  return t('station.seam', { biome: contentName(biome.id, biome.name) });
}

/** The name of what a seam leads to: a biome, or the Traversal. */
export function seamTargetName(target: string): string {
  if (target === TRAVERSAL.id) return t('station.traversal');
  return contentName(target, BIOME_BY_ID.get(target)?.name ?? target);
}

const EFFECT_LABEL: Record<'loomSlot' | 'startGold' | 'catalyst' | 'sigilChoice' | 'relicChoice', StringKey> = {
  loomSlot: 'char.stat.slots',
  startGold: 'hearth.stat.startGold',
  catalyst: 'hearth.stat.catalysts',
  sigilChoice: 'hearth.stat.sigilChoices',
  relicChoice: 'hearth.stat.relicChoices',
};

/** The name of the value an upgrade changes. */
export function upgradeLabel(up: HearthUpgrade): string {
  if (up.effect.kind !== 'stats') return t(EFFECT_LABEL[up.effect.kind]);
  const stat = up.effect.modifiers[0].stat;
  if (stat === 'damageTakenMul') return t('hearth.stat.damageTaken');
  const row = HERO_STATS.find((s) => s.stat === stat);
  if (!row) throw new Error(`No label for ${stat}`);
  return t(row.label);
}

/** The value as the player reads it: a share of the damage in percent, everything else as a whole number. */
export function upgradeValueText(up: HearthUpgrade, value: number): string {
  if (up.effect.kind === 'stats' && up.effect.modifiers[0].stat === 'damageTakenMul') return `${(value * 100).toFixed(1).replace(/\.0$/, '')}%`;
  return String(Math.round(value));
}

/** What a purchase changed, in one line: the value this hero had and has now, or else what it does. */
export function boughtText(b: Bought): string {
  const up = HEARTH_UPGRADE_BY_ID.get(b.id);
  if (up && b.before !== undefined && b.after !== undefined && b.after !== b.before && (up.effect.kind === 'stats' || up.effect.kind === 'loomSlot' || up.effect.kind === 'startGold')) {
    return `${contentName(up.id, up.name)}: ${upgradeLabel(up)} ${upgradeValueText(up, b.before)} → ${upgradeValueText(up, b.after)}`;
  }
  const def = up ?? NODE_BY_ID.get(b.id);
  if (!def) throw new Error(`Nothing is sold as ${b.id}`);
  return `${contentName(def.id, def.name)}: ${contentDescription(def.id, def.description)}`;
}
