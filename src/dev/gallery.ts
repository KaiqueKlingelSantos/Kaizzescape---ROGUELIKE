import * as THREE from 'three';
import { CHARACTERS } from '../data/characters';
import { biomeLook } from '../data/artDirection';
import { BIOMES } from '../data/biomes';
import { ENEMIES } from '../data/enemies';
import { GameRenderer } from '../render/renderer';
import { buildEnemy, buildProp, buildWeaver } from '../render/models';

/**
 * Dev-only model gallery (served by `npm run dev` at /gallery.html, not part of the build): every
 * weaver, enemy and prop under the real in-game renderer, lighting, bloom and camera, so silhouette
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
const items = [
  ...CHARACTERS.map((c) => buildWeaver(c.color, c.accent)),
  ...ENEMIES.map((e) => buildEnemy(e.shape, e.color, e.accent)),
  buildProp('chest', 0xffd36b), buildProp('shrine', 0xff4d6d), buildProp('exitPortal', 0x7cf3ff), buildProp('fusionLoom', 0xd59cff),
];
const perRow = 6;
items.forEach((rig, i) => {
  const col = i % perRow;
  const row = Math.floor(i / perRow);
  rig.root.position.set((col - (perRow - 1) / 2) * 2.6, 0, (row - 1) * 3.2);
  rig.root.rotation.y = Math.PI * 0.25;
  r.scene.add(rig.root);
});
r.iso.setZoom(1.15);
r.iso.snap(0, 0);
const resize = () => r.resize(window.innerWidth, window.innerHeight);
window.addEventListener('resize', resize);
resize();
r.followLight(0, 0);
const loop = () => { r.iso.update(1 / 60, 0, 0, 0, 0); r.render(); requestAnimationFrame(loop); };
loop();
