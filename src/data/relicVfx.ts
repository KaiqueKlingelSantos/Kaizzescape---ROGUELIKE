import type { DeedEventKind } from '../sim/deeds';
import { getRelic, RELICS, type DeedId } from './relics';

/** One motion per deed, readable without its color (docs/balance/RELIQUIAS_QUE_AGEM.md §4). Looks only: reach comes from the rule. */
export type DeedMotion = 'briars' | 'toll' | 'fallingStar' | 'hammer' | 'unravel' | 'spill' | 'handOver' | 'drawIn' | 'afterimage' | 'embers' | 'shards' | 'heartbeat' | 'spark' | 'brim';

export interface DeedVfx {
  motion: DeedMotion;
  color: number;
  /** Motes at full density, seconds they live, their size (m) and brightness. */
  count: number;
  life: number;
  size: number;
  hdr: number;
}

export const DEED_VFX: Readonly<Record<DeedEventKind, DeedVfx>> = {
  dashRoot: { motion: 'briars', color: 0x7bd66b, count: 24, life: 0.85, size: 0.34, hdr: 1.3 },
  bell: { motion: 'toll', color: 0x7cf3ff, count: 20, life: 0.5, size: 0.14, hdr: 1.5 },
  star: { motion: 'fallingStar', color: 0xffe08a, count: 22, life: 0.45, size: 0.18, hdr: 2 },
  starLands: { motion: 'hammer', color: 0xffe08a, count: 10, life: 0.4, size: 0.2, hdr: 1.8 },
  unmake: { motion: 'unravel', color: 0xb9a6ff, count: 10, life: 0.4, size: 0.26, hdr: 1.8 },
  grail: { motion: 'spill', color: 0xff4d6d, count: 30, life: 0.65, size: 0.3, hdr: 1.4 },
  grailFull: { motion: 'brim', color: 0xff4d6d, count: 14, life: 0.7, size: 0.14, hdr: 1.6 },
  contagion: { motion: 'handOver', color: 0x9dffef, count: 14, life: 0.45, size: 0.28, hdr: 1.8 },
  undertow: { motion: 'drawIn', color: 0x9a7bff, count: 34, life: 0.45, size: 0.26, hdr: 1.8 },
  dashEcho: { motion: 'afterimage', color: 0xc77dff, count: 16, life: 0.4, size: 0.15, hdr: 1.6 },
  emberTrail: { motion: 'embers', color: 0xff7a3a, count: 26, life: 0.75, size: 0.3, hdr: 1.6 },
  shatter: { motion: 'shards', color: 0x7fdcff, count: 22, life: 0.55, size: 0.3, hdr: 1.5 },
  recoil: { motion: 'heartbeat', color: 0xff6b6b, count: 14, life: 0.35, size: 0.16, hdr: 1.3 },
  critDash: { motion: 'spark', color: 0xffb08a, count: 10, life: 0.4, size: 0.26, hdr: 1.8 },
};

const OWNER = new Map(RELICS.flatMap((r) => (r.deed ? [[r.deed, r.id] as const] : [])));

/** What is announced after its deed: the star reaching the ground, the Grail filling up. */
const PART_OF: Partial<Record<DeedEventKind, DeedId>> = { grailFull: 'grail', starLands: 'star' };

/** The relic behind a deed. */
export function relicOf(kind: DeedEventKind): string {
  return getRelic(OWNER.get(PART_OF[kind] ?? (kind as DeedId))!).id;
}
