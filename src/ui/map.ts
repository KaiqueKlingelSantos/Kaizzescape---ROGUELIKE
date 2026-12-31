import type { World } from '../sim/world';
import type { Room, RoomType } from '../world/dungeon';
import { biomeLook } from '../data/artDirection';
import { Tile } from '../world/tilemap';
import { keyArt } from './art';
import { h, navButton, type Screen } from './dom';
import { contentName, t, type StringKey } from './i18n';
import { icon, iconPath } from './icons';
import { corridorKnown, planOf, type Edge, type RoomPlan, type Strip, roomLine } from './mapPlan';

/**
 * Minimap (HUD, centered on the player) and full map screen (docs/world-map-overhaul/PROJETO.md §4). Rooms the hero has
 * been to show their true plan (ui/mapPlan.ts); the rooms next door show as outlines of their size with what they hold;
 * secret rooms stay hidden until revealed. The full map lies on the ground of the world it charts, seen from the game's
 * own angle, and every room on it can be chosen to read what it is.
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
  /** Height of the picture against its width: 1 seen from straight above, less when it lies down. */
  tilt: number;
}

/** Screen axes of the isometric camera on the ground plane, so the map turns with the view. */
export interface MapAxes {
  forward: { x: number; y: number };
  right: { x: number; y: number };
}

/** The canvas transform that puts tile coordinates on screen. */
type Affine = readonly [number, number, number, number, number, number];

function affine(v: MapView, { forward: f, right: r }: MapAxes, width: number, height: number): Affine {
  const a = r.x * v.scale, c = r.y * v.scale, b = -f.x * v.scale * v.tilt, d = -f.y * v.scale * v.tilt;
  return [a, b, c, d, width / 2 - a * v.cx - c * v.cy, height / 2 - b * v.cx - d * v.cy];
}

const project = (m: Affine, x: number, y: number, out: { u: number; v: number }) => { out.u = m[0] * x + m[2] * y + m[4]; out.v = m[1] * x + m[3] * y + m[5]; };

/** Everything the map may show, centered and as large as fits. `pad`: free pixels on each side. */
export function fitView(world: World, axes: MapAxes, width: number, height: number, tilt = 1, pad = 24, most = Infinity): MapView {
  let minU = Infinity, minV = Infinity, maxU = -Infinity, maxV = -Infinity;
  for (const r of world.floor.rooms) {
    if (roomKnown(world, r) === 'hidden') continue;
    for (const [x, y] of [[r.x, r.y], [r.x + r.w, r.y], [r.x, r.y + r.h], [r.x + r.w, r.y + r.h]]) {
      const u = x * axes.right.x + y * axes.right.y;
      const v = -(x * axes.forward.x + y * axes.forward.y);
      minU = Math.min(minU, u); maxU = Math.max(maxU, u); minV = Math.min(minV, v); maxV = Math.max(maxV, v);
    }
  }
  if (!Number.isFinite(minU)) return { cx: world.player.x, cy: world.player.y, scale: 4, tilt };
  const scale = Math.min(most, Math.max(1, width - pad * 2) / (maxU - minU), Math.max(1, height - pad * 2) / ((maxV - minV) * tilt));
  // Convert the (u, v) center back to world space.
  const cu = (minU + maxU) / 2, cv = (minV + maxV) / 2;
  const det = axes.right.x * -axes.forward.y - axes.right.y * -axes.forward.x;
  return { cx: (cu * -axes.forward.y - axes.right.y * cv) / det, cy: (axes.right.x * cv - cu * -axes.forward.x) / det, scale, tilt };
}

interface Paths { ground: Path2D; edge: Path2D; blocks: Path2D; hazard: Path2D }
const paths = new WeakMap<object, Paths>();

function pathsOf(p: Pick<RoomPlan, 'ground' | 'edges'> & Partial<RoomPlan>): Paths {
  let out = paths.get(p);
  if (!out) {
    const fill = (strips: readonly Strip[] = [], inset = 0) => { const q = new Path2D(); for (const [x, y, w] of strips) q.rect(x + inset, y + inset, w - inset * 2, 1 - inset * 2); return q; };
    const edge = new Path2D();
    for (const [x0, y0, x1, y1] of p.edges as readonly Edge[]) { edge.moveTo(x0, y0); edge.lineTo(x1, y1); }
    // A hair over a tile, so rows leave no seam between them.
    const ground = new Path2D();
    for (const [x, y, w] of p.ground) ground.rect(x, y, w, 1.03);
    paths.set(p, out = { ground, edge, blocks: fill(p.blocks, 0.08), hazard: fill(p.hazard) });
  }
  return out;
}

const hex = (c: number, k: number, alpha = 1): string => `rgba(${[16, 8, 0].map((s) => Math.round(Math.min(255, ((c >> s) & 255) * k))).join(', ')}, ${alpha})`;

/** Lines keep their width on screen, whatever the transform. */
function line(ctx: CanvasRenderingContext2D, m: Affine, path2d: Path2D, width: number, style: string): void {
  ctx.lineWidth = width / Math.hypot(m[0], m[2]);
  ctx.strokeStyle = style;
  ctx.stroke(path2d);
}

/** Rooms, corridors and passages; the hero's mark is drawn over it (`drawHero`). `detailed`: the full map. */
export function drawMap(ctx: CanvasRenderingContext2D, world: World, view: MapView, axes: MapAxes, width: number, height: number, detailed: boolean): void {
  ctx.clearRect(0, 0, width, height);
  const m = affine(view, axes, width, height);
  const { floor, biome } = world;
  const plan = planOf(floor);
  const read = world.rooms.explore.floorRead;
  const known = (i: number) => roomKnown(world, floor.rooms[i]);
  const glow = biomeLook(biome.id).scheme.accent;
  const lit = hex(biome.palette.floorB, 1.42), dim = hex(biome.palette.floorA, 1.12), side = hex(biome.palette.wall, 0.9);
  const depth = detailed ? view.scale * 1.5 : 0;
  const place = (dv = 0) => ctx.setTransform(m[0], m[1], m[2], m[3], m[4], m[5] + dv);
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  const slabs: Array<{ p: Paths; top: string; edge: string; heavy: number; room: number }> = [];
  for (const c of plan.corridors) if (corridorKnown(c.rooms, known, read)) slabs.push({ p: pathsOf(c), top: dim, edge: 'rgba(217, 208, 189, 0.28)', heavy: 1, room: -1 });
  for (const r of floor.rooms) {
    if (known(r.index) !== 'visited') continue;
    const here = r.index === world.rooms.current;
    slabs.push({ p: pathsOf(plan.rooms[r.index]), top: world.rooms.state[r.index].phase === 'cleared' ? lit : 'rgb(104, 42, 56)', edge: here ? '#7cf3ff' : TYPE_COLOR[r.type], heavy: here ? 2.4 : 1.4, room: r.index });
  }
  // The thickness of the ground, all of it before any top, so no slab's side covers its neighbor.
  if (depth) for (let k = 4; k >= 1; k--) { place((depth * k) / 4); ctx.fillStyle = k === 4 ? 'rgba(3, 3, 8, 0.75)' : side; for (const s of slabs) ctx.fill(s.p.ground); }
  place();
  for (const s of slabs) {
    ctx.fillStyle = s.top;
    ctx.fill(s.p.ground);
    if (detailed && s.room >= 0) {
      ctx.fillStyle = hex(glow, 0.9, 0.42);
      ctx.fill(s.p.hazard);
      ctx.fillStyle = hex(biome.palette.wall, 1.1, 0.85);
      ctx.fill(s.p.blocks);
    }
  }
  const k = detailed ? Math.max(1, view.scale / 6) : 1;
  for (const s of slabs) line(ctx, m, s.p.edge, s.heavy * k, s.edge);

  for (const r of floor.rooms) {
    if (known(r.index) !== 'adjacent') continue;
    const box = new Path2D();
    box.rect(r.x + 1, r.y + 1, r.w - 2, r.h - 2);
    ctx.fillStyle = 'rgba(16, 15, 24, 0.72)';
    ctx.fill(box);
    ctx.setLineDash([1.6, 1.2]);
    line(ctx, m, box, 1.3 * k, r.type === 'combat' ? 'rgba(217, 208, 189, 0.5)' : TYPE_COLOR[r.type]);
    ctx.setLineDash([]);
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  // On the full map the marks are buttons of the screen; the minimap draws them.
  if (!detailed) for (const r of floor.rooms) if (known(r.index) !== 'hidden') drawMark(ctx, m, view, r, known(r.index) === 'adjacent');
  drawPassages(ctx, world, m, view.scale, read);
  ctx.restore();
}

const A = { u: 0, v: 0 };

/** The rooms next door say what they hold (EXP-3): choosing a way is a choice only when the ways are told apart. */
function drawMark(ctx: CanvasRenderingContext2D, m: Affine, view: MapView, r: Room, ahead: boolean): void {
  const key = TYPE_ICON[r.type];
  if (!key || (r.type === 'combat' && !ahead)) return;
  const size = Math.max(10, Math.min(r.w, r.h) * view.scale * 0.42);
  project(m, r.cx, r.cy, A);
  ctx.save();
  ctx.translate(A.u - size / 2, A.v - size / 2);
  ctx.scale(size / 24, size / 24);
  ctx.strokeStyle = 'rgba(5, 6, 12, 0.8)';
  ctx.lineWidth = 5;
  ctx.stroke(path(key));
  ctx.lineWidth = 2;
  ctx.strokeStyle = TYPE_COLOR[r.type];
  ctx.stroke(path(key));
  ctx.restore();
}

/** Root gates still shut, and the wall of the secret room once the hero has read the floor. */
function drawPassages(ctx: CanvasRenderingContext2D, world: World, m: Affine, scale: number, read: boolean): void {
  for (const r of world.floor.rooms) {
    if (roomKnown(world, r) === 'hidden') continue;
    for (const door of r.doors) for (const tile of door.tiles) {
      const kind = world.map.get(tile.x, tile.y);
      if (kind !== Tile.Gate && !(read && kind === Tile.SecretWall)) continue;
      ctx.fillStyle = kind === Tile.Gate ? '#5fd0b4' : TYPE_COLOR.secret;
      project(m, tile.x + 0.5, tile.y + 0.5, A);
      ctx.beginPath();
      ctx.arc(A.u, A.v, Math.max(1.5, scale * 0.7), 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawHero(ctx: CanvasRenderingContext2D, world: World, view: MapView, axes: MapAxes, width: number, height: number, time: number): void {
  project(affine(view, axes, width, height), world.player.x, world.player.y, A);
  ctx.fillStyle = '#7cf3ff';
  ctx.beginPath();
  ctx.arc(A.u, A.v, Math.max(3, view.scale * 0.9) * (1 + 0.25 * Math.sin(time * 6)), 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#07080f';
  ctx.lineWidth = 1.5;
  ctx.stroke();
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
    const view = { cx: world.player.x, cy: world.player.y, scale: 2.1 * dpr, tilt: 1 };
    drawMap(this.ctx, world, view, axes, w, hgt, false);
    drawHero(this.ctx, world, view, axes, w, hgt, time);
  }
}

/** Full map screen (pauses the run while open). */
export class MapScreen implements Screen {
  readonly root: HTMLElement;
  private readonly canvas = h('canvas', { class: 'map-canvas', 'aria-hidden': 'true' });
  private readonly marks = h('div', { class: 'map-marks' });
  /** The hero's own mark, above the rooms'. */
  private readonly hero = h('i', { class: 'map-hero', 'aria-hidden': 'true' });
  private readonly note = h('p', { class: 'map-note', 'aria-live': 'polite' });
  private readonly spots: Array<{ room: Room; el: HTMLElement }> = [];
  /** Back (Esc / pad B) closes through the same path as the Close button, so play resumes cleanly. */
  readonly onBack: () => void;

  constructor(private readonly world: World, private readonly axes: MapAxes, close: () => void) {
    this.onBack = close;
    for (const room of world.floor.rooms) if (roomKnown(world, room) !== 'hidden') this.spots.push({ room, el: this.mark(room) });
    this.marks.append(...this.spots.map((s) => s.el));
    const { biome, run } = world;
    this.root = h('div', { class: 'map-screen dim', role: 'dialog', 'aria-label': t('map.title') },
      keyArt(biome.id, 'open'),
      h('header', { class: 'map-head' },
        h('div', null, h('span', { class: 'small muted', text: t('map.title') }), h('h2', { class: 'title-l', text: contentName(biome.id, biome.name) })),
        run.plan.length > 1 ? this.journey() : null,
      ),
      h('div', { class: 'map-stage' }, this.canvas, this.marks, this.hero),
      h('footer', { class: 'map-foot' },
        this.note,
        h('div', { class: 'legend' },
          h('span', null, h('i', { class: 'here' }), t('map.legend.current')),
          h('span', null, h('i', { class: 'cleared', style: { background: hex(biome.palette.floorB, 1.42) } }), t('map.legend.cleared')),
          h('span', null, h('i', { class: 'fight' }), t('map.legend.fight')),
          h('span', null, h('i', { class: 'ahead' }), t('map.legend.uncleared')),
        ),
        navButton(t('common.close'), close, 'btn', { id: 'btn-map-close' }),
      ),
    );
    this.tell(world.floor.rooms[world.rooms.current] ?? world.floor.rooms[world.floor.startRoom]);
  }

  /** The worlds of the run, as knots on one thread. */
  private journey(): HTMLElement {
    const { run } = this.world;
    return h('ol', { class: 'map-journey', 'aria-label': t('map.journey', { n: run.floorIndex + 1, total: run.plan.length }) },
      ...run.plan.map((f, i) => h('li', { class: i < run.floorIndex ? 'done' : i === run.floorIndex ? 'here' : '', 'aria-current': i === run.floorIndex ? 'step' : null, style: { '--knot': hex(biomeLook(f.biomeId).scheme.accent, 1) } }, i < run.floorIndex ? icon('check') : `${i + 1}`)));
  }

  private mark(room: Room): HTMLElement {
    const { rooms } = this.world;
    const here = room.index === rooms.current, visited = roomKnown(this.world, room) === 'visited';
    const done = visited && rooms.state[room.index].phase === 'cleared';
    const el = navButton(icon(TYPE_ICON[room.type]!), () => this.tell(room), `map-mark ${room.type}${here ? ' here' : ''}${done ? ' done' : visited ? ' open' : ' ahead'}`, {
      'aria-label': `${this.nameOf(room)}, ${this.stateOf(room)}`, 'data-room': room.index, style: { '--mark': TYPE_COLOR[room.type] }, ...(here ? { 'data-autofocus': true } : {}),
    });
    el.addEventListener('focus', () => this.tell(room));
    return el;
  }

  private nameOf(room: Room): string {
    return t((room.type === 'event' && this.world.run.explore ? 'map.legend.event' : `room.${room.type}`) as StringKey);
  }

  private stateOf(room: Room): string {
    const { rooms } = this.world;
    if (room.index === rooms.current) return t('map.legend.current');
    if (roomKnown(this.world, room) !== 'visited') return t('map.legend.uncleared');
    return t(rooms.state[room.index].phase === 'cleared' ? 'map.legend.cleared' : 'map.legend.fight');
  }

  /** Says what a room is, under the chart. */
  private tell(room: Room): void {
    for (const s of this.spots) s.el.classList.toggle('told', s.room === room);
    this.note.replaceChildren(
      h('b', { style: { color: TYPE_COLOR[room.type] } }, icon(TYPE_ICON[room.type]!), this.nameOf(room)), h('span', { class: 'muted', text: this.stateOf(room) }),
      h('span', { text: t(roomLine(room.type, this.world.rooms.state[room.index].phase === 'cleared')) }),
    );
  }

  /** The run stands still while the map is open, so the chart is drawn once per size. */
  update(): void {
    const { canvas, axes, world } = this;
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.max(1, Math.round(rect.width * dpr));
    const hgt = Math.max(1, Math.round(rect.height * dpr));
    if (canvas.width === w && canvas.height === hgt) return;
    canvas.width = w;
    canvas.height = hgt;
    const view = fitView(world, axes, w, hgt, MAP_TILT, 34 * dpr, 11 * dpr);
    drawMap(canvas.getContext('2d')!, world, view, axes, w, hgt, true);
    const m = affine(view, axes, w, hgt);
    const put = (el: HTMLElement, x: number, y: number) => {
      project(m, x, y, A);
      el.style.left = `${A.u / dpr}px`;
      el.style.top = `${A.v / dpr}px`;
    };
    for (const { room, el } of this.spots) put(el, room.cx + 0.5, room.cy + 0.5);
    put(this.hero, world.player.x, world.player.y);
  }
}

/** How far the full map lies down: the ground as the game's camera sees it. */
const MAP_TILT = 0.62;
