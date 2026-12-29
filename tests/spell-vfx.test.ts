import { describe, expect, it } from 'vitest';
import { cappedHdr, VFX } from '../src/data/artDirection';
import { ELEMENT_IDS, ELEMENTS, REACTIONS } from '../src/data/elements';
import { ELEMENT_VFX, HIT_READS, RAW_VFX, REACTION_VFX, SYNERGY_VFX, type EmitterSpec } from '../src/data/spellVfx';
import { getSynergy } from '../src/data/synergies';
import { applyDamage, makePacket } from '../src/combat/damage';
import { contactPoint, hitRead, ResidueBudget } from '../src/render/spellVfx';
import { DMG_NO_STATUS, TEAM_PLAYER } from '../src/sim/types';
import { makeWorld, readyEnemy, record } from './helpers';

const B = VFX.budget;
const within = (spec: EmitterSpec, budget: { count: number; life: number }, label: string) => {
  expect(spec.count, `${label} count`).toBeLessThanOrEqual(budget.count);
  // Particle lives are randomized up to ×1.1 of the spec (ParticleSystem.burst).
  expect(spec.life * 1.1, `${label} life`).toBeLessThanOrEqual(budget.life);
};

describe('spell VFX catalog (Phase 5, art bible §8.1)', () => {
  it('every element has cast, trail, impact and residue specs inside the per-event budgets', () => {
    for (const id of ELEMENT_IDS) {
      const v = ELEMENT_VFX[id];
      expect(v, id).toBeDefined();
      within(v.cast, B.cast, `${id} cast`);
      within(v.impact, B.impact, `${id} impact`);
      within(v.residue, B.residue, `${id} residue`);
      expect(v.trail.life, `${id} trail life`).toBeLessThanOrEqual(B.trail.life);
      // A crit impact is scaled up; it must still fit the impact budget.
      expect(Math.round(v.impact.count * HIT_READS.crit.impactScale), `${id} crit impact`).toBeLessThanOrEqual(B.impact.count);
    }
    within(RAW_VFX.impact, B.impact, 'raw impact');
    expect(HIT_READS.crit.points).toBeLessThanOrEqual(B.critStar.count);
    expect(HIT_READS.crit.life * 1.1).toBeLessThanOrEqual(B.critStar.life);
  });

  it('no spec asks for more HDR than the cap for its color (bloom budget)', () => {
    for (const id of ELEMENT_IDS) {
      const v = ELEMENT_VFX[id];
      for (const [layer, hdr] of [['cast', v.cast.hdr], ['impact', v.impact.hdr], ['residue', v.residue.hdr], ['trail', v.trail.hdr]] as const) {
        expect(hdr, `${id} ${layer}`).toBeLessThanOrEqual(VFX.hdr.saturatedMax);
        expect(cappedHdr(ELEMENTS[id].color, hdr), `${id} ${layer} capped`).toBeLessThanOrEqual(hdr);
      }
    }
    // Light is the one near-white element; lightning is a saturated blue whose spark alone is near white (data/harmony.ts).
    expect(cappedHdr(ELEMENTS.light.color, ELEMENT_VFX.light.impact.hdr)).toBeLessThanOrEqual(VFX.hdr.nearWhiteMax);
    expect(cappedHdr(ELEMENTS.lightning.core, ELEMENT_VFX.lightning.impact.hdr)).toBeLessThanOrEqual(VFX.hdr.nearWhiteMax);
  });

  it('each element has its own trail motion (identifiable by motion, not hue)', () => {
    const modes = ELEMENT_IDS.map((id) => ELEMENT_VFX[id].trail.mode);
    expect(new Set([...modes, RAW_VFX.trail.mode]).size).toBe(ELEMENT_IDS.length + 1);
  });

  it('no two elements share an impact motion signature', () => {
    const speed = (s: number) => (s >= 8 ? 'fast' : s >= 3 ? 'mid' : 'slow');
    const sig = (e: EmitterSpec) => [e.flat ?? 0, Math.sign(e.gravity ?? 0), Math.sign(e.inward ?? 0), speed(e.speed), (e.endSize ?? 0) > e.size ? 'grow' : 'shrink', (e.drag ?? 1.5) >= 2 ? 'floaty' : 'ballistic'].join('|');
    const sigs = ELEMENT_IDS.map((id) => sig(ELEMENT_VFX[id].impact));
    expect(new Set(sigs).size, sigs.join('\n')).toBe(ELEMENT_IDS.length);
  });

  it('every reaction has its own shape program, inside the budget, with a clear center when it has an area', () => {
    const shapes = new Set<string>();
    for (const r of REACTIONS) {
      const v = REACTION_VFX[r.id];
      expect(v, r.id).toBeDefined();
      shapes.add(v.shape);
      expect(v.count, r.id).toBeLessThanOrEqual(B.reaction.count);
      expect(v.life * 1.1, r.id).toBeLessThanOrEqual(B.reaction.life);
      expect(v.rings).toBeLessThanOrEqual(2);
      expect(v.clearCenter).toBeGreaterThanOrEqual(0);
      expect(v.clearCenter).toBeLessThan(1);
      if (r.radius >= 1.5) expect(v.clearCenter, `${r.id} keeps the target visible`).toBeGreaterThanOrEqual(0.2);
    }
    expect(shapes.size).toBe(REACTIONS.length);
  });

  it('every synergy that announces itself has its own motion, inside the budget (LOOM_2 §3)', () => {
    const cues = Object.entries(SYNERGY_VFX);
    expect(cues).toHaveLength(7);
    for (const [id, v] of cues) {
      expect(getSynergy(id).id).toBe(id);
      expect(v.count, id).toBeLessThanOrEqual(B.reaction.count);
      expect(v.life * 1.1, id).toBeLessThanOrEqual(B.reaction.life);
      expect(cappedHdr(v.color, v.hdr), id).toBeLessThanOrEqual(v.hdr);
    }
    expect(new Set(cues.map(([, v]) => v.motion)).size).toBe(cues.length);
  });

  it('every reaction stays far below the old blob (50 particles at size 0.32, HDR 2.8): audit R1', () => {
    for (const r of REACTIONS) {
      const v = REACTION_VFX[r.id];
      expect(v.count * v.size * cappedHdr(r.color, v.hdr), r.id).toBeLessThan(50 * 0.32 * 2.8 * 0.5);
    }
  });
});

describe('hit reads and placement (Phase 5)', () => {
  it('classifies crit, resisted and normal hits from the damage event', () => {
    expect(hitRead(true, 1)).toBe('crit');
    expect(hitRead(false, 1)).toBe('normal');
    expect(hitRead(false, 1.35)).toBe('normal'); // weakness reads as a normal hit (bigger number)
    expect(hitRead(false, HIT_READS.resist.threshold)).toBe('resisted');
    expect(hitRead(false, 0.4)).toBe('resisted');
    // A crit on a resisting target still reads as a crit (the stronger signal wins).
    expect(hitRead(true, 0.4)).toBe('crit');
  });

  it('puts the impact on the silhouette edge facing the source, not on the body center (audit R7)', () => {
    const out = { x: 0, y: 0 };
    contactPoint(10, 10, 4, 10, 1, out); // source to the left
    expect(out.x).toBeCloseTo(10 - HIT_READS.contactOffset, 6);
    expect(out.y).toBeCloseTo(10, 6);
    contactPoint(0, 0, 0, 5, 0.5, out); // source above
    expect(out.x).toBeCloseTo(0, 6);
    expect(out.y).toBeCloseTo(0.5 * HIT_READS.contactOffset, 6);
    contactPoint(3, 3, 3, 3, 1, out); // source on the target: stays at the center
    expect(out.x).toBe(3);
    expect(out.y).toBe(3);
  });

  it('rate-limits residue so a bullet storm cannot flood the particle buffer', () => {
    const b = new ResidueBudget(40);
    let granted = 0;
    for (let i = 0; i < 1000; i++) if (b.take()) granted++;
    expect(granted).toBe(40); // starts full, then empty
    b.refill(0.5);
    granted = 0;
    for (let i = 0; i < 1000; i++) if (b.take()) granted++;
    expect(granted).toBe(20);
    b.refill(100);
    granted = 0;
    for (let i = 0; i < 1000; i++) if (b.take()) granted++;
    expect(granted).toBe(40); // never above the bucket size
  });
});

describe('hit event carries what the view needs (Phase 5)', () => {
  it('reports the resist multiplier, the second element and the source position', () => {
    const w = makeWorld();
    const ev = record(w, ['hit']);
    const thorn = readyEnemy(w, 'enemy.thornling'); // nature 0.5 resist, fire -0.25
    applyDamage(w, thorn, makePacket({ amount: 5, sourceTeam: TEAM_PLAYER, elements: ['nature'], flags: DMG_NO_STATUS, critChance: 0, sourceX: 1, sourceY: 2 }));
    applyDamage(w, thorn, makePacket({ amount: 5, sourceTeam: TEAM_PLAYER, elements: ['ice', 'fire'], flags: DMG_NO_STATUS, critChance: 0 }));
    const [a, b] = ev.hit as Array<{ resist: number; element: string | null; element2: string | null; srcX: number; srcY: number }>;
    expect(a.resist).toBeCloseTo(0.5, 6);
    expect(a.element).toBe('nature');
    expect(a.element2).toBeNull();
    expect(a.srcX).toBe(1);
    expect(a.srcY).toBe(2);
    expect(b.element).toBe('fire');
    expect(b.element2).toBe('ice');
    expect(b.resist).toBeCloseTo((1 + 1.25) / 2, 6);
  });
});
