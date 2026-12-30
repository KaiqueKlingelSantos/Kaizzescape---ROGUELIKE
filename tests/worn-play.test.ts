import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { WORN_LOOK } from '../src/data/gearVfx';
import { EntityView } from '../src/render/entities';
import type { HeroRig } from '../src/render/heroAssets';
import { ParticleSystem } from '../src/render/particles';
import { parseWornFile, sweepOf, wornFile, type WornModels } from '../src/render/wornGear';
import { WornLoader } from '../src/render/wornLoader';
import type { GearItem } from '../src/sim/gearItems';
import { makeWorld } from './helpers';
import { realHeroTemplate } from './heroFile';

/** What the hero wears shows on the hero in play (docs/equipment/VISUAL_PROJETO.md §6). */
const bytes = (hero = 'kaizz') => new Uint8Array(readFileSync(`public/${wornFile(hero)}`));
const item = (def: string, rarity: GearItem['rarity'] = 'common'): GearItem => ({ uid: `t.${def}`, def: `gear.${def}`, rarity, temper: 0, rolls: [] });

async function stage(file: () => WornModels | null) {
  const world = makeWorld(91);
  const view = new EntityView(new ParticleSystem(256), new THREE.PerspectiveCamera(), 'char.kaizz', 0x7cf3ff, await realHeroTemplate('kaizz'), () => true, file);
  const worn = () => (view.rigOf(world.player.id) as HeroRig).skinned.filter((m) => m.name === 'worn');
  return { world, view, worn, rig: () => view.rigOf(world.player.id) as HeroRig };
}

describe('clothes in play', () => {
  it('go on when a piece is worn, change with it and come off with it', async () => {
    const file = parseWornFile(bytes()), { world, view, worn } = await stage(() => file);
    view.update(1 / 60, world);
    expect(worn()).toHaveLength(0);
    world.run.dress({ head: item('iron_brow') });
    view.update(1 / 60, world);
    expect(worn()).toHaveLength(1);
    const helm = worn()[0].geometry.index!.count;
    world.run.dress({ head: item('iron_brow'), body: item('guardian_plate') });
    view.update(1 / 60, world);
    expect(worn()).toHaveLength(1);
    expect(worn()[0].geometry.index!.count).toBeGreaterThan(helm);
    world.run.dress({});
    view.update(1 / 60, world);
    expect(worn()).toHaveLength(0);
    view.dispose();
  });

  it('are not made again while nothing changes, nor for another weapon', async () => {
    const file = parseWornFile(bytes()), { world, view, worn } = await stage(() => file);
    world.run.dress({ head: item('iron_brow') });
    view.update(1 / 60, world);
    const first = worn()[0];
    view.update(1 / 60, world);
    world.run.dress({ head: item('iron_brow'), weapon: item('turnkey_blade') });
    view.update(1 / 60, world);
    expect(worn()[0]).toBe(first);
    view.dispose();
  });

  it('a light climbs a piece put on in play, and none what the hero came in with', async () => {
    const file = parseWornFile(bytes()), { world, view, rig } = await stage(() => file);
    world.run.dress({ head: item('iron_brow') });
    view.update(1 / 60, world);
    expect(sweepOf(rig())!.value).toBeGreaterThan(1);
    world.run.dress({ head: item('iron_brow'), hands: item('smith_grips') });
    view.update(1 / 60, world);
    expect(sweepOf(rig())!.value).toBeLessThan(0.2);
    for (let t = 0; t < WORN_LOOK.sweep.time + 0.1; t += 1 / 60) view.update(1 / 60, world);
    expect(sweepOf(rig())!.value).toBeGreaterThan(1);
    view.dispose();
  });

  it('go on when their file arrives late, and the hero does without when it never does', async () => {
    let file: WornModels | null = null;
    const { world, view, worn } = await stage(() => file);
    world.run.dress({ head: item('iron_brow') });
    view.update(1 / 60, world);
    expect(worn()).toHaveLength(0);
    file = parseWornFile(bytes());
    view.update(1 / 60, world);
    expect(worn()).toHaveLength(1);
    view.dispose();
  });
});

describe('the files of clothes', () => {
  const loader = (fetchBytes: (url: string) => Promise<Uint8Array>) => {
    const forget = vi.fn(), warn = vi.fn();
    return { forget, warn, l: new WornLoader({ baseUrl: './', fetchBytes, paint: async (f) => f, forget, warn }) };
  };

  it('are asked for once each', async () => {
    const fetchBytes = vi.fn(async (_url: string) => bytes());
    const { l } = loader(fetchBytes);
    expect(l.get('char.kaizz')).toBeNull();
    const [a, b] = await Promise.all([l.request('char.kaizz'), l.request('char.kaizz')]);
    expect(a).toBe(b);
    expect(l.get('char.kaizz')).toBe(a);
    expect(fetchBytes.mock.calls).toEqual([[`./${wornFile('kaizz')}`]]);
  });

  it('are let go of when another hero sets out, even one still on its way', async () => {
    const { l, forget } = loader(async () => bytes());
    await l.request('char.kaizz');
    const late = l.request('char.brann');
    l.keepOnly('char.vessa');
    await late;
    expect(forget).toHaveBeenCalledTimes(2);
    expect([l.get('char.kaizz'), l.get('char.brann')]).toEqual([null, null]);
  });

  it('that fail are said once and leave the hero as they are, and may be asked for again', async () => {
    let ok = false;
    const { l, warn } = loader(async () => { if (!ok) throw new Error('HTTP 404'); return bytes(); });
    expect(await l.request('char.kaizz')).toBeNull();
    expect(warn).toHaveBeenCalledTimes(1);
    ok = true;
    expect(await l.request('char.kaizz')).not.toBeNull();
  });
});
