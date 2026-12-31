import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { biomeLook, FLASH_LIMITS, POST, type BiomeLook, type MoodShift, type RoomMood } from '../data/artDirection';
import { RENDER_PRESETS } from '../data/quality';
import { ProgramPins } from './programPins';
import { FinalPass } from './finalPass';
import { installHeightFog, setHeightFog } from './heightFog';
import { IsoCamera } from './isoCamera';

export type { QualityPreset } from '../data/quality';
import type { QualityPreset } from '../data/quality';

export interface RenderSettings {
  quality: QualityPreset;
  /** 0.5–1: internal resolution multiplier. */
  resolutionScale: number;
  bloom: boolean;
  reduceFlashing: boolean;
}

/** Short stable hash of a program cache key (debug output only). */
function hashKey(k: string): string {
  let h = 2166136261;
  for (let i = 0; i < k.length; i++) h = Math.imul(h ^ k.charCodeAt(i), 16777619);
  return (h >>> 0).toString(36);
}

export const DEFAULT_RENDER_SETTINGS: RenderSettings = { quality: 'medium', resolutionScale: 1, bloom: true, reduceFlashing: false };

/** Mood values currently on screen; they ease toward the target mood (POST.moodBlendTime). */
interface MoodState { saturation: number; exposure: number; tint: THREE.Color; tintAmount: number; vignette: number }

/**
 * Owns the WebGL renderer, scene, lights and post-processing:
 * scene (HDR, height + depth fog) → bloom (only above the HDR threshold) → final pass (ACES, sRGB,
 * biome grade, mood, vignette, reactive aberration). Every number comes from the biome look
 * (`BIOME_LOOK`), the quality preset (`RENDER_PRESETS`) or `POST`, as the art bible requires.
 * Magic materials emit HDR values above the bloom threshold; the environment stays below it,
 * so only spells, threats and pickups glow (readability hierarchy).
 */
export class GameRenderer {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly iso = new IsoCamera();
  /** Sky/ground fill. */
  readonly hemi: THREE.HemisphereLight;
  /** Warm key light (casts shadows on presets that allow them). */
  readonly key: THREE.DirectionalLight;
  /** Cool back light from the far side: rims silhouettes against the floor. */
  readonly rim: THREE.DirectionalLight;
  private readonly composer: EffectComposer;
  private readonly bloomPass: UnrealBloomPass;
  private readonly finalPass: FinalPass;
  private settings: RenderSettings = { ...DEFAULT_RENDER_SETTINGS };
  private look: BiomeLook = biomeLook('');
  private readonly mood: MoodState = { saturation: 1, exposure: 1, tint: new THREE.Color(1, 1, 1), tintAmount: 0, vignette: 1 };
  private moodTarget: MoodShift = this.look.moods.explore;
  private readonly moodTint = new THREE.Color();
  private aberration = 0;
  /** Seconds until another aberration kick is accepted (FLASH_LIMITS.globalFlashCooldown). */
  private aberrationCooldown = 0;
  width = 1;
  height = 1;

  constructor(readonly canvas: HTMLCanvasElement) {
    installHeightFog();
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.info.autoReset = false;
    // Reading every program's log makes the driver finish it on the spot: for the debug builds that the checks run on.
    this.renderer.debug.checkShaderErrors = import.meta.env.DEV || new URLSearchParams(location.search).has('debug');

    this.hemi = new THREE.HemisphereLight();
    this.key = new THREE.DirectionalLight();
    this.rim = new THREE.DirectionalLight();
    const sc = this.key.shadow.camera;
    sc.left = -26; sc.right = 26; sc.top = 26; sc.bottom = -26; sc.near = 1; sc.far = 90;
    this.key.shadow.bias = -0.0006;
    this.scene.add(this.hemi, this.key, this.key.target, this.rim, this.rim.target);

    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.iso.camera));
    this.bloomPass = new UnrealBloomPass(new THREE.Vector2(256, 256), 1, 0.5, 1);
    this.composer.addPass(this.bloomPass);
    this.finalPass = new FinalPass();
    this.composer.addPass(this.finalPass);
    this.setBiomeLook(this.look);
    this.applySettings(this.settings);
  }

  applySettings(s: RenderSettings): void {
    this.settings = { ...s };
    const preset = RENDER_PRESETS[s.quality];
    this.renderer.shadowMap.enabled = preset.shadows;
    this.key.castShadow = preset.shadows;
    if (preset.shadows && this.key.shadow.mapSize.x !== preset.shadowMapSize) {
      this.key.shadow.mapSize.set(preset.shadowMapSize, preset.shadowMapSize);
      this.key.shadow.map?.dispose();
      this.key.shadow.map = null;
    }
    this.bloomPass.enabled = s.bloom && preset.bloom;
    if (s.reduceFlashing) this.aberration = 0;
    this.applyBloom();
    this.resize(this.width, this.height);
  }

  get currentSettings(): RenderSettings {
    return this.settings;
  }

  /** Lighting, fog, height fog, grade and bloom for a biome (art bible §4). */
  setBiomeLook(look: BiomeLook): void {
    this.look = look;
    const L = look.light;
    this.hemi.color.setHex(L.sky);
    this.hemi.groundColor.setHex(L.ground);
    this.hemi.intensity = L.hemiIntensity;
    this.key.color.setHex(L.key);
    this.key.intensity = L.keyIntensity;
    this.rim.color.setHex(L.rim);
    this.rim.intensity = L.rimIntensity;
    const F = look.fog;
    this.scene.background = new THREE.Color(F.color);
    this.scene.fog = new THREE.Fog(F.color, F.near, F.far);
    setHeightFog(F.height, F.heightDensity, F.heightFalloff, F.heightTop);
    this.moodTarget = look.moods.explore;
    this.snapMood();
    this.applyBloom();
    this.followLight(this.iso.focusX, this.iso.focusY);
  }

  /** Eases the grade toward a room mood (explore, combat, cleared, boss, boss phase 3). */
  setMood(mood: RoomMood): void {
    this.moodTarget = this.look.moods[mood];
  }

  /** Reactive chromatic aberration kick (0–1). Ignored with "Reduce flashing". */
  kickAberration(amount: number): void {
    if (this.settings.reduceFlashing || this.aberrationCooldown > 0) return;
    this.aberration = Math.min(1, Math.max(this.aberration, amount));
    this.aberrationCooldown = FLASH_LIMITS.globalFlashCooldown;
  }

  /** Per render frame: mood blending and aberration decay (unscaled presentation time). */
  update(dt: number): void {
    const k = dt > 0 ? 1 - Math.exp(-dt * (3 / POST.moodBlendTime)) : 0;
    const m = this.mood;
    const t = this.moodTarget;
    m.saturation += (t.saturation - m.saturation) * k;
    m.exposure += (t.exposure - m.exposure) * k;
    m.tintAmount += (t.tintAmount - m.tintAmount) * k;
    m.vignette += (t.vignette - m.vignette) * k;
    m.tint.lerp(this.moodTint.setHex(t.tint), k);
    this.aberration = Math.max(0, this.aberration - POST.aberration.decayPerSecond * dt);
    this.aberrationCooldown = Math.max(0, this.aberrationCooldown - dt);
    this.applyGrade();
  }

  private snapMood(): void {
    const m = this.mood;
    const t = this.moodTarget;
    m.saturation = t.saturation; m.exposure = t.exposure; m.tintAmount = t.tintAmount; m.vignette = t.vignette;
    m.tint.setHex(t.tint);
    this.applyGrade();
  }

  private applyGrade(): void {
    this.renderer.toneMappingExposure = this.look.light.exposure * this.mood.exposure;
    this.finalPass.setGrade(this.look.grade, this.mood.saturation, this.mood.vignette, this.mood.tint, this.mood.tintAmount);
    const a = this.aberration;
    this.finalPass.uniforms.uAberration.value = a * a * POST.aberration.maxOffset;
  }

  private applyBloom(): void {
    const b = this.look.bloom;
    this.bloomPass.strength = this.settings.reduceFlashing ? b.strengthReduced : b.strength;
    this.bloomPass.radius = b.radius;
    this.bloomPass.threshold = b.threshold;
  }

  resize(width: number, height: number): void {
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    const preset = RENDER_PRESETS[this.settings.quality];
    const base = Math.min(window.devicePixelRatio || 1, preset.pixelRatioCap);
    const ratio = base * this.settings.resolutionScale * preset.resolutionMul;
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(this.width, this.height, false);
    this.composer.setPixelRatio(ratio);
    this.composer.setSize(this.width, this.height);
    const br = preset.bloomResolution;
    this.bloomPass.resolution.set(Math.round(this.width * ratio * br), Math.round(this.height * ratio * br));
    this.iso.resize(this.width, this.height);
  }

  /** Keeps the shadow frustum and both directional lights centered on the action. */
  followLight(x: number, y: number): void {
    const ko = this.look.light.keyOffset;
    const ro = this.look.light.rimOffset;
    this.key.position.set(x + ko[0], ko[1], y + ko[2]);
    this.key.target.position.set(x, 0, y);
    this.rim.position.set(x + ro[0], ro[1], y + ro[2]);
    this.rim.target.position.set(x, 0, y);
  }

  render(): void {
    // Stats cover the whole frame (scene, shadow, bloom and final passes), not only the last pass.
    this.renderer.info.reset();
    this.composer.render();
  }

  /**
   * Draws a small scene into a canvas of the interface (the hero on the equipment screens): on this very canvas, just before the frame
   * that covers it, then copied. As large as fits and at most twice the size shown, which smooths its edges.
   */
  still(scene: THREE.Scene, camera: THREE.Camera, out: HTMLCanvasElement, exposure: number): void {
    const r = this.renderer, gl = this.canvas, dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(1, Math.round(out.clientWidth * dpr)), h = Math.max(1, Math.round(out.clientHeight * dpr));
    if (out.width !== w || out.height !== h) { out.width = w; out.height = h; }
    const k = Math.min(2, gl.width / w, gl.height / h), W = Math.floor(w * k), H = Math.floor(h * k), ratio = r.getPixelRatio(), was = r.toneMappingExposure;
    r.setRenderTarget(null);
    r.setViewport(0, 0, W / ratio, H / ratio);
    r.setScissor(0, 0, W / ratio, H / ratio);
    r.setScissorTest(true);
    r.toneMappingExposure = exposure;
    r.render(scene, camera);
    r.toneMappingExposure = was;
    r.setScissorTest(false);
    r.setViewport(0, 0, this.width, this.height);
    out.getContext('2d')!.drawImage(gl, 0, gl.height - H, W, H, 0, 0, w, h);
    this.pins.keep(r.info.programs);
  }

  /**
   * Compiles every shader the floor can need before play starts (art bible §6, performance skill:
   * no first-use hitch). Compiles the live scene, plus off-scene samples (every enemy model, props)
   * against this scene's lights and fog. The samples must stay alive while the floor is played:
   * disposing their materials would release the programs they hold.
   *
   * The scene is drawn into the composer's linear HDR target (no tonemapping, linear output; the final
   * pass tonemaps). three.js picks the program variant from the bound render target, so compiling with
   * the canvas bound would build sRGB + ACES variants that are never used (found in Phase 3: every
   * prewarmed program was the wrong variant).
   */
  precompile(samples: THREE.Object3D[]): void {
    const holder = new THREE.Scene();
    // A sample that is already in a scene goes back to its place: taken out for good, it would never be drawn.
    const homes = samples.map((o) => o.parent);
    for (const o of samples) holder.add(o);
    const previous = this.renderer.getRenderTarget();
    this.renderer.setRenderTarget(this.composer.readBuffer);
    this.renderer.compile(this.scene, this.iso.camera);
    this.renderer.compile(holder, this.iso.camera, this.scene);
    this.renderer.setRenderTarget(previous);
    samples.forEach((o, i) => (homes[i] ? homes[i]!.add(o) : holder.remove(o)));
    this.pins.keep(this.renderer.info.programs);
  }

  /** Programs outlive the floor that compiled them: no floor change recompiles one. */
  private readonly pins = new ProgramPins();

  /** Counters of the frame just drawn, without `frameStats`'s program keys (debug perf overlay). */
  counters(): { calls: number; triangles: number; points: number; programs: number; geometries: number; textures: number } {
    const i = this.renderer.info;
    return { calls: i.render.calls, triangles: i.render.triangles, points: i.render.points, programs: i.programs?.length ?? 0, geometries: i.memory.geometries, textures: i.memory.textures };
  }

  /** Per-frame GPU workload counters (debug capture and performance report). */
  frameStats(): { calls: number; triangles: number; points: number; programs: number; programsCreated: number; geometries: number; textures: number; pixelRatio: number; programKeys: string[] } {
    const i = this.renderer.info;
    // three.js numbers its programs in creation order: the highest live id + 1 counts every program compiled
    // since boot (live or since deleted), so floor changes that recompile shaders show up in the soak test.
    let created = 0;
    for (const p of i.programs ?? []) created = Math.max(created, (p as unknown as { id: number }).id + 1);
    return {
      calls: i.render.calls, triangles: i.render.triangles, points: i.render.points,
      programs: i.programs?.length ?? 0, programsCreated: created, geometries: i.memory.geometries, textures: i.memory.textures,
      pixelRatio: this.renderer.getPixelRatio(),
      // Debug: one short key per live program, to diff which programs a scene adds after the prewarm.
      programKeys: (i.programs ?? []).map((p) => `${p.cacheKey.length > 400 ? p.cacheKey.slice(0, 48) : p.cacheKey}#${hashKey(p.cacheKey)}`),
    };
  }

  /**
   * Debug capture helper: every visible object whose world position lies within `r` (XZ) of (x, y),
   * with its type, material and emissive read. Used to trace unexpected glows in captures.
   */
  /** Debug (?debug=1): screen pixel of a sim point (x, y) at height h, for capture probes. */
  toScreen(x: number, y: number, h: number): { px: number; py: number } {
    const v = new THREE.Vector3(x, h, y).project(this.iso.camera);
    const el = this.renderer.domElement;
    return { px: ((v.x + 1) / 2) * el.clientWidth, py: ((1 - v.y) / 2) * el.clientHeight };
  }

  probe(x: number, y: number, r: number): Array<Record<string, unknown>> {
    const out: Array<Record<string, unknown>> = [];
    const p = new THREE.Vector3();
    const mat = new THREE.Matrix4();
    this.scene.traverseVisible((o) => {
      const inst = o as THREE.InstancedMesh;
      if (inst.isInstancedMesh) {
        let near = 0;
        for (let i = 0; i < inst.count; i++) {
          inst.getMatrixAt(i, mat);
          p.setFromMatrixPosition(mat);
          if (Math.hypot(p.x - x, p.z - y) <= r) near++;
        }
        if (near > 0) out.push({ type: 'InstancedMesh', near, count: inst.count, material: (inst.material as THREE.Material).type, color: (inst.material as THREE.MeshBasicMaterial).color?.getHexString() });
        return;
      }
      const pts = o as THREE.Points;
      if (pts.isPoints) {
        const pos = pts.geometry.getAttribute('position');
        const col = pts.geometry.getAttribute('aColor');
        const size = pts.geometry.getAttribute('aSize');
        const alpha = pts.geometry.getAttribute('aAlpha');
        for (let i = 0; i < pos.count; i++) {
          if (Math.hypot(pos.getX(i) - x, pos.getZ(i) - y) > r || pos.getY(i) < -50) continue;
          out.push({ type: 'Point', y: +pos.getY(i).toFixed(2), size: size ? +size.getX(i).toFixed(2) : undefined, alpha: alpha ? +alpha.getX(i).toFixed(2) : undefined,
            color: col ? [col.getX(i), col.getY(i), col.getZ(i)].map((c) => +c.toFixed(2)) : undefined });
        }
        return;
      }
      o.getWorldPosition(p);
      if (Math.hypot(p.x - x, p.z - y) > r) return;
      const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
      const light = o as THREE.PointLight;
      out.push({
        type: o.type, name: o.name, y: +p.y.toFixed(2), scale: +o.scale.x.toFixed(2),
        material: m?.type, color: m?.color?.getHexString(), emissive: m?.emissive?.getHexString(), emissiveIntensity: m?.emissiveIntensity,
        blending: m?.blending, intensity: light.isLight ? light.intensity : undefined,
      });
    });
    return out;
  }

  /** Debug: the scene objects whose material uses the program with this `frameStats().programKeys` hash. */
  programOwners(hash: string): string[] {
    const out: string[] = [];
    this.scene.traverse((o) => {
      const mats = (o as THREE.Mesh).material;
      for (const m of Array.isArray(mats) ? mats : mats ? [mats] : []) {
        const prog = (this.renderer.properties.get(m) as { currentProgram?: { cacheKey: string } }).currentProgram;
        if (prog && hashKey(prog.cacheKey) === hash) out.push(`${o.type} ${m.type} parent=${o.parent?.type ?? '-'} visible=${o.visible} color=${(m as THREE.MeshBasicMaterial).color?.getHexString()}`);
      }
    });
    return out;
  }

  dispose(): void {
    this.composer.dispose();
    this.renderer.dispose();
  }
}
