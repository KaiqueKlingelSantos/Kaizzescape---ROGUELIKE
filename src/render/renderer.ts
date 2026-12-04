import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { IsoCamera } from './isoCamera';

export type QualityPreset = 'low' | 'medium' | 'high';

export interface RenderSettings {
  quality: QualityPreset;
  /** 0.5–1: internal resolution multiplier. */
  resolutionScale: number;
  bloom: boolean;
  reduceFlashing: boolean;
}

export const DEFAULT_RENDER_SETTINGS: RenderSettings = { quality: 'medium', resolutionScale: 1, bloom: true, reduceFlashing: false };

/**
 * Owns the WebGL renderer, scene, lights and post-processing (HDR bloom → ACES tonemapping → sRGB).
 * Magic materials emit HDR values above the bloom threshold; the environment stays below it,
 * so only spells, threats and pickups glow (readability hierarchy).
 */
export class GameRenderer {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly iso = new IsoCamera();
  readonly hemi: THREE.HemisphereLight;
  readonly key: THREE.DirectionalLight;
  private readonly composer: EffectComposer;
  private readonly bloomPass: UnrealBloomPass;
  private settings: RenderSettings = { ...DEFAULT_RENDER_SETTINGS };
  width = 1;
  height = 1;

  constructor(readonly canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.hemi = new THREE.HemisphereLight(0x8fb3c7, 0x2a3a2e, 1.75);
    this.key = new THREE.DirectionalLight(0xffe0b5, 2.7);
    this.key.position.set(-14, 30, 8);
    this.key.shadow.mapSize.set(2048, 2048);
    const sc = this.key.shadow.camera;
    sc.left = -26; sc.right = 26; sc.top = 26; sc.bottom = -26; sc.near = 1; sc.far = 90;
    this.key.shadow.bias = -0.0006;
    this.scene.add(this.hemi, this.key, this.key.target);

    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.iso.camera));
    this.bloomPass = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.85, 0.55, 0.9);
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(new OutputPass());
    this.applySettings(this.settings);
  }

  applySettings(s: RenderSettings): void {
    this.settings = { ...s };
    const shadows = s.quality === 'high';
    this.renderer.shadowMap.enabled = shadows;
    this.key.castShadow = shadows;
    this.bloomPass.enabled = s.bloom && s.quality !== 'low';
    this.bloomPass.strength = s.reduceFlashing ? 0.55 : 0.85;
    this.resize(this.width, this.height);
  }

  get currentSettings(): RenderSettings {
    return this.settings;
  }

  setBiomeLighting(palette: { fog: number; ambient: number; key: number }): void {
    this.scene.background = new THREE.Color(palette.fog);
    this.scene.fog = new THREE.Fog(palette.fog, ISO_FOG_NEAR, ISO_FOG_FAR);
    this.hemi.color.setHex(palette.ambient);
    this.key.color.setHex(palette.key);
  }

  resize(width: number, height: number): void {
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    const base = Math.min(window.devicePixelRatio || 1, this.settings.quality === 'high' ? 2 : 1.5);
    const ratio = base * this.settings.resolutionScale * (this.settings.quality === 'low' ? 0.75 : 1);
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(this.width, this.height, false);
    this.composer.setPixelRatio(ratio);
    this.composer.setSize(this.width, this.height);
    // Bloom at half resolution: plenty for soft glows, a quarter of the fill cost.
    this.bloomPass.resolution.set(Math.round(this.width * ratio * 0.5), Math.round(this.height * ratio * 0.5));
    this.iso.resize(this.width, this.height);
  }

  /** Keeps the shadow frustum centered on the action. */
  followLight(x: number, y: number): void {
    this.key.position.set(x - 14, 30, y + 8);
    this.key.target.position.set(x, 0, y);
  }

  render(): void {
    this.composer.render();
  }

  dispose(): void {
    this.composer.dispose();
    this.renderer.dispose();
  }
}

/** Fog distances along the camera view axis (camera sits ISO.distance away from its focus). */
const ISO_FOG_NEAR = 52;
const ISO_FOG_FAR = 92;
