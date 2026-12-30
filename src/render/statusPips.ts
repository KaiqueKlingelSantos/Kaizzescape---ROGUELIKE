import * as THREE from 'three';
import { STATUS_OVERLAY } from '../data/artDirection';
import { RUNE_COLOR } from '../data/gearVfx';
import { ELEMENTS, STATUS_COLOR, STATUS_IDS, STATUS_INDEX, type StatusId } from '../data/elements';
import type { StatusSet } from '../sim/types';
import { iconPath } from '../ui/icons';

/**
 * What is active on a foe, as icons over its health bar (docs/specs/LOOM_2.md §5). Shape first, color second. Every
 * icon of every foe is one instance of one mesh: a single draw, none when no foe carries a status.
 */
export const MAX_PIPS_PER_FOE = 4;
const SIZE = 0.38;
const GAP = 0.03;
/** Atlas: 4 × 4 cells. */
const GRID = 4;
const CELL = 64;
/** The last cell is the rune the grimoire writes. */
const RUNE_CELL = GRID * GRID - 1;

const BY_PRIORITY: readonly number[] = [...STATUS_IDS].sort((a, b) => STATUS_OVERLAY[b].priority - STATUS_OVERLAY[a].priority).map((id) => STATUS_INDEX[id]);
const ICON: Record<StatusId, string> = {
  frozen: 'frozen', vulnerable: 'vulnerable', stunned: 'star',
  ...Object.fromEntries(Object.values(ELEMENTS).map((e) => [e.status, e.id])),
} as Record<StatusId, string>;

/** Writes the indices of the statuses to show, the most important first, and returns how many. */
export function statusesToShow(s: StatusSet, out: number[]): number {
  let n = 0;
  for (let i = 0; i < BY_PRIORITY.length && n < MAX_PIPS_PER_FOE; i++) if (s.time[BY_PRIORITY[i]] > 0) out[n++] = BY_PRIORITY[i];
  return n;
}

/** The icon set of the interface, white on a dark disc; each instance tints its own. */
function atlas(): THREE.Texture {
  if (typeof document === 'undefined') return new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = GRID * CELL;
  const g = canvas.getContext('2d')!;
  const draw = (path: string, i: number): void => {
    g.save();
    g.translate((i % GRID) * CELL, Math.floor(i / GRID) * CELL);
    g.fillStyle = 'rgba(8, 7, 12, 0.88)';
    g.beginPath();
    g.arc(CELL / 2, CELL / 2, CELL / 2 - 2, 0, Math.PI * 2);
    g.fill();
    g.translate(CELL / 2, CELL / 2);
    g.scale(1.85, 1.85);
    g.translate(-12, -12);
    g.strokeStyle = '#fff';
    g.lineWidth = 2.6;
    g.lineCap = g.lineJoin = 'round';
    g.stroke(new Path2D(path));
    g.restore();
  };
  STATUS_IDS.forEach((id, i) => draw(iconPath(ICON[id]), i));
  draw('M12 3 L19 12 L12 21 L5 12 Z M12 7 V17 M8.5 12 H15.5', RUNE_CELL);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class StatusPips {
  readonly mesh: THREE.InstancedMesh;
  private readonly cell: THREE.InstancedBufferAttribute;
  private readonly show: number[] = [];
  private readonly m = new THREE.Matrix4();
  private readonly pos = new THREE.Vector3();
  private readonly right = new THREE.Vector3();
  private readonly scale = new THREE.Vector3(SIZE, SIZE, 1);
  private readonly small = new THREE.Vector3(SIZE * 0.8, SIZE * 0.8, 1);
  private readonly color = new THREE.Color();
  private n = 0;

  constructor(private readonly max = 160) {
    const geo = new THREE.PlaneGeometry(1, 1);
    this.cell = new THREE.InstancedBufferAttribute(new Float32Array(max * 2), 2);
    this.cell.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('aCell', this.cell);
    const mat = new THREE.MeshBasicMaterial({ map: atlas(), transparent: true, depthWrite: false, toneMapped: false });
    mat.onBeforeCompile = (s) => {
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec2 aCell;')
        .replace('#include <uv_vertex>', `#include <uv_vertex>\nvMapUv = (uv + vec2(aCell.x, ${(GRID - 1).toFixed(1)} - aCell.y)) / ${GRID.toFixed(1)};`);
    };
    mat.customProgramCacheKey = () => 'kzs-status-pips';
    this.mesh = new THREE.InstancedMesh(geo, mat, max);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.setColorAt(0, this.color); // makes the color buffer now, not in a fight
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2;
    this.mesh.count = 0;
    this.mesh.visible = false;
  }

  /** One icon for the shader prewarm: its own small geometry, this mesh's material. */
  sample(): THREE.InstancedMesh {
    const geo = new THREE.PlaneGeometry(0.01, 0.01);
    geo.setAttribute('aCell', new THREE.InstancedBufferAttribute(new Float32Array(2), 2));
    const s = new THREE.InstancedMesh(geo, this.mesh.material, 1);
    s.setMatrixAt(0, this.m.identity());
    s.setColorAt(0, this.color);
    return s;
  }

  begin(): void {
    this.n = 0;
  }

  /** One foe's icons, centered on a point and facing the camera. */
  add(status: StatusSet, x: number, y: number, z: number, facing: THREE.Quaternion): void {
    const k = statusesToShow(status, this.show);
    if (k === 0) return;
    this.right.set(1, 0, 0).applyQuaternion(facing);
    for (let i = 0; i < k && this.n < this.max; i++) {
      const id = this.show[i];
      this.pos.set(x, y, z).addScaledVector(this.right, (i - (k - 1) / 2) * (SIZE + GAP));
      this.mesh.setMatrixAt(this.n, this.m.compose(this.pos, facing, this.scale));
      this.mesh.setColorAt(this.n, this.color.setHex(STATUS_COLOR[STATUS_IDS[id]]));
      this.cell.setXY(this.n++, id % GRID, Math.floor(id / GRID));
    }
  }

  /** Runes written on a foe, in a row. */
  runes(k: number, x: number, y: number, z: number, facing: THREE.Quaternion): void {
    this.right.set(1, 0, 0).applyQuaternion(facing);
    for (let i = 0; i < k && this.n < this.max; i++) {
      this.pos.set(x, y, z).addScaledVector(this.right, (i - (k - 1) / 2) * (SIZE + GAP) * 0.8);
      this.mesh.setMatrixAt(this.n, this.m.compose(this.pos, facing, this.small));
      this.mesh.setColorAt(this.n, this.color.setHex(RUNE_COLOR));
      this.cell.setXY(this.n++, RUNE_CELL % GRID, Math.floor(RUNE_CELL / GRID));
    }
  }

  end(): void {
    this.mesh.count = this.n;
    this.mesh.visible = this.n > 0;
    if (this.n === 0) return;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.instanceColor!.needsUpdate = true;
    this.cell.needsUpdate = true;
  }

  dispose(): void {
    const mat = this.mesh.material as THREE.MeshBasicMaterial;
    mat.map?.dispose();
    mat.dispose();
    this.mesh.geometry.dispose();
    this.mesh.dispose();
  }
}
