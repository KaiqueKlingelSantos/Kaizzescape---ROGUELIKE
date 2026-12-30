import { readdirSync, readFileSync } from 'node:fs';

const DIR = 'public/models/heroes';

/** The names of every bone and socket in each hero's file. */
export const HERO_ASSETS_BY_ID: ReadonlyMap<string, ReadonlySet<string>> = new Map(readdirSync(DIR).filter((f) => f.endsWith('.glb')).map((f) => {
  const data = readFileSync(`${DIR}/${f}`);
  const json = JSON.parse(data.subarray(20, 20 + data.readUInt32LE(12)).toString('utf8')) as { nodes: Array<{ name?: string }> };
  return [f.replace('.glb', ''), new Set(json.nodes.flatMap((n) => n.name ?? []))];
}));
