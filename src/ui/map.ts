import type { World } from '../sim/world';
import type { Room, RoomType } from '../world/dungeon';
import { Tile } from '../world/tilemap';
import { h, navButton, type Screen } from './dom';
import { t, type StringKey } from './i18n';
import { icon, iconPath } from './icons';

/**
 * Minimap (HUD, centered on the player) and full map screen. Shows visited rooms by type with their
 * cleared state, unvisited neighbours as outlines (secret rooms stay hidden until revealed), the
 * current room and the player position.
 */
const TYPE_ICON: Partial<Record<RoomType, string>> = {
  start: 'door', combat: 'strike', elite: 'skull', treasure: 'chest', shop: 'shop', event: 'shrine', secret: 'star', boss: 'crown',
};
const TYPE_COLOR: Record<RoomType, string> = {
  start: '#d9d0bd', combat: '#a3acc6', elite: '#ff8a5b', treasure: '#ffd36b', shop: '#ffd36b', event: '#ff4d6d', secret: '#c77dff', boss: '#ff3d62',
};

const pathCache = new Map<string, Path2D>();
function path(key: string): Path2D {
  let p = pathCache.get(key);
  if (!p) { p = new Path2D(iconPath(key)); pathCache.set(key, p); }
  return p;
}

/** What the map may show of a room. A lamp hung on the road (sim/explore.ts) shows them all, but never the secret one. */
export function roomKnown(world: World, room: Room): 'visited' | 'adjacent' | 'hidden' {
  const st = world.rooms.state[room.index];
  if (st.visited) return 'visited';
  if (room.type === 'secret') return 'hidden';
  if (world.rooms.explore.floorRead) return 'adjacent';
  return room.neighbors.some((n) => world.rooms.state[n]?.visited) ? 'adjacent' : 'hidden';
}

export interface MapView {
  /** World-space center (tiles) and pixels per tile. */
  cx: number;
  cy: number;
  scale: number;
}

/** Screen axes of the isometric camera on the ground plane, so the map turns with the view. */
export interface MapAxes {
  forward: { x: number; y: number };
  right: { x: number; y: number };
}

function projector(view: MapView, axes: MapAxes, width: number, height: number) {
  return (x: number, y: number, out: { u: number; v: number }) => {
    const dx = x - view.cx;
    const dy = y - view.cy;
    out.u = (dx * axes.right.x + dy * axes.right.y) * view.scale + width / 2;
    out.v = -(dx * axes.forward.x + dy * axes.forward.y) * view.scale + height / 2;
  };
}

export function fitView(world: World, axes: MapAxes, width: number, height: number): MapView {
  let minU = Infinity, minV = Infinity, maxU = -Infinity, maxV = -Infinity;
  for (const r of world.floor.rooms) {
    if (roomKnown(world, r) === 'hidden') continue;
    for (const [x, y] of [[r.x, r.y], [r.x + r.w, r.y], [r.x, r.y + r.h], [r.x + r.w, r.y + r.h]]) {
      const u = x * axes.right.x + y * axes.right.y;
      const v = -(x * axes.forward.x + y * axes.forward.y);
      minU = Math.min(minU, u); maxU = Math.max(maxU, u); minV = Math.min(minV, v); maxV = Math.max(maxV, v);
    }
  }
  if (!Number.isFinite(minU)) return { cx: world.player.x, cy: world.player.y, scale: 4 };
  const pad = 6;
  const scale = Math.min(width / (maxU - minU + pad * 2), height / (maxV - minV + pad * 2));
  // Convert the (u, v) center back to world space.
  const cu = (minU + maxU) / 2, cv = (minV + maxV) / 2;
  const det = axes.right.x * -axes.forward.y - axes.right.y * -axes.forward.x;
  const cx = (cu * -axes.forward.y - axes.right.y * cv) / det;
  const cy = (axes.right.x * cv - cu * -axes.forward.x) / det;
  return { cx, cy, scale };
}

const A = { u: 0, v: 0 };
const B = { u: 0, v: 0 };

function quad(ctx: CanvasRenderingContext2D, proj: ReturnType<typeof projector>, x: number, y: number, w: number, hh: number): void {
  ctx.beginPath();
  proj(x, y, A); ctx.moveTo(A.u, A.v);
  proj(x + w, y, A); ctx.lineTo(A.u, A.v);
  proj(x + w, y + hh, A); ctx.lineTo(A.u, A.v);
  proj(x, y + hh, A); ctx.lineTo(A.u, A.v);
  ctx.closePath();
}

export function drawMap(ctx: CanvasRenderingContext2D, world: World, view: MapView, axes: MapAxes, width: number, height: number, time: number, detailed: boolean): void {
  ctx.clearRect(0, 0, width, height);
  const proj = projector(view, axes, width, height);
  const rooms = world.floor.rooms;
  const read = world.rooms.explore.floorRead;
  // Corridors between known rooms.
  ctx.lineWidth = Math.max(1.5, view.scale * 0.9);
  ctx.strokeStyle = 'rgba(217, 208, 189, 0.26)';
  for (const r of rooms) {
    const from = roomKnown(world, r);
    if (from === 'hidden' || (from === 'adjacent' && !read)) continue;
    for (const n of r.neighbors) {
      const o = rooms[n];
      if (roomKnown(world, o) === 'hidden') continue;
      proj(r.cx, r.cy, A);
      proj(o.cx, o.cy, B);
      ctx.beginPath();
      ctx.moveTo(A.u, A.v);
      ctx.lineTo(B.u, B.v);
      ctx.stroke();
    }
  }
  for (const r of rooms) {
    const k = roomKnown(world, r);
    if (k === 'hidden') continue;
    const st = world.rooms.state[r.index];
    const color = TYPE_COLOR[r.type];
    quad(ctx, proj, r.x, r.y, r.w, r.h);
    ctx.fillStyle = k === 'visited' ? (st.phase === 'cleared' ? 'rgba(48, 44, 64, 0.95)' : 'rgba(60, 22, 34, 0.95)') : 'rgba(19, 18, 27, 0.8)';
    ctx.fill();
    if (k === 'visited' && detailed) drawTiles(ctx, world, r, proj);
    quad(ctx, proj, r.x, r.y, r.w, r.h);
    ctx.lineWidth = r.index === world.rooms.current ? 2.5 : 1.2;
    ctx.strokeStyle = r.index === world.rooms.current ? '#7cf3ff' : k === 'visited' ? color : 'rgba(217, 208, 189, 0.4)';
    ctx.setLineDash(k === 'adjacent' ? [4, 4] : []);
    ctx.stroke();
    ctx.setLineDash([]);
    const key = TYPE_ICON[r.type];
    // The rooms next door say what they hold (EXP-3): choosing a way is a choice only when the ways are told apart.
    if (key && (r.type !== 'combat' || k === 'adjacent')) {
      const size = Math.max(10, Math.min(r.w, r.h) * view.scale * 0.42);
      proj(r.cx, r.cy, A);
      ctx.save();
      ctx.translate(A.u - size / 2, A.v - size / 2);
      ctx.scale(size / 24, size / 24);
      ctx.lineWidth = 2;
      ctx.strokeStyle = color;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.stroke(path(key));
      ctx.restore();
    }
  }
  drawPassages(ctx, world, proj, view.scale, read);
  // Player.
  proj(world.player.x, world.player.y, A);
  const pulse = 1 + 0.25 * Math.sin(time * 6);
  ctx.fillStyle = '#7cf3ff';
  ctx.beginPath();
  ctx.arc(A.u, A.v, Math.max(3, view.scale * 0.9) * pulse, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#07080f';
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

/** Root gates still shut, and the wall of the secret room once the hero has read the floor. */
function drawPassages(ctx: CanvasRenderingContext2D, world: World, proj: ReturnType<typeof projector>, scale: number, read: boolean): void {
  for (const r of world.floor.rooms) {
    if (roomKnown(world, r) === 'hidden') continue;
    for (const door of r.doors) for (const tile of door.tiles) {
      const kind = world.map.get(tile.x, tile.y);
      if (kind !== Tile.Gate && !(read && kind === Tile.SecretWall)) continue;
      ctx.fillStyle = kind === Tile.Gate ? '#5fd0b4' : TYPE_COLOR.secret;
      proj(tile.x + 0.5, tile.y + 0.5, A);
      ctx.beginPath();
      ctx.arc(A.u, A.v, Math.max(1.5, scale * 0.7), 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawTiles(ctx: CanvasRenderingContext2D, world: World, r: Room, proj: ReturnType<typeof projector>): void {
  const map = world.map;
  for (let ty = r.y; ty < r.y + r.h; ty++) {
    for (let tx = r.x; tx < r.x + r.w; tx++) {
      const tile = map.get(tx, ty);
      if (tile === Tile.Wall || tile === Tile.SecretWall || tile === Tile.Obstacle) ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
      else if (tile === Tile.Hazard) ctx.fillStyle = 'rgba(255, 61, 98, 0.45)';
      else continue;
      quad(ctx, proj, tx, ty, 1.04, 1.04);
      ctx.fill();
    }
  }
}

/** HUD minimap widget. */
export class Minimap {
  readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private timer = 0;

  constructor() {
    this.canvas = h('canvas', { class: 'minimap' });
    this.ctx = this.canvas.getContext('2d')!;
  }

  update(dt: number, world: World, axes: MapAxes, time: number): void {
    // 15 Hz is plenty for a minimap and keeps canvas work off most frames.
    this.timer -= dt;
    if (this.timer > 0) return;
    this.timer = 1 / 15;
    const rect = this.canvas.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.max(1, Math.round(rect.width * dpr));
    const hgt = Math.max(1, Math.round(rect.height * dpr));
    if (this.canvas.width !== w || this.canvas.height !== hgt) { this.canvas.width = w; this.canvas.height = hgt; }
    drawMap(this.ctx, world, { cx: world.player.x, cy: world.player.y, scale: 2.1 * dpr }, axes, w, hgt, time, false);
  }
}

/** Full map screen (pauses the run while open). */
export class MapScreen implements Screen {
  readonly root: HTMLElement;
  private readonly canvas: HTMLCanvasElement;
  private time = 0;
  /** Back (Esc / pad B) closes through the same path as the Close button, so play resumes cleanly. */
  readonly onBack: () => void;

  constructor(private readonly world: World, private readonly axes: MapAxes, close: () => void) {
    this.onBack = close;
    this.canvas = h('canvas', { class: 'map-canvas' });
    const legend = h('div', { class: 'legend' },
      h('span', null, h('i', { style: { background: '#7cf3ff', borderRadius: '50%' } }), t('map.legend.current')),
      h('span', null, h('i', { style: { background: 'rgb(48, 44, 64)', border: '1px solid #a3acc6' } }), t('map.legend.cleared')),
      h('span', null, h('i', { style: { border: '1px dashed #a3acc6' } }), t('map.legend.uncleared')),
      ...(['combat', 'elite', 'treasure', 'shop', 'event', 'boss', ...(world.rooms.explore.floorRead && world.floor.rooms.some((r) => r.type === 'secret') ? ['secret'] : [])] as RoomType[]).map((rt) => h('span', { style: { color: TYPE_COLOR[rt] } }, icon(TYPE_ICON[rt]!), t((rt === 'event' && world.run.explore ? 'map.legend.event' : `room.${rt}`) as StringKey))),
    );
    this.root = h('div', { class: 'map-screen dim' },
      h('div', { class: 'panel map-panel' },
        h('h2', { class: 'title-m', text: t('map.title') }),
        this.canvas,
        legend,
        navButton(t('common.close'), close, 'btn', { 'data-autofocus': true }),
      ),
    );
  }

  update(dt: number): void {
    this.time += dt;
    const rect = this.canvas.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.max(1, Math.round(rect.width * dpr));
    const hgt = Math.max(1, Math.round(rect.height * dpr));
    if (this.canvas.width !== w || this.canvas.height !== hgt) { this.canvas.width = w; this.canvas.height = hgt; }
    drawMap(this.canvas.getContext('2d')!, this.world, fitView(this.world, this.axes, w, hgt), this.axes, w, hgt, this.time, true);
  }
}
