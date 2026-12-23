import { CatmullRomCurve3, Vector3 } from 'three';
import { SEAM_GATES } from '../data/artDirection';
import { HEARTH_PROPS, HEARTH_STATION_BY_ID } from '../data/hearth';
import type { Floor } from '../world/dungeon';

/**
 * Where the Hearth's inlay lies (docs/visual-overhaul/HUB_REDESIGN.md §3): a wheel around the fire and one braided
 * thread from it to each seam's sill. The floor composition keeps grass off it and render/hearthView.ts draws it.
 */
export interface InlayThread { cell: number; points: ReadonlyArray<readonly [number, number]> }
export interface HubInlay { center: readonly [number, number]; radius: number; threads: InlayThread[] }

const WHEEL = 3.1;

/** A thread's line on the floor (x, 0, z). */
export const threadCurve = ({ points }: InlayThread): CatmullRomCurve3 =>
  new CatmullRomCurve3(points.map(([x, z]) => new Vector3(x, 0, z)), false, 'centripetal');

export function hubInlay(floor: Floor): HubInlay | null {
  const hearth = HEARTH_PROPS.find((p) => p.kind === 'hearthFire');
  if (floor.kind !== 'hub' || !hearth) return null;
  const cx = hearth.x + hearth.w / 2, cz = hearth.y + hearth.h / 2;
  const threads: InlayThread[] = [];
  for (const p of HEARTH_PROPS) {
    if (p.kind !== 'seamVeil') continue;
    const station = floor.stations!.find((s) => s.id === p.station)!;
    const x = p.x + 0.5, z = p.y + 0.5;
    const l = Math.hypot(station.x - p.x, station.y - p.y);
    const fx = (station.x - p.x) / l, fz = (station.y - p.y) / l;
    const end = [x + fx * 0.6, z + fz * 0.6] as const;
    const dx = end[0] - cx, dz = end[1] - cz, d = Math.hypot(dx, dz);
    const from = [cx + (dx / d) * WHEEL * 0.955, cz + (dz / d) * WHEEL * 0.955] as const;
    // It leaves the wheel straight and arrives square to the gate.
    threads.push({
      cell: SEAM_GATES[HEARTH_STATION_BY_ID.get(p.station!)!.target as keyof typeof SEAM_GATES].cell,
      points: [from, [from[0] + dx * 0.3, from[1] + dz * 0.3], [end[0] + fx * 2.6, end[1] + fz * 2.6], end],
    });
  }
  return { center: [cx, cz], radius: WHEEL, threads };
}
