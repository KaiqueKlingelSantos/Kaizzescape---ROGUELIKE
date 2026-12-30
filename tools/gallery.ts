import * as THREE from 'three';
import { ACTOR_LOOK, biomeLook } from '../src/data/artDirection';
import { getEnemy } from '../src/data/enemies';
import { applyActorShader, createActorUniforms } from '../src/render/actorShader';
import { buildEnemy } from '../src/render/models';
import { buildProp } from '../src/render/interactables';
import { parseGearFile } from '../src/render/gearFile';
import { buildGearDrop, useGearFile } from '../src/render/gearModels';
import { propModel } from '../src/render/propView';
import type { PropKindId } from '../src/data/props';

/**
 * Model gallery (development only, never bundled): sculpted models under a biome's light, from the game's own camera
 * angle (`view=iso`) or a low hero angle (`view=low`). `?show=enemy.thornling,prop.forest.cocoon&biome=…&cell=2.4`.
 * A weapon or a piece of equipment goes by its id, as it lies on the floor (`gear.turnkey_blade`).
 * Interactables are `item.<kind>` or `item.<kind>:<hex color>` (`item.chest`, `item.sigilChoice:c77dff`); `open=1` opens
 * the chest, `rot` turns objects (radians, on top of how they stand in play). Drawn once; `document.title` becomes "ready" and `window.__tris` lists the triangles per model.
 */
/** As the game colors them (EntityLayer.propColor). */
const ITEM_COLOR: Record<string, number> = { exitPortal: 0x7cf3ff, fusionLoom: 0xd59cff, shopHeal: 0x5cff8a, sigilChoice: 0x4aa8ff, shopSigil: 0xff7a3c };
const q = new URLSearchParams(location.search);
if (q.get('gear') !== 'forms') useGearFile(parseGearFile(new Uint8Array(await (await fetch('/models/gear.bin')).arrayBuffer())));
const ids = (q.get('show') ?? 'enemy.thornling').split(',');
const look = biomeLook(q.get('biome') ?? 'biome.forgotten_forest');
const cell = Number(q.get('cell') ?? 2.4);
const cols = Number(q.get('cols') ?? Math.min(4, ids.length));
const pitch = THREE.MathUtils.degToRad(q.get('view') === 'low' ? 18 : 52);

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(devicePixelRatio);
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = look.light.exposure;
renderer.shadowMap.enabled = true;
document.body.append(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color(look.terrain.ground).multiplyScalar(0.5);
scene.add(new THREE.HemisphereLight(look.light.sky, look.light.ground, look.light.hemiIntensity));
const key = new THREE.DirectionalLight(look.light.key, look.light.keyIntensity);
key.position.set(...(look.light.keyOffset as [number, number, number]));
key.castShadow = true;
key.shadow.mapSize.set(2048, 2048);
const R = cell * Math.max(cols, 2);
Object.assign(key.shadow.camera, { left: -R, right: R, top: R, bottom: -R });
const rim = new THREE.DirectionalLight(look.light.rim, look.light.rimIntensity);
rim.position.set(...(look.light.rimOffset as [number, number, number]));
scene.add(key, rim);
const ground = new THREE.Mesh(new THREE.PlaneGeometry(200, 200).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: look.materials.paving, roughness: 0.95 }));
ground.receiveShadow = true;
scene.add(ground);

const yaw = Math.PI / 4;
const right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
const down = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
const rows = Math.ceil(ids.length / cols);
const tris: Record<string, number> = {};
ids.forEach((id, i) => {
  let root: THREE.Object3D;
  if (id.startsWith('prop.')) {
    root = propModel(id as PropKindId);
    root.rotation.y = Number(q.get('rot') ?? 0);
  } else if (id.startsWith('gear.')) {
    root = buildGearDrop([{ def: id }], null).root;
    root.rotation.y = yaw + Number(q.get('rot') ?? 0);
  } else if (id.startsWith('item.')) {
    const [kind, hex] = id.slice(5).split(':');
    const rig = buildProp(kind, hex ? parseInt(hex, 16) : ITEM_COLOR[kind] ?? 0xffd27a);
    if (rig.parts.lid && q.has('open')) rig.parts.lid.rotation.x = -1.9;
    for (const m of rig.glow) m.emissiveIntensity = 2.2;
    root = rig.root;
    root.rotation.y = yaw + Number(q.get('rot') ?? 0);
  } else {
    const def = getEnemy(id);
    const rig = buildEnemy(def.shape, def.color, def.accent);
    const u = createActorUniforms(ACTOR_LOOK.rim.enemyColor, ACTOR_LOOK.rim.enemyStrength);
    for (const m of [...rig.materials, ...rig.glow]) applyActorShader(m, u);
    root = rig.root;
    // Toward the camera, turned a little to show the side.
    root.rotation.y = yaw + Number(q.get('turn') ?? -0.35);
  }
  root.position.addScaledVector(right, ((i % cols) - (cols - 1) / 2) * cell).addScaledVector(down, (Math.floor(i / cols) - (rows - 1) / 2) * cell * (q.get('view') === 'low' ? 2.6 : 1.3));
  let n = 0;
  root.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { n += (m.geometry.index?.count ?? m.geometry.getAttribute('position').count) / 3; m.castShadow ||= id.startsWith('prop.'); } });
  tris[id] = n;
  scene.add(root);
});
const w = cell * cols;
const h = (w * innerHeight) / innerWidth;
const camera = new THREE.OrthographicCamera(-w / 2, w / 2, h / 2, -h / 2, 0.1, 200);
camera.position.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)).multiplyScalar(60);
const lift = Number(q.get('lift') ?? 0.6);
camera.position.y += lift;
camera.lookAt(0, lift, 0);
renderer.render(scene, camera);
Object.assign(window, { __tris: tris });
document.title = 'ready';
