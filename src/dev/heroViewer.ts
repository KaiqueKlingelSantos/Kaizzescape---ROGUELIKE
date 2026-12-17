import * as THREE from 'three';
import { ACTOR_LOOK, biomeLook } from '../data/artDirection';
import { BIOMES } from '../data/biomes';
import { CHARACTER_BY_ID } from '../data/characters';
import { EXPRESSIONS, HERO_ASSETS, type Expression } from '../data/heroAssets';
import { applyActorShader, createActorUniforms } from '../render/actorShader';
import { buildHero } from '../render/heroes';
import { additiveClip, veilIntensity, veilTarget } from '../render/heroAnimator';
import { parseHeroTemplate } from '../render/heroAssetParse';
import { instantiateHero, setBlink, setFaceShape } from '../render/heroAssets';
import { GameRenderer } from '../render/renderer';

/**
 * Dev-only hero model viewer (served by `npm run dev` at /hero.html, not part of the build): authored hero files
 * under the real renderer, lights and bloom, for model review and contact sheets.
 *
 * Query parameters:
 * - `hero` character id (default `char.kaizz`); `src` file URL (default: the hero's entry).
 * - `items` instances separated by `;`, each a list of `key=value` separated by `,`:
 *   `lod` 0|1, `yaw` degrees from facing the camera, `clip` + `t` (seconds) for a held pose, `expr` face shape
 *   (`w` its weight, default 1), `proc=1` for the procedural model instead of the file, `over` + `ot` an overlay
 *   clip (cast, strike, hit) played additively on top of `clip` at time `ot`, as the game layers it.
 * - `cam` `iso` (game angle, default) or `front`; `zoom`; `focus` height of the view center; `gap` spacing.
 * - `play=1` plays the clips instead of holding them.
 * - Actor shader checks on the authored model (all instances): `dissolve` (0–1, the spawn/death dissolve),
 *   `status` + `sa` (an overlay color as hex and its amount, e.g. `status=7cc8ff&sa=0.8`), `flash` (white emissive
 *   level, as the player's capped hit flash).
 * Sets `window.__kzsViewer = 'ready'` (or `'error: …'`) for the capture script.
 */
interface Item { lod: 0 | 1; yaw: number; clip?: string; t: number; over?: string; ot: number; expr?: string; w: number; proc: boolean }

const q = new URLSearchParams(location.search);
const hero = CHARACTER_BY_ID.get(q.get('hero') ?? 'char.kaizz')!;
const entry = HERO_ASSETS.entries.find((e) => e.characterId === hero.id) ?? HERO_ASSETS.entries[0];
const items: Item[] = (q.get('items') ?? 'lod=0;lod=0,yaw=45;lod=0,yaw=90;lod=0,yaw=180;lod=1,yaw=30;proc=1,yaw=30')
  .split(';').filter(Boolean).map((s) => {
    const kv = new Map(s.split(',').map((p) => p.split('=') as [string, string]));
    return {
      lod: kv.get('lod') === '1' ? 1 : 0,
      yaw: Number(kv.get('yaw') ?? 0),
      clip: kv.get('clip'),
      t: Number(kv.get('t') ?? 0),
      over: kv.get('over'),
      ot: Number(kv.get('ot') ?? 0),
      expr: kv.get('expr'),
      w: Number(kv.get('w') ?? 1),
      proc: kv.get('proc') === '1',
    };
  });
const front = q.get('cam') === 'front';
const zoom = Number(q.get('zoom') ?? (items.length > 3 ? 2.2 : 3.2));
const focus = Number(q.get('focus') ?? 1.0);
const gap = Number(q.get('gap') ?? 1.25);
const play = q.get('play') === '1';
const status = (s: string) => { (window as unknown as { __kzsViewer: string }).__kzsViewer = s; };

const canvas = document.createElement('canvas');
document.body.prepend(canvas);
const r = new GameRenderer(canvas);
r.applySettings({ quality: 'high', resolutionScale: 1, bloom: true, reduceFlashing: false });
r.setBiomeLook(biomeLook(BIOMES[0].id));
const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 40).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: BIOMES[0].palette.floorA, roughness: 0.95 }));
floor.receiveShadow = true;
r.scene.add(floor);

const camYaw = front ? 0 : Math.PI / 4;
const right = front ? { x: 1, y: 0 } : r.iso.right;
const mixers: THREE.AnimationMixer[] = [];

async function main(): Promise<void> {
  const res = await fetch(q.get('src') ?? `/${entry.url}`);
  if (!res.ok) throw new Error(`fetch ${res.status}`);
  const template = await parseHeroTemplate(entry, await res.arrayBuffer());
  items.forEach((it, i) => {
    const k = (i - (items.length - 1) / 2) * gap;
    let root: THREE.Object3D;
    if (it.proc) {
      const rig = buildHero(hero.id);
      const u = createActorUniforms(hero.accent, ACTOR_LOOK.rim.playerStrength);
      for (const m of rig.materials) applyActorShader(m, u);
      root = rig.root;
    } else {
      const rig = instantiateHero(template, it.lod, hero.accent);
      const u = createActorUniforms(hero.accent, ACTOR_LOOK.rim.playerStrength);
      for (const m of rig.materials) applyActorShader(m, u);
      if (q.has('dissolve')) {
        u.uKzsDissolve.value = Number(q.get('dissolve'));
        u.uKzsDissolveColor.value.setHex(hero.accent);
      }
      if (q.has('status')) {
        u.uKzsStatusColor.value.setHex(parseInt(q.get('status')!, 16));
        u.uKzsStatusAmount.value = Number(q.get('sa') ?? 0.8);
      }
      if (q.has('flash')) {
        for (const m of rig.materials) {
          m.emissive.setHex(0xffffff);
          m.emissiveIntensity = Number(q.get('flash'));
        }
      }
      if (it.expr === 'blink') setBlink(rig, it.w);
      else if (it.expr) setFaceShape(rig, it.expr, it.w);
      // A veiled hero: the expression lights the veil instead (pipeline doc §13.2).
      if (rig.veil && rig.eyes && it.expr && it.expr !== 'blink') {
        rig.eyes.emissiveIntensity = veilIntensity(0, veilTarget(EXPRESSIONS.indexOf(it.expr as Expression), it.w), false);
      }
      // `debug=mats`: flat colors per material (eyes red, accent green) to check the material split.
      if (q.get('debug') === 'mats') {
        rig.eyes?.color.setHex(0xff0000);
        rig.eyes?.emissive.setHex(0xff0000);
        for (const g of rig.glow) g.emissive.setHex(0x00ff00);
      }
      if (i === 0) {
        (window as unknown as { __kzsDump: unknown }).__kzsDump = rig.skinned.map((m) => {
          m.geometry.computeBoundingBox();
          const b = m.geometry.boundingBox!;
          return { mat: (m.material as THREE.Material).name || m.material.constructor.name, eyes: m.material === rig.eyes, verts: m.geometry.attributes.position.count,
            min: b.min.toArray().map((v) => +v.toFixed(3)), max: b.max.toArray().map((v) => +v.toFixed(3)),
            morph: Object.keys(m.morphTargetDictionary ?? {}).length, inf: m.morphTargetInfluences?.slice(), rel: m.geometry.morphTargetsRelative };
        });
      }
      // `debug=xray`: see-through body material, to find buried pieces.
      if (q.get('debug') === 'xray') {
        rig.materials[0].transparent = true;
        rig.materials[0].opacity = 0.35;
        rig.materials[0].depthWrite = false;
      }
      const clip = it.clip ? rig.clips.find((c) => c.name === it.clip) : undefined;
      if (it.clip && !clip) throw new Error(`no clip ${it.clip}`);
      const overClip = it.over ? rig.clips.find((c) => c.name === it.over) : undefined;
      if (it.over && !overClip) throw new Error(`no clip ${it.over}`);
      if (clip || overClip) {
        const mixer = new THREE.AnimationMixer(rig.body);
        if (clip) {
          const action = mixer.clipAction(clip);
          action.play();
          action.time = it.t;
        }
        if (overClip) {
          // The same additive copy the game's animator plays (render/heroAnimator.ts).
          const action = mixer.clipAction(additiveClip(overClip));
          action.play();
          action.time = it.ot;
        }
        mixer.update(0);
        if (play) mixers.push(mixer);
      }
      root = rig.root;
    }
    root.position.set(right.x * k, 0, right.y * k);
    root.rotation.y = camYaw + THREE.MathUtils.degToRad(it.yaw);
    r.scene.add(root);
  });
}

r.iso.setZoom(zoom);
const resize = () => r.resize(window.innerWidth, window.innerHeight);
window.addEventListener('resize', resize);
resize();
r.followLight(0, 0);
const placeCamera = () => {
  const c = r.iso.camera;
  if (front) {
    c.position.set(0, focus, 30);
    c.lookAt(0, focus, 0);
  } else {
    r.iso.snap(0, 0);
    // Orthographic: lifting the whole camera by `focus` centers the view on that height.
    c.position.y += focus;
    c.updateMatrixWorld();
  }
};
let last = performance.now();
const loop = () => {
  const now = performance.now();
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  for (const m of mixers) m.update(dt);
  placeCamera();
  r.render();
  requestAnimationFrame(loop);
};
main().then(() => { loop(); status('ready'); }).catch((e: unknown) => { status(`error: ${String(e)}`); console.error(e); });
