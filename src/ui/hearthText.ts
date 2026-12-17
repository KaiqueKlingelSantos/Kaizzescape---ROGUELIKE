import { BIOME_BY_ID } from '../data/biomes';
import { HEARTH_STATION_BY_ID, TRAVERSAL } from '../data/hearth';
import { contentName, t, type StringKey } from './i18n';

const KIND_KEY: Record<'forge' | 'peddler' | 'starTable' | 'hall', StringKey> = {
  forge: 'station.forge',
  peddler: 'station.peddler',
  starTable: 'station.starTable',
  hall: 'station.hall',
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
