import * as THREE from 'three';
import { CHARACTERS } from '../data/characters';
import { biomeLook } from '../data/artDirection';
import { BIOMES } from '../data/biomes';
import { ENEMIES } from '../data/enemies';
import { GameRenderer } from '../render/renderer';
import { buildEventPlace, settleAnswer, type EventPlace } from '../render/eventPlaces';
import { gateRoots } from '../render/kits/forestKit';
import { buildProp, rig, type ModelRig } from '../render/models';
import { buildActorModel } from '../render/actorModels';
import { buildHero } from '../render/heroes';

/**
 * Dev-only model gallery (served by `npm run dev` at /gallery.html, not part of the build): every
 * hero, enemy and prop under the real in-game renderer, lighting, bloom and camera, so silhouette
 * readability can be reviewed side by side (and screenshotted by the visual check script).
 */
const canvas = document.createElement('canvas');
document.body.prepend(canvas);
const r = new GameRenderer(canvas);
r.applySettings({ quality: 'high', resolutionScale: 1, bloom: true, reduceFlashing: false });
r.setBiomeLook(biomeLook(BIOMES[0].id));
const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 40).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: BIOMES[0].palette.floorA, roughness: 0.95 }));
floor.receiveShadow = true;
r.scene.add(floor);
// `?only=heroes` frames the six hero models alone, closer (hero model review).
const only = new URLSearchParams(location.search).get('only');
/** `?only=places`: the event places, before and after their answers, and three tiles of the root gate. */
function places(): ModelRig[] {
  const after = (kind: EventPlace, color: number, answer: string) => { const p = buildEventPlace(kind, color); settleAnswer(p, answer); return p; };
  const gate = rig(1.8);
  for (const x of [-1, 0, 1]) gate.body.add(new THREE.Mesh(gateRoots(true), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92 })).translateX(x));
  return [buildEventPlace('lampPost', 0xffb45a), after('lampPost', 0xffb45a, 'hang'), buildEventPlace('callingStone', 0x7ff0d0), buildEventPlace('openWall', 0xffe0a0), after('openWall', 0xffe0a0, 'leave'), gate];
}
const heroesOnly = only === 'heroes' || only === 'places';
const items = only === 'places' ? places() : heroesOnly ? CHARACTERS.map((c) => buildHero(c.id)) : [
  ...CHARACTERS.map((c) => buildHero(c.id)),
  ...ENEMIES.map((e) => buildActorModel(e, 'char.kaizz')),
  buildProp('chest', 0xffd36b), buildProp('shrine', 0xff4d6d), buildProp('exitPortal', 0x7cf3ff), buildProp('fusionLoom', 0xd59cff), buildProp('pathKnot', 0x7cf3ff),
];
const perRow = 6;
items.forEach((rig, i) => {
  const col = i % perRow;
  const row = Math.floor(i / perRow);
  if (heroesOnly) {
    // One row across the screen: step along the camera's screen-right direction on the floor.
    const k = (i - (items.length - 1) / 2) * (only === 'places' ? 2.5 : 1.6);
    rig.root.position.set(r.iso.right.x * k, 0, r.iso.right.y * k);
  } else rig.root.position.set((col - (perRow - 1) / 2) * 2.6, 0, (row - 1) * 3.2);
  rig.root.rotation.y = Math.PI * 0.25;
  r.scene.add(rig.root);
});
r.iso.setZoom(only === 'places' ? 3.4 : heroesOnly ? 2.6 : 1.15);
r.iso.snap(0, 0);
const resize = () => r.resize(window.innerWidth, window.innerHeight);
window.addEventListener('resize', resize);
resize();
r.followLight(0, 0);
const loop = () => { r.iso.update(1 / 60, 0, 0, 0, 0); r.render(); requestAnimationFrame(loop); };
loop();
