import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { STATUS_IDS, STATUS_INDEX } from '../src/data/elements';
import { MAX_PIPS_PER_FOE, statusesToShow, StatusPips } from '../src/render/statusPips';
import { StatusSet } from '../src/sim/types';

const withStatuses = (...ids: Array<(typeof STATUS_IDS)[number]>) => {
  const s = new StatusSet();
  for (const id of ids) s.time[STATUS_INDEX[id]] = 1;
  return s;
};

describe('statuses over a foe (LOOM_2 §5)', () => {
  it('shows the most important ones first and never more than four', () => {
    const out: number[] = [];
    expect(statusesToShow(withStatuses('chilled', 'burning'), out)).toBe(2);
    expect(out.slice(0, 2)).toEqual([STATUS_INDEX.burning, STATUS_INDEX.chilled]);
    expect(statusesToShow(withStatuses(...STATUS_IDS), out)).toBe(MAX_PIPS_PER_FOE);
  });

  it('all foes share one mesh, which is hidden when there is nothing to show', () => {
    const pips = new StatusPips();
    const q = new THREE.Quaternion();
    pips.begin();
    pips.add(withStatuses('burning', 'marked'), 0, 2, 0, q);
    pips.add(withStatuses('rooted'), 4, 2, 0, q);
    pips.end();
    expect(pips.mesh.count).toBe(3);
    expect(pips.mesh.visible).toBe(true);
    pips.begin();
    pips.add(new StatusSet(), 0, 2, 0, q);
    pips.end();
    expect(pips.mesh.visible).toBe(false);
  });

  it('a crowd beyond its size is cut, not an error', () => {
    const pips = new StatusPips(6);
    pips.begin();
    for (let i = 0; i < 5; i++) pips.add(withStatuses('burning', 'marked'), i, 2, 0, new THREE.Quaternion());
    pips.end();
    expect(pips.mesh.count).toBe(6);
  });
});
