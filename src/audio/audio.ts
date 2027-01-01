import { AmbiencePlayer } from './ambience';
import { MOMENTS, type MomentId } from './moments';
import { InstrumentBank } from './instrumentBank';
import { OpeningMusic } from './openingMusic';
import { Soundtrack, type MusicCue } from './soundtrack';
import type { WeaponClass } from '../data/gear';
import type { DeedEventKind } from '../sim/deeds';
import type { GearEventKind } from '../sim/gear';
import type { DoorVoice } from '../data/doors';
import type { SealVoice } from '../data/secrets';
import type { MechanismVoice } from '../data/mechanisms';
import type { TraceKind } from '../data/traces';
import type { ShrineVoice } from '../data/shrines';
import type { SimEvents } from '../sim/types';
import type { CalmLook } from '../data/ground';
import type { ChestVoice } from '../data/chests';
import { CREATURE_VOICES } from './creatureVoices';
import { BOSS_VOICES, hemoraParry, hemoraRain, morvaneToll, waxCatches } from './bossVoices';
import { THREAT_BEAMS, THREAT_SOUNDS } from './threatSounds';
import type { Matter } from '../data/threatVfx';
import { BLAST_SOUNDS, GATHER, type Voices } from './blastSounds';
import type { PickupKind, TraitEventKind, WaveVoice } from '../sim/types';
import type { PropMaterial } from '../data/props';
import type { ElementId } from '../data/elements';
import { BLAST } from '../data/blastVfx';
import type { DeliveryKind } from '../data/sigils';
import type { AttackKind } from '../data/enemies';

/**
 * Procedural audio (WebAudio, no third-party samples): synthesized SFX with per-sound voice limits
 * and cooldowns, a bus mixer (master → compressor; music / sfx / ui), and a generative adaptive
 * soundtrack (soundtrack.ts) whose layers follow the game state. Everything is created lazily after a user gesture.
 */
/** Steps to each side, and how far into one ear the last goes: never all the way. */
const SIDES = 2, SIDE_REACH = 0.62;
/** What happens is heard over the music that plays under it. */
const SFX_OVER = 1.5;
/** What is left of the music under a boss's warning (−3 dB). */
const DUCK = 0.71;
/** The mix comes out this much louder (9.5 dB), below a ceiling of −2 dBFS (what is left is for the peaks between samples) that a sound approaches and never crosses. */
const MAKE_UP = 3, TOP = 0.8, KNEE = 0.45;
const CEILING = Float32Array.from({ length: 4097 }, (_, i) => {
  const x = i / 2048 - 1, a = Math.abs(x);
  return Math.sign(x) * (a <= KNEE ? a : KNEE + (TOP - KNEE) * Math.tanh((a - KNEE) / (TOP - KNEE)));
});

/** What comes out for what goes in (exported for its test). */
export const ceilingAt = (x: number): number => CEILING[Math.round((Math.max(-1, Math.min(1, x)) + 1) * 2048)];

export interface AudioVolumes {
  master: number;
  music: number;
  sfx: number;
  ui: number;
  ambience: number;
}

const ELEMENT_TINT: Record<ElementId, { freq: number; wave: OscillatorType; noise: number; filter: number }> = {
  fire: { freq: 220, wave: 'sawtooth', noise: 0.5, filter: 1800 },
  ice: { freq: 1320, wave: 'sine', noise: 0.1, filter: 6000 },
  lightning: { freq: 660, wave: 'square', noise: 0.6, filter: 7000 },
  poison: { freq: 180, wave: 'sine', noise: 0.25, filter: 900 },
  arcane: { freq: 880, wave: 'triangle', noise: 0.05, filter: 5000 },
  shadow: { freq: 110, wave: 'sawtooth', noise: 0.2, filter: 700 },
  light: { freq: 1046, wave: 'sine', noise: 0.05, filter: 8000 },
  nature: { freq: 392, wave: 'triangle', noise: 0.15, filter: 2500 },
  blood: { freq: 146, wave: 'sine', noise: 0.3, filter: 800 },
  gravity: { freq: 70, wave: 'sine', noise: 0.15, filter: 500 },
};

/** The codex (see AudioEngine.book). */
export type BookCue = 'rise' | 'open' | 'turn' | 'reveal' | 'close' | 'passage';

interface Voice { until: number }

/** Crimson Citadel sound cues (see AudioEngine.citadel). */
export type CitadelCue = 'clang' | 'wallSlam' | 'latch' | 'unlatch' | 'drain' | 'rally' | 'coagulate' | 'guardBreak' | 'hounds' | 'maze' | 'mazeStep';

/** Arcane Ruins sound cues (see AudioEngine.ruins). */
export type RuinsCue = 'adopt' | 'prism' | 'swarm' | 'glyphDraw' | 'glyphFuse' | 'glyphStrike' | 'read' | 'interrupt' | 'mimic' | 'shelves' | 'shelfStep' | 'shelfFall';

/** Void Dimension sound cues (see AudioEngine.voidCue). */
/** The Prison's Heart: the Mantle tearing open and re-knitting, the throne, the reel and the closing hand. */
export type HeartCue = 'mantleOpen' | 'mantleKnit' | 'throneDown' | 'throneFall' | 'reel' | 'absorb' | 'handWarn' | 'handLand'
  | 'stay' | 'come' | 'go' | 'carried' | 'wornShut' | 'wornTug' | 'wornOut' | 'grasp' | 'threadsBack';
/** Your Echo and the Void rift (spec C7c). */
export type EchoCue = 'rift' | 'dash' | 'hesitate' | 'steps' | 'broken';
/** The Forest (spec C8): the Lantern Stag's Mend and Thornveil's Rootwall, cage and uproot. */
export type ForestCue = 'mendStart' | 'mendHeal' | 'mendSnuff' | 'rootRise' | 'rootWither' | 'rootBurn' | 'cageOpen' | 'uproot';
export type VoidCue = 'implode' | 'swallow' | 'spit' | 'link' | 'bubble' | 'bubblePop' | 'cut' | 'tug' | 'riftClose' | 'severMark' | 'severCut' | 'severRestore';

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private musicBus!: GainNode;
  /** After the music's volume: how far it gives way to a warning (`duck`). */
  private musicDip!: GainNode;
  /** The world's sounds, from left to right: a sound goes to the one nearest to where it happens. */
  private readonly sides: GainNode[] = [];
  private side = 0;
  private sfxOut!: GainNode;
  private output!: GainNode;
  private mono = false;
  private uiBus!: GainNode;
  private ambienceBus!: GainNode;
  private noise!: AudioBuffer;
  private readonly voices = new Map<string, Voice[]>();
  private readonly lastPlay = new Map<string, number>();
  private volumes: AudioVolumes = { master: 0.8, music: 0.6, sfx: 0.8, ui: 0.7, ambience: 0.7 };
  private ambience: AmbiencePlayer | null = null;
  /** The place around the player, kept from before there was any sound to play. */
  private place: string | null = null;
  private score: OpeningMusic | null = null;
  private music: Soundtrack | null = null;
  private pickupStreak = 0;
  private lastPickup = 0;
  /** Pitch of the blow being played (see `struck`). */
  private pitch = 1;

  get ready(): boolean {
    return this.ctx !== null && this.ctx.state === 'running';
  }

  /** Must be called from a user gesture (browser autoplay policy). Safe to call repeatedly. */
  unlock(): void {
    if (!this.ctx) {
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return;
      this.ctx = new Ctor();
      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.value = -14;
      comp.ratio.value = 4;
      comp.attack.value = 0.004;
      comp.release.value = 0.18;
      this.master = this.ctx.createGain();
      this.musicBus = this.ctx.createGain();
      this.sfxOut = this.ctx.createGain();
      this.output = this.ctx.createGain();
      this.uiBus = this.ctx.createGain();
      this.ambienceBus = this.ctx.createGain();
      this.musicDip = this.ctx.createGain();
      this.musicBus.connect(this.musicDip).connect(this.master);
      for (let i = -SIDES; i <= SIDES; i++) {
        const g = this.ctx.createGain(), pan = this.ctx.createStereoPanner();
        pan.pan.value = (i / SIDES) * SIDE_REACH;
        g.connect(pan).connect(this.sfxOut);
        this.sides.push(g);
      }
      this.sfxOut.connect(this.master);
      this.uiBus.connect(this.master);
      this.ambienceBus.connect(this.master);
      // Everything a little louder, and a ceiling nothing goes through: a crowd of blasts bends instead of cracking.
      const lift = this.ctx.createGain(), ceiling = this.ctx.createWaveShaper();
      lift.gain.value = MAKE_UP;
      ceiling.curve = CEILING;
      ceiling.oversample = '4x';
      this.master.connect(comp).connect(lift).connect(ceiling).connect(this.output).connect(this.ctx.destination);
      this.setMono(this.mono);
      const len = this.ctx.sampleRate;
      this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = this.noise.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      this.applyVolumes(this.volumes);
      const bank = new InstrumentBank(this.ctx);
      this.music = new Soundtrack(this.ctx, this.musicBus, bank);
      this.ambience = new AmbiencePlayer(this.ctx, this.ambienceBus);
      this.ambience.set(this.place);
      this.score = new OpeningMusic(this.ctx, this.musicBus, bank);
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
  }

  private get sfxBus(): GainNode {
    return this.sides[this.side + SIDES];
  }

  /** Where the next sounds of the world come from: −1 the left edge of the picture, 0 the middle, 1 the right edge. */
  from(side: number): void {
    this.side = Math.round(Math.max(-1, Math.min(1, side)) * SIDES);
  }

  /** One sound for both ears, for those who hear with one. */
  setMono(on: boolean): void {
    this.mono = on;
    if (!this.ctx) return;
    this.output.channelCountMode = on ? 'explicit' : 'max';
    this.output.channelCount = on ? 1 : 2;
  }

  /** Something that happens in the world (data in moments.ts); `x` is what each one says it is. */
  moment(id: MomentId, x = 0): void {
    const m = MOMENTS[id];
    if (this.allow(`moment:${id}`, m.voices, m.gap, m.seconds)) m.play(this.voicesOfSpells, x);
  }

  /** Everything stops where it is, or goes on from there. */
  hold(on: boolean): void {
    if (this.ctx) void (on ? this.ctx.suspend() : this.ctx.resume());
  }

  applyVolumes(v: AudioVolumes): void {
    this.volumes = { ...v };
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(v.master, t, 0.05);
    this.musicBus.gain.setTargetAtTime(v.music * 0.55, t, 0.05);
    this.sfxOut.gain.setTargetAtTime(v.sfx * SFX_OVER * 0.9, t, 0.05);
    this.uiBus.gain.setTargetAtTime(v.ui * 0.8, t, 0.05);
    this.ambienceBus.gain.setTargetAtTime(v.ambience * 0.8, t, 0.05);
  }

  /** The place the player is in (a biome id), or null for none. Remembered until there is sound. */
  setPlace(place: string | null): void {
    this.place = place;
    this.ambience?.set(place);
  }

  /** The opening's own music (data/openingScore.ts): made ready, played beat by beat, taken away at once. */
  loadOpening(): Promise<void> {
    return this.score?.load() ?? Promise.resolve();
  }

  openingMusic(beat: string, from = 0): void {
    if (this.ready) this.score?.play(beat, from);
  }

  stopOpening(): void {
    this.score?.stop();
  }

  /** The opening's cloth: the needle through it, letter by letter, and the folds that close and open. */
  openingCloth(what: 'stitch' | 'close' | 'open', delay = 0): void {
    if (!this.ready) return;
    const bus = this.sfxBus;
    if (what === 'stitch') {
      this.hiss(bus, 0.05, { gain: 0.05, freq: 3400, endFreq: 1800, q: 1.4, delay });
      this.tone(bus, 2400, 0.05, { wave: 'triangle', gain: 0.012, endFreq: 1500, delay });
      return;
    }
    const closing = what === 'close';
    this.hiss(bus, closing ? 0.7 : 1.1, { gain: 0.13, freq: closing ? 1500 : 300, endFreq: closing ? 240 : 1700, q: 0.6, attack: closing ? 0.25 : 0.14, delay });
    this.tone(bus, closing ? 74 : 52, 0.6, { wave: 'sine', gain: closing ? 0.16 : 0.09, endFreq: 38, attack: 0.03, delay: delay + (closing ? 0.42 : 0) });
  }

  /** The music falls almost silent for `seconds`, then comes back with the blow. */
  hushMusic(seconds: number): void {
    if (!this.ctx) return;
    const g = this.musicBus.gain, t = this.ctx.currentTime, full = this.volumes.music * 0.55;
    g.cancelScheduledValues(t);
    g.setTargetAtTime(full * 0.06, t, 0.22);
    g.setTargetAtTime(full, t + seconds, 0.12);
  }

  /** The music stands 3 dB back for `seconds`: a boss says what comes next. */
  private duck(seconds: number): void {
    const g = this.musicDip.gain, t = this.ctx!.currentTime;
    g.cancelScheduledValues(t);
    g.setTargetAtTime(DUCK, t, 0.04);
    g.setTargetAtTime(1, t + seconds, 0.3);
  }

  setMusic(cue: MusicCue): void {
    this.music?.set(cue);
    this.ambience?.underFight(cue.state === 'combat' || cue.state === 'boss');
  }

  /** What the soundtrack plays now (debug handle and browser tests). */
  playing(): ReturnType<Soundtrack['playing']> {
    return this.music?.playing() ?? null;
  }

  silenceMusic(): void {
    this.music?.set({ world: '', root: 0, bpm: 0, state: 'silent' });
  }

  /** The quiet reading of the codex, in the music of the chapter's world; null gives the room its own back. */
  readingMusic(at: Omit<MusicCue, 'state'> | null): void {
    this.music?.read(at);
  }

  /** The codex (Chronicles spec §2): leather, parchment and a low chord. Noise and sine only, on the interface volume. */
  book(cue: BookCue): void {
    if (!this.allow(`book-${cue}`, 2, 0.08, 0.6)) return;
    const bus = this.uiBus;
    const paper = (delay: number, gain: number) => {
      this.hiss(bus, 0.34, { gain, freq: 900, endFreq: 5200, q: 0.7, attack: 0.09, delay });
      this.hiss(bus, 0.09, { gain: gain * 0.8, freq: 2600, endFreq: 900, q: 0.8, delay: delay + 0.36 });
    };
    switch (cue) {
      case 'rise':
        this.hiss(bus, 0.9, { gain: 0.05, type: 'lowpass', freq: 240, endFreq: 900, attack: 0.4 });
        for (const [i, n] of [0, 7, 12].entries()) this.tone(bus, 147 * Math.pow(2, n / 12), 1.5, { wave: 'sine', gain: 0.05, attack: 0.25, delay: i * 0.09 });
        break;
      case 'open':
        this.tone(bus, 120, 0.16, { wave: 'triangle', gain: 0.12, endFreq: 60, filter: 500 });
        this.tone(bus, 2100, 0.07, { wave: 'triangle', gain: 0.025 });
        paper(0.12, 0.1);
        break;
      case 'turn': paper(0, 0.12); break;
      case 'reveal':
        paper(0, 0.1);
        this.tone(bus, 55, 1.6, { wave: 'sine', gain: 0.17, attack: 0.05, endFreq: 41, delay: 0.24 });
        for (const [i, n] of [0, 3, 7, 14].entries()) this.tone(bus, 147 * Math.pow(2, n / 12), 1.5, { wave: 'triangle', gain: 0.045, attack: 0.18, filter: 1600, delay: 0.24 + i * 0.07 });
        break;
      case 'close':
        this.hiss(bus, 0.16, { gain: 0.07, freq: 1600, endFreq: 500 });
        this.tone(bus, 98, 0.24, { wave: 'triangle', gain: 0.15, endFreq: 48, filter: 420, delay: 0.1 });
        break;
      case 'passage':
        this.hiss(bus, 1.5, { gain: 0.09, freq: 260, endFreq: 1900, q: 0.6, attack: 0.7 });
        for (const [i, n] of [0, 7, 12, 19].entries()) this.tone(bus, 110 * Math.pow(2, n / 12), 1.9, { wave: 'sine', gain: 0.05, attack: 0.5, delay: i * 0.1 });
        break;
    }
  }

  /** The two voices, on the spells' bus. */
  private readonly voicesOfSpells: Voices = {
    tone: (freq, dur, o) => this.tone(this.sfxBus, freq, dur, o),
    hiss: (dur, o) => this.hiss(this.sfxBus, dur, o),
  };

  /** Voice limiting: max concurrent instances and minimum spacing per sound key. */
  private allow(key: string, maxVoices: number, minGap: number, duration: number): boolean {
    if (!this.ready) return false;
    const now = this.ctx!.currentTime;
    const last = this.lastPlay.get(key) ?? -Infinity;
    if (now - last < minGap) return false;
    const list = (this.voices.get(key) ?? []).filter((v) => v.until > now);
    if (list.length >= maxVoices) { this.voices.set(key, list); return false; }
    list.push({ until: now + duration });
    this.voices.set(key, list);
    this.lastPlay.set(key, now);
    return true;
  }

  /** Things struck by hand or weight land a little higher or lower each time, all their parts together. */
  private struck(play: () => void): void {
    this.pitch = 0.955 + Math.random() * 0.09;
    play();
    this.pitch = 1;
  }

  // Every synth voice goes through tone() or hiss(): before unlock() (no user gesture yet, e.g. a
  // gamepad-only player) there is no AudioContext and sounds are silent no-ops instead of crashing.
  private tone(bus: GainNode, freq: number, dur: number, opts: { wave?: OscillatorType; gain?: number; endFreq?: number; attack?: number; filter?: number; delay?: number; detune?: number } = {}): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime + (opts.delay ?? 0);
    const osc = ctx.createOscillator();
    osc.type = opts.wave ?? 'sine';
    osc.frequency.setValueAtTime(freq * this.pitch, t);
    if (opts.endFreq) osc.frequency.exponentialRampToValueAtTime(Math.max(20, opts.endFreq * this.pitch), t + dur);
    if (opts.detune) osc.detune.value = opts.detune;
    const g = ctx.createGain();
    const peak = opts.gain ?? 0.2;
    const atk = opts.attack ?? 0.005;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + atk);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    let node: AudioNode = osc;
    if (opts.filter) {
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = opts.filter;
      osc.connect(f);
      node = f;
    }
    node.connect(g).connect(bus);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  private hiss(bus: GainNode, dur: number, opts: { gain?: number; type?: BiquadFilterType; freq?: number; endFreq?: number; q?: number; delay?: number; attack?: number } = {}): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime + (opts.delay ?? 0);
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.playbackRate.value = 0.8 + Math.random() * 0.4;
    const f = ctx.createBiquadFilter();
    f.type = opts.type ?? 'bandpass';
    f.frequency.setValueAtTime(opts.freq ?? 1500, t);
    if (opts.endFreq) f.frequency.exponentialRampToValueAtTime(opts.endFreq, t + dur);
    f.Q.value = opts.q ?? 1;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(opts.gain ?? 0.2, t + (opts.attack ?? 0.004));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(bus);
    src.start(t, Math.random() * 0.5);
    src.stop(t + dur + 0.02);
  }

  // ------------------------------------------------------------------ gameplay SFX
  cast(kinds: DeliveryKind[], elements: ElementId[]): void {
    if (!this.allow('cast', 4, 0.045, 0.2)) return;
    const el = elements.length ? ELEMENT_TINT[elements[elements.length - 1]] : null;
    const kind = kinds[0] ?? 'projectile';
    const base = el?.freq ?? 520;
    const pitch = 0.94 + Math.random() * 0.12;
    const bus = this.sfxBus;
    switch (kind) {
      case 'beam':
        this.tone(bus, base * pitch, 0.22, { wave: 'sawtooth', gain: 0.07, endFreq: base * 1.5, filter: 3200 });
        this.tone(bus, base * 2 * pitch, 0.18, { wave: 'sine', gain: 0.05 });
        break;
      case 'explosion':
      case 'trap':
        this.tone(bus, base * 0.5 * pitch, 0.16, { wave: 'triangle', gain: 0.1, endFreq: base * 0.25 });
        break;
      case 'chain':
        this.hiss(bus, 0.14, { gain: 0.12, type: 'highpass', freq: 3000 });
        this.tone(bus, base * pitch, 0.12, { wave: 'square', gain: 0.04, endFreq: base * 0.6, filter: 4000 });
        break;
      case 'summon':
      case 'orbital':
        for (let i = 0; i < 3; i++) this.tone(bus, base * (1 + i * 0.5) * pitch, 0.25, { wave: 'sine', gain: 0.05, delay: i * 0.04 });
        break;
      case 'area':
        this.hiss(bus, 0.3, { gain: 0.08, type: 'lowpass', freq: 900 });
        this.tone(bus, base * 0.5 * pitch, 0.3, { wave: 'sine', gain: 0.07 });
        break;
      default:
        this.tone(bus, base * 1.6 * pitch, 0.1, { wave: el?.wave ?? 'triangle', gain: 0.08, endFreq: base * 0.7, filter: el?.filter ?? 5000 });
    }
    if (el && el.noise > 0.2) this.hiss(bus, 0.09, { gain: 0.05 * el.noise, freq: el.filter, q: 0.7 });
  }

  hit(crit: boolean, element: ElementId | null, toPlayer: boolean): void {
    if (toPlayer) {
      if (!this.allow('hurt', 1, 0.12, 0.3)) return;
      this.tone(this.sfxBus, 160, 0.28, { wave: 'sawtooth', gain: 0.18, endFreq: 60, filter: 900 });
      this.hiss(this.sfxBus, 0.18, { gain: 0.16, type: 'lowpass', freq: 1200 });
      return;
    }
    if (!this.allow('hit', 5, 0.028, 0.1)) return;
    const el = element ? ELEMENT_TINT[element] : null;
    this.hiss(this.sfxBus, 0.06, { gain: 0.09, freq: (el?.filter ?? 2400) * (0.8 + Math.random() * 0.4), q: 1.5 });
    this.tone(this.sfxBus, 180 + Math.random() * 40, 0.07, { wave: 'sine', gain: 0.08, endFreq: 90 });
    if (crit && this.allow('crit', 2, 0.06, 0.2)) this.tone(this.sfxBus, 1760, 0.16, { wave: 'triangle', gain: 0.07, endFreq: 2400 });
  }

  /**
   * A blast. The player's are built in layers from what the element is made of (`blastSounds.ts`); foes' and small splashes
   * keep the plain boom.
   */
  /** A blast of the player's magic or of an object, in the sound of its element. Small splashes keep to a short thump. */
  explosion(radius: number, element: ElementId | null = null): void {
    if (!this.allow('boom', 3, 0.05, 0.5)) return;
    const big = Math.min(1, radius / 3);
    if (radius >= BLAST.minRadius) { BLAST_SOUNDS[element ?? 'raw'](this.voicesOfSpells, big); return; }
    this.hiss(this.sfxBus, 0.35, { gain: 0.16 + big * 0.12, type: 'lowpass', freq: 1600, endFreq: 200 });
    this.tone(this.sfxBus, 110, 0.3, { wave: 'sine', gain: 0.22, endFreq: 38 });
  }

  /** An enemy's blow in its own matter: a swipe, a shot let go, or what hits the floor (`radius` m). */
  threat(what: 'swing' | 'loose' | 'burst', matter: Matter, radius = 2): void {
    if (!this.allow(`threat:${what}`, what === 'burst' ? 3 : 2, 0.07, 0.4)) return;
    const s = THREAT_SOUNDS[matter];
    if (what === 'burst') s.burst(this.voicesOfSpells, Math.min(1, radius / 3));
    else s[what](this.voicesOfSpells);
  }

  /** A boss gathers itself for `seconds` before a blow: its own voice, over the danger beep every enemy shares. */
  bossWarns(id: string, kind: AttackKind, seconds: number): void {
    const warn = BOSS_VOICES[id]?.warn[kind];
    if (warn && this.allow(`bossvoice:${kind}`, 2, 0.2, seconds)) { warn(this.voicesOfSpells, seconds); this.duck(seconds); }
  }

  /** A common enemy draws back: who it is, over the danger beep. */
  creatureWarns(id: string, kind: AttackKind, seconds: number): void {
    const warn = CREATURE_VOICES[id]?.warn[kind];
    if (warn && this.allow(`creature:${id}`, 2, 0.12, seconds)) warn(this.voicesOfSpells, seconds);
  }

  /** A common enemy is hurt: one cry at a time, so that a storm of hits is not a zoo. */
  creatureHurt(id: string): void {
    if (CREATURE_VOICES[id] && this.allow('creatureHurt', 1, 0.28, 0.3)) CREATURE_VOICES[id].hurt(this.voicesOfSpells);
  }

  /** Lady Hemora's steel and her rain (`seconds`: until it is asked for again). */
  hemora(what: 'parry' | 'rain', seconds = 0): void {
    if (!this.allow(`hemora:${what}`, 2, 0.1, Math.max(0.4, seconds))) return;
    if (what === 'parry') hemoraParry(this.voicesOfSpells); else hemoraRain(this.voicesOfSpells, seconds);
  }

  /** A step of a boss's special attack: how many are left. */
  bossCounts(id: string, left: number): void {
    if (this.allow('bosscount', 2, 0.1, 0.6)) BOSS_VOICES[id]?.count?.(this.voicesOfSpells, left);
  }

  /** A beam that turns for `seconds`. */
  threatBeam(matter: Matter, seconds: number): void {
    if (this.allow('threat:beam', 2, 0.2, seconds)) THREAT_BEAMS[matter]?.(this.voicesOfSpells, seconds);
  }

  /** The next blast gathering while the Loom rewinds: a low breath that rises and ends as it is ready. */
  gather(duration: number, element: ElementId | null): void {
    if (duration < 0.25 || !this.allow('gather', 1, 0.2, duration)) return;
    const [from, to] = GATHER[element ?? 'raw'];
    this.hiss(this.sfxBus, duration, { gain: 0.028, type: 'bandpass', freq: from, endFreq: to, q: 1.4, attack: duration * 0.8 });
  }

  reaction(id: string): void {
    if (!this.allow('reaction', 2, 0.1, 0.6)) return;
    let h = 0;
    for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
    const root = 220 * Math.pow(2, (h % 7) / 12);
    for (const [i, r] of [1, 1.26, 1.5, 2].entries()) this.tone(this.sfxBus, root * r, 0.5, { wave: 'triangle', gain: 0.06, delay: i * 0.025, filter: 4000 });
    this.hiss(this.sfxBus, 0.4, { gain: 0.1, type: 'bandpass', freq: 800, endFreq: 4000, attack: 0.1 });
  }

  /** The three sigils with a rule of their own (LOOM_2 §7): a rune comes down, a spark lets go, a lash draws tight. */
  sigilRule(kind: 'fall' | 'leap' | 'gather', duration = 0): void {
    if (!this.allow(`rule-${kind}`, kind === 'leap' ? 3 : 2, 0.05, 0.4)) return;
    const b = this.sfxBus;
    if (kind === 'fall') {
      this.tone(b, 880, duration, { wave: 'sine', gain: 0.035, endFreq: 165, attack: duration * 0.4 });
      this.hiss(b, duration, { gain: 0.05, type: 'bandpass', freq: 2600, endFreq: 420, q: 1.2, attack: duration * 0.7 });
    } else if (kind === 'leap') {
      this.tone(b, 1175, 0.08, { wave: 'triangle', gain: 0.03, endFreq: 1760 });
      this.hiss(b, 0.05, { gain: 0.04, type: 'highpass', freq: 3800 });
    } else {
      this.tone(b, 196, 0.22, { wave: 'triangle', gain: 0.07, endFreq: 294, attack: 0.05 });
      for (const d of [0, 0.045, 0.09]) this.hiss(b, 0.05, { gain: 0.06, type: 'bandpass', freq: 900 + d * 9000, q: 6, delay: d });
    }
  }

  /** A synergy did something (LOOM_2 §3): short, and quieter than a reaction. */
  synergy(id: string): void {
    if (!this.allow(id, 1, 0.12, 0.3)) return;
    switch (id) {
      case 'syn.briar_conduit': // wood cracking over a spark
        this.hiss(this.sfxBus, 0.07, { gain: 0.14, type: 'bandpass', freq: 900, q: 5 });
        this.hiss(this.sfxBus, 0.05, { gain: 0.1, type: 'bandpass', freq: 1500, q: 6, delay: 0.06 });
        this.tone(this.sfxBus, 1500, 0.09, { wave: 'square', gain: 0.025, endFreq: 600 });
        break;
      case 'syn.gilded_blight':
        for (const [i, n] of [0, 7].entries()) this.tone(this.sfxBus, 1175 * Math.pow(2, n / 12), 0.3, { wave: 'sine', gain: 0.045, delay: i * 0.07 });
        break;
      case 'syn.nightfall_anchor': // everything drops away
        this.tone(this.sfxBus, 190, 0.4, { wave: 'sine', gain: 0.13, endFreq: 42 });
        this.hiss(this.sfxBus, 0.3, { gain: 0.08, type: 'lowpass', freq: 1400, endFreq: 120 });
        break;
      case 'syn.winter_briar': // glass under strain
        for (const [i, f] of [2350, 2780, 2090].entries()) this.tone(this.sfxBus, f, 0.12, { wave: 'triangle', gain: 0.03, delay: i * 0.045, endFreq: f * 1.06 });
        this.hiss(this.sfxBus, 0.16, { gain: 0.05, type: 'highpass', freq: 5200 });
        break;
      case 'syn.debt_current': // one heartbeat
        this.tone(this.sfxBus, 74, 0.12, { wave: 'sine', gain: 0.16, endFreq: 50 });
        this.tone(this.sfxBus, 66, 0.16, { wave: 'sine', gain: 0.12, endFreq: 44, delay: 0.13 });
        break;
      case 'syn.ashen_mirror':
        this.hiss(this.sfxBus, 0.7, { gain: 0.07, type: 'highpass', freq: 3200, endFreq: 1800, attack: 0.05 });
        break;
      case 'syn.silent_command':
        this.tone(this.sfxBus, 988, 0.35, { wave: 'sine', gain: 0.035 });
        break;
      default:
        break;
    }
  }

  kill(elite: boolean, boss: boolean, id = ''): void {
    if (boss) {
      // A boss pair falls on the same tick: one death knell, not two stacked.
      if (!this.allow('bossKill', 1, 0.5, 2.2)) return;
      BOSS_VOICES[id]?.fall(this.voicesOfSpells);
      this.hiss(this.sfxBus, 2.2, { gain: 0.25, type: 'lowpass', freq: 2000, endFreq: 80 });
      for (let i = 0; i < 4; i++) this.tone(this.sfxBus, 55 * (i + 1), 2, { wave: 'sawtooth', gain: 0.06, filter: 600, delay: i * 0.05 });
      return;
    }
    if (CREATURE_VOICES[id] && this.allow('creatureFall', 2, 0.08, 0.5)) CREATURE_VOICES[id].fall(this.voicesOfSpells);
    if (!this.allow('kill', 3, 0.04, 0.25)) return;
    this.tone(this.sfxBus, elite ? 330 : 520 + Math.random() * 80, elite ? 0.4 : 0.18, { wave: 'triangle', gain: elite ? 0.12 : 0.08, endFreq: elite ? 110 : 260 });
    this.hiss(this.sfxBus, 0.12, { gain: 0.07, freq: 3000, q: 2 });
  }

  dash(): void {
    if (!this.allow('dash', 2, 0.05, 0.25)) return;
    this.hiss(this.sfxBus, 0.22, { gain: 0.12, type: 'bandpass', freq: 600, endFreq: 3200, q: 2 });
  }

  /** One blow through the air, in the voice of what the hero holds (null: loose thread). Longer and lower when it ends a sequence or was gathered. */
  swing(e: { weapon: WeaponClass | null; heavy: boolean; ender: boolean; strong: boolean; step: number }): void {
    if (!this.allow('swing', 3, 0.04, 0.2)) return;
    const b = this.sfxBus, n = (0.95 + Math.random() * 0.1) * (1 + 0.06 * e.step), big = e.heavy ? 1.5 : e.ender ? 1.25 : 1, g = e.heavy ? 1.3 : e.ender ? 1.15 : 1;
    switch (e.weapon) {
      case null:
        this.hiss(b, 0.14, { gain: 0.1, type: 'bandpass', freq: 2200, endFreq: 700, q: 3 });
        break;
      case 'sword': // A broad blade through air.
        this.hiss(b, 0.18 * big, { gain: 0.11 * g, type: 'bandpass', freq: (1600 * n) / big, endFreq: 420, q: 1.8 });
        if (e.heavy) this.hiss(b, 0.3, { gain: 0.07, type: 'bandpass', freq: 700, endFreq: 1500, q: 2.2, delay: 0.04 });
        break;
      case 'dagger': // Short snips; a rush is one breath.
        if (e.heavy) this.hiss(b, 0.2, { gain: 0.1, type: 'highpass', freq: 1800, endFreq: 4200 });
        else for (const d of e.ender ? [0, 0.06] : [0]) this.hiss(b, 0.055, { gain: 0.08, type: 'highpass', freq: 3600 * n, endFreq: 2200, delay: d });
        break;
      case 'axe': // Heavy wood and iron: the air is shoved, not cut.
        this.hiss(b, 0.26 * big, { gain: 0.14 * g, type: 'lowpass', freq: 1100 * n, endFreq: 160 });
        this.tone(b, 96 * n, 0.2 * big, { wave: 'triangle', gain: 0.06, endFreq: 52 });
        if (e.ender) { this.tone(b, 62, 0.34 * big, { wave: 'sine', gain: 0.2 * g, endFreq: 30, delay: 0.05 }); this.hiss(b, 0.3 * big, { gain: 0.12, type: 'lowpass', freq: 620, endFreq: 90, delay: 0.05 }); }
        break;
      case 'staff': // A bolt leaves with a hum; the pulse pushes.
        if (e.ender && !e.heavy) this.hiss(b, 0.26, { gain: 0.12, type: 'lowpass', freq: 900, endFreq: 180 });
        this.tone(b, (e.heavy ? 147 : 262) * n, 0.22 * big, { wave: 'sine', gain: 0.08 * g, endFreq: (e.heavy ? 98 : 196) * n });
        break;
      case 'grimoire': // Pen on paper; a page thrown open to be read.
        for (const [k, d] of (e.ender ? [0, 0.035, 0.07, 0.11] : [0, 0.04]).entries()) this.hiss(b, 0.05, { gain: 0.06, type: 'bandpass', freq: 2600 + k * 500, q: 1.4, delay: d });
        this.tone(b, (e.heavy ? 392 : 587) * n, 0.16 * big, { wave: 'sine', gain: 0.035 * g, endFreq: 440 });
        break;
      case 'spear': // A thrust: rises, and stops short.
        this.hiss(b, 0.11 * big, { gain: 0.11 * g, type: 'bandpass', freq: 700, endFreq: 2900 * n, q: 2.4 });
        break;
    }
    if (e.strong) this.tone(b, 880, 0.22, { wave: 'sine', gain: 0.04, endFreq: 1320 });
  }

  /** A weapon meets a foe. */
  weaponHit(weapon: WeaponClass | null, heavy: boolean): void {
    if (!this.allow('weaponHit', 3, 0.035, 0.2)) return;
    const b = this.sfxBus, n = 0.94 + Math.random() * 0.12, g = heavy ? 1.35 : 1;
    switch (weapon) {
      case null:
        this.tone(b, 140, 0.12, { wave: 'square', gain: 0.07, endFreq: 70, filter: 800 });
        break;
      case 'sword': // Steel answers.
        this.tone(b, 170 * n, 0.14, { wave: 'triangle', gain: 0.12 * g, endFreq: 74 });
        this.tone(b, 1240 * n, 0.16, { wave: 'triangle', gain: 0.03, endFreq: 1100 });
        break;
      case 'dagger':
        this.tone(b, 330 * n, 0.06, { wave: 'triangle', gain: 0.08 * g, endFreq: 150 });
        break;
      case 'axe': // It goes in, and something gives.
        this.tone(b, 88 * n, 0.24, { wave: 'triangle', gain: 0.2 * g, endFreq: 38 });
        this.hiss(b, 0.09, { gain: 0.12 * g, type: 'lowpass', freq: 1900, endFreq: 300 });
        break;
      case 'staff':
        this.tone(b, 120 * n, 0.14, { wave: 'triangle', gain: 0.1 * g, endFreq: 55 });
        break;
      case 'grimoire':
        this.tone(b, 587 * n, 0.2, { wave: 'sine', gain: 0.05 * g, endFreq: 440 });
        break;
      case 'spear':
        this.tone(b, 240 * n, 0.09, { wave: 'square', gain: 0.06 * g, endFreq: 92, filter: 1100 });
        this.hiss(b, 0.05, { gain: 0.06, type: 'highpass', freq: 2400, delay: 0.02 });
        break;
    }
  }

  /** What a weapon let go bursts: runes read aloud, a circle, an orb, the ground answering a second time. */
  blowBurst(kind: 'read' | 'written' | 'circle' | 'orb' | 'wave'): void {
    if (!this.allow('blowBurst', 3, 0.05, 0.4)) return;
    const b = this.sfxBus;
    if (kind === 'written') { this.hiss(b, 0.3, { gain: 0.05, type: 'bandpass', freq: 1900, endFreq: 3100, q: 3 }); this.tone(b, 294, 0.42, { wave: 'sine', gain: 0.05, endFreq: 440 }); return; }
    if (kind === 'wave') { this.tone(b, 54, 0.5, { wave: 'sine', gain: 0.24, endFreq: 26 }); this.hiss(b, 0.42, { gain: 0.13, type: 'lowpass', freq: 520, endFreq: 70 }); return; }
    const high = kind === 'read';
    this.tone(b, high ? 660 : 392, 0.22, { wave: 'triangle', gain: 0.06, endFreq: high ? 330 : 110 });
    this.hiss(b, high ? 0.14 : 0.28, { gain: 0.1, type: 'lowpass', freq: high ? 2600 : 1500, endFreq: 240 });
  }

  /** A piece put on or taken along: a buckle or a clasp, then its rarity (`worn` false: only cloth, into the pack). */
  gear(rarityIndex: number, worn: boolean): void {
    if (!this.allow('gear', 1, 0.08, 0.4)) return;
    this.hiss(this.uiBus, 0.14, { gain: 0.06, type: 'bandpass', freq: 900, endFreq: 500, q: 1.2 });
    if (!worn) return;
    this.tone(this.uiBus, 1480, 0.05, { wave: 'square', gain: 0.03, filter: 3000, delay: 0.09 });
    this.tone(this.uiBus, 220, 0.16, { wave: 'triangle', gain: 0.09, endFreq: 165, delay: 0.1 });
    if (rarityIndex >= 2) this.tone(this.uiBus, 440 * Math.pow(2, [0, 0, 7, 11, 14][rarityIndex] / 12), 0.6, { wave: 'sine', gain: 0.035, attack: 0.04, delay: 0.16 });
  }

  /** A weapon's or a piece's own rule acts: quiet cues, below spells and warnings. */
  gearMoment(kind: GearEventKind): void {
    if (!this.allow(`gear-${kind}`, 1, 0.12, 0.4)) return;
    const b = this.sfxBus;
    switch (kind) {
      case 'readied': this.tone(b, 1047, 0.12, { wave: 'triangle', gain: 0.03, endFreq: 1175 }); break;
      case 'gathered': this.tone(b, 196, 0.14, { wave: 'triangle', gain: 0.06, endFreq: 294 }); this.tone(b, 784, 0.1, { wave: 'sine', gain: 0.022, delay: 0.03 }); break;
      case 'focused': this.tone(b, 392, 0.3, { wave: 'sine', gain: 0.045, endFreq: 588, attack: 0.05 }); break;
      case 'cut': this.hiss(b, 0.1, { gain: 0.1, type: 'highpass', freq: 3000, endFreq: 1200 }); this.tone(b, 110, 0.2, { wave: 'triangle', gain: 0.1, endFreq: 60 }); break;
      case 'pinned': this.tone(b, 130, 0.14, { wave: 'square', gain: 0.06, filter: 600, endFreq: 82 }); break;
      case 'released': this.tone(b, 70, 0.5, { wave: 'sawtooth', gain: 0.12, filter: 420, endFreq: 38 }); this.hiss(b, 0.35, { gain: 0.12, type: 'lowpass', freq: 1400, endFreq: 160 }); break;
      case 'riftOpen': this.tone(b, 98, 0.45, { wave: 'sine', gain: 0.1, endFreq: 46 }); break;
      case 'riftClose': this.tone(b, 52, 0.35, { wave: 'sine', gain: 0.15, endFreq: 33 }); this.hiss(b, 0.16, { gain: 0.08, type: 'lowpass', freq: 700 }); break;
      case 'voidCast': this.tone(b, 82, 0.5, { wave: 'sine', gain: 0.12, endFreq: 41 }); this.tone(b, 311, 0.4, { wave: 'sine', gain: 0.03, endFreq: 208 }); break;
      case 'storm': this.hiss(b, 0.12, { gain: 0.11, type: 'highpass', freq: 4200, endFreq: 1600 }); this.tone(b, 62, 0.3, { wave: 'triangle', gain: 0.1, endFreq: 40, delay: 0.05 }); break;
      case 'lastBreath': for (const [i, f] of [294, 440, 587].entries()) this.tone(b, f, 0.8, { wave: 'sine', gain: 0.06, attack: 0.05, delay: i * 0.07 }); break;
      case 'tide': this.hiss(b, 0.5, { gain: 0.08, type: 'lowpass', freq: 400, endFreq: 1500, attack: 0.12 }); this.tone(b, 523, 0.35, { wave: 'sine', gain: 0.04, endFreq: 659 }); break;
      case 'converged': this.tone(b, 659, 0.16, { wave: 'sine', gain: 0.03 }); this.tone(b, 988, 0.2, { wave: 'sine', gain: 0.022, delay: 0.05 }); break;
      case 'reactionMana': this.tone(b, 880, 0.18, { wave: 'sine', gain: 0.03, endFreq: 1175 }); break;
    }
  }

  /** A relic's deed: one short figure each, below spells and warnings. */
  deed(kind: DeedEventKind): void {
    if (!this.allow(`deed-${kind}`, 1, 0.1, 0.4)) return;
    const b = this.sfxBus;
    switch (kind) {
      case 'dashRoot': for (const [i, f] of [420, 610, 350].entries()) this.hiss(b, 0.06, { gain: 0.08, type: 'bandpass', freq: f, q: 6, delay: i * 0.035 }); break; // vines drawn tight
      case 'bell': for (const [r, g] of [[1, 0.075], [2.4, 0.035], [3.9, 0.015]]) this.tone(b, 330 * r, 0.9 / Math.sqrt(r), { wave: 'sine', gain: g }); break;
      case 'star': this.tone(b, 1568, 0.34, { wave: 'sine', gain: 0.035, endFreq: 392 }); break;
      case 'starLands': this.tone(b, 120, 0.3, { wave: 'triangle', gain: 0.14, endFreq: 48 }); this.tone(b, 988, 0.35, { wave: 'triangle', gain: 0.03 }); break; // the hammer, and its ring
      case 'unmake': this.tone(b, 1318, 0.12, { wave: 'sine', gain: 0.035, endFreq: 659 }); break;
      case 'grail': this.hiss(b, 0.35, { gain: 0.11, type: 'lowpass', freq: 900, endFreq: 180 }); this.tone(b, 98, 0.35, { wave: 'sine', gain: 0.13, endFreq: 55 }); break;
      case 'grailFull': for (const [i, f] of [330, 415, 494].entries()) this.tone(b, f, 0.5, { wave: 'sine', gain: 0.03, attack: 0.05, delay: i * 0.05 }); break;
      case 'contagion': for (const [i, f] of [784, 932, 1109].entries()) this.tone(b, f, 0.1, { wave: 'triangle', gain: 0.025, delay: i * 0.03 }); break;
      case 'undertow': this.tone(b, 62, 0.4, { wave: 'sine', gain: 0.12, endFreq: 110, attack: 0.12 }); this.hiss(b, 0.3, { gain: 0.05, type: 'lowpass', freq: 200, endFreq: 900, attack: 0.15 }); break;
      case 'dashEcho': for (const d of [0, 0.12, 0.24]) this.tone(b, 740, 0.16, { wave: 'sine', gain: 0.04 - d * 0.1, delay: d }); break;
      case 'emberTrail': this.hiss(b, 0.45, { gain: 0.08, type: 'bandpass', freq: 700, endFreq: 2200, q: 0.8, attack: 0.04 }); break;
      case 'shatter': for (const [i, f] of [2637, 3136, 2093].entries()) this.tone(b, f, 0.09, { wave: 'triangle', gain: 0.03, delay: i * 0.02 }); this.hiss(b, 0.12, { gain: 0.08, type: 'highpass', freq: 4500 }); break;
      case 'recoil': this.tone(b, 82, 0.13, { wave: 'sine', gain: 0.17, endFreq: 52 }); this.tone(b, 74, 0.18, { wave: 'sine', gain: 0.12, endFreq: 46, delay: 0.12 }); break;
      case 'critDash': this.tone(b, 587, 0.1, { wave: 'triangle', gain: 0.04, endFreq: 880 }); break;
    }
  }

  pickup(kind: PickupKind, amount = 1): void {
    if (!this.allow(`pickup-${kind}`, 3, 0.035, 0.2)) return;
    const now = this.ctx!.currentTime;
    this.pickupStreak = now - this.lastPickup < 0.5 ? Math.min(12, this.pickupStreak + 1) : 0;
    this.lastPickup = now;
    if (kind === 'gold') {
      const f = 1320 * Math.pow(2, this.pickupStreak / 24);
      this.tone(this.uiBus, f, 0.09, { wave: 'sine', gain: 0.06 });
      this.tone(this.uiBus, f * 1.5, 0.12, { wave: 'sine', gain: 0.04, delay: 0.03 });
      // A pile has a weight to it, an octave and a half under the ring.
      if (amount >= 6) this.tone(this.uiBus, f * 0.375, 0.14, { wave: 'triangle', gain: 0.05 });
      return;
    }
    // Heal: a warm major chord that swells. Mana: open fifths, glassy, sliding up. Boon: a longer run that rings.
    const step = 1 + (Math.random() - 0.5) * 0.02;
    if (kind === 'heal') for (const [i, r] of [1, 1.25, 1.5].entries()) this.tone(this.uiBus, 392 * r * step, 0.42, { wave: 'sine', gain: 0.06, attack: 0.04, delay: i * 0.05 });
    else if (kind === 'mana') for (const [i, r] of [1.5, 2.25, 3].entries()) this.tone(this.uiBus, 523 * r * step, 0.2, { wave: 'triangle', gain: 0.035, endFreq: 560 * r, delay: i * 0.035 });
    else for (const [i, r] of [1, 1.2, 1.5, 2, 2.4].entries()) this.tone(this.uiBus, 523 * r, 0.34, { wave: 'sine', gain: 0.055, delay: i * 0.06 });
  }

  /** A destructible object: shaken (`hit`), lit (`fuse`) or broken, voiced by what it is made of. */
  /** `felt`: the share of the blow it took (hits only). */
  prop(material: PropMaterial, cue: 'hit' | 'fuse' | 'break', felt = 1): void {
    const bus = this.sfxBus;
    if (cue === 'hit') {
      if (!this.allow('prop-hit', 2, 0.06, 0.12)) return;
      if (felt < 0.9) this.tone(bus, 118, 0.08, { wave: 'triangle', gain: 0.06, endFreq: 84 });
      else this.hiss(bus, 0.07, { gain: 0.05, type: 'bandpass', freq: material === 'sap' ? 700 : 1500, q: 1.5 });
      if (felt > 1.1) this.hiss(bus, 0.12, { gain: 0.05, type: 'highpass', freq: 3000, endFreq: 1700, delay: 0.02 });
      return;
    }
    if (cue === 'fuse') {
      if (!this.allow('prop-fuse', 2, 0.08, 0.8)) return;
      if (material === 'bronze') {
        // The frame creaks as the bell swings back.
        this.tone(bus, 190, 0.6, { wave: 'sawtooth', gain: 0.045, filter: 700, endFreq: 290, attack: 0.12 });
        this.tone(bus, 311, 0.5, { wave: 'sine', gain: 0.03 });
        return;
      }
      if (material === 'knot') {
        // Cord drawn tight: everything slides down into it.
        this.tone(bus, 330, 0.85, { wave: 'sawtooth', gain: 0.05, filter: 800, endFreq: 70, attack: 0.1 });
        this.hiss(bus, 0.85, { gain: 0.08, type: 'bandpass', freq: 2200, endFreq: 260, q: 2, attack: 0.25 });
        return;
      }
      this.hiss(bus, 0.75, { gain: 0.07, type: 'bandpass', freq: 500, endFreq: 2600, q: 3, attack: 0.1 });
      this.tone(bus, 150, 0.75, { wave: 'triangle', gain: 0.07, endFreq: 420 });
      return;
    }
    if (!this.allow('prop-break', 3, 0.05, 0.4)) return;
    if (material === 'silk') {
      // Threads snapping in a row, then the bundle spilling.
      for (let i = 0; i < 4; i++) this.hiss(bus, 0.04, { gain: 0.08, type: 'bandpass', freq: 2600 - i * 420, q: 2.5, delay: i * 0.028 });
      this.tone(bus, 210, 0.14, { wave: 'triangle', gain: 0.08, endFreq: 95, delay: 0.05 });
    } else if (material === 'sap') {
      this.tone(bus, 300, 0.16, { wave: 'sine', gain: 0.1, endFreq: 120 });
      this.hiss(bus, 0.22, { gain: 0.07, type: 'lowpass', freq: 1400, endFreq: 400 });
      this.tone(bus, 784, 0.35, { wave: 'sine', gain: 0.04, delay: 0.06 });
    } else if (material === 'clay') {
      // Shards on stone: a dull crack, then three scattered clicks.
      this.tone(bus, 260, 0.1, { wave: 'triangle', gain: 0.09, endFreq: 130 });
      for (let i = 0; i < 4; i++) this.hiss(bus, 0.05, { gain: 0.08 - i * 0.012, type: 'bandpass', freq: 3200 + (i % 2) * 900, q: 4, delay: i * 0.045 });
    } else if (material === 'wax') {
      this.hiss(bus, 0.28, { gain: 0.08, type: 'highpass', freq: 1800, endFreq: 3600 });
      this.tone(bus, 180, 0.14, { wave: 'triangle', gain: 0.08, endFreq: 90 });
      this.tone(bus, 659, 0.35, { wave: 'sine', gain: 0.04, delay: 0.06 });
    } else if (material === 'wood') {
      // Boards giving way, then the lid's iron landing.
      for (let i = 0; i < 3; i++) this.hiss(bus, 0.06, { gain: 0.1 - i * 0.02, type: 'bandpass', freq: 900 - i * 180, q: 2, delay: i * 0.05 });
      this.tone(bus, 160, 0.16, { wave: 'triangle', gain: 0.1, endFreq: 70 });
      this.tone(bus, 1180, 0.12, { wave: 'triangle', gain: 0.025, delay: 0.16 });
    } else if (material === 'silver') {
      // A bowl knocked over: a thin ring and its water.
      this.tone(bus, 1396, 0.5, { wave: 'sine', gain: 0.045 });
      this.tone(bus, 2217, 0.35, { wave: 'sine', gain: 0.022, delay: 0.02 });
      this.hiss(bus, 0.3, { gain: 0.07, type: 'bandpass', freq: 1700, endFreq: 600, q: 0.8, delay: 0.04 });
    } else if (material === 'cask') {
      // Hoops snapping under a wet burst.
      this.tone(bus, 740, 0.08, { wave: 'square', gain: 0.03, filter: 1600 });
      this.tone(bus, 95, 0.3, { wave: 'triangle', gain: 0.12, endFreq: 42 });
      this.hiss(bus, 0.35, { gain: 0.11, type: 'lowpass', freq: 1300, endFreq: 220 });
    } else if (material === 'paper') {
      // A desk going over: one knock of wood, then leaves in the air.
      this.tone(bus, 175, 0.12, { wave: 'triangle', gain: 0.09, endFreq: 80 });
      for (let i = 0; i < 5; i++) this.hiss(bus, 0.09, { gain: 0.05 - i * 0.006, type: 'bandpass', freq: 3000 + (i % 3) * 700, endFreq: 1800, q: 1.4, delay: 0.03 + i * 0.05 });
    } else if (material === 'ink') {
      // A glass stopper, then something heavy and bright poured out.
      this.tone(bus, 1760, 0.12, { wave: 'sine', gain: 0.03 });
      this.hiss(bus, 0.26, { gain: 0.07, type: 'lowpass', freq: 1500, endFreq: 420 });
      this.tone(bus, 880, 0.4, { wave: 'sine', gain: 0.04, delay: 0.06, endFreq: 1174 });
    } else if (material === 'crystal') {
      for (const [i, f] of [2637, 2093, 3136, 1568].entries()) this.tone(bus, f, 0.22 - i * 0.02, { wave: 'sine', gain: 0.035, delay: i * 0.022 });
      this.hiss(bus, 0.16, { gain: 0.08, type: 'highpass', freq: 3400 });
    } else if (material === 'thread') {
      // Wood splitting, then a long run of thread leaving the spool.
      this.tone(bus, 200, 0.12, { wave: 'triangle', gain: 0.09, endFreq: 90 });
      for (let i = 0; i < 6; i++) this.hiss(bus, 0.035, { gain: 0.055, type: 'bandpass', freq: 1500 + i * 340, q: 3, delay: 0.04 + i * 0.035 });
    } else if (material === 'star') {
      this.hiss(bus, 0.14, { gain: 0.06, type: 'highpass', freq: 3000 });
      for (const [i, f] of [1046, 1568, 2093].entries()) this.tone(bus, f, 0.45, { wave: 'sine', gain: 0.035, delay: 0.03 + i * 0.05 });
    } else if (material === 'knot') {
      this.tone(bus, 70, 0.4, { wave: 'triangle', gain: 0.14, endFreq: 34 });
      this.hiss(bus, 0.3, { gain: 0.1, type: 'bandpass', freq: 420, endFreq: 2400, q: 1 });
    } else if (material === 'bronze') {
      this.tone(bus, 120, 0.2, { wave: 'square', gain: 0.05, filter: 600, endFreq: 70 });
    } else this.hiss(bus, 0.3, { gain: 0.1, type: 'lowpass', freq: 1100, endFreq: 250 });
  }

  /** The cracked bell's ring: higher and shorter than a boss toll, with two partials beating like a flawed casting. */
  propToll(): void {
    if (!this.allow('bell', 2, 0.25, 1.6)) return;
    for (const [i, f] of [220, 227, 442, 607].entries()) this.tone(this.sfxBus, f, 1.1 / (1 + i * 0.35), { wave: 'sine', gain: 0.075 / (1 + i * 0.6), attack: 0.004 });
    this.hiss(this.sfxBus, 0.25, { gain: 0.07, type: 'lowpass', freq: 900, endFreq: 250 });
  }

  telegraph(boss: boolean): void {
    if (!this.allow('tele', boss ? 2 : 3, boss ? 0.1 : 0.15, 0.3)) return;
    this.tone(this.sfxBus, boss ? 98 : 196, boss ? 0.35 : 0.14, { wave: 'square', gain: boss ? 0.08 : 0.035, filter: boss ? 700 : 1200, endFreq: boss ? 130 : 240 });
  }

  /**
   * A fight door, in time with its picture (render/doors.ts): shutting ends in a low blow in every world, because it
   * says the same thing everywhere; what gets there, and how it goes away, is each world's own.
   */
  doors(closing: boolean, voice: DoorVoice): void {
    if (this.allow('door', 1, 0.2, 0.6)) this.struck(() => this.door(closing, voice));
  }

  private door(closing: boolean, voice: DoorVoice): void {
    const bus = this.sfxBus;
    if (closing) this.tone(bus, 92, 0.42, { wave: 'triangle', gain: 0.17, endFreq: 46, delay: 0.14 });
    else this.tone(bus, 98, 0.5, { wave: 'triangle', gain: 0.07, endFreq: 165, attack: 0.08 });
    if (voice === 'briar') {
      this.hiss(bus, closing ? 0.22 : 0.5, { gain: 0.08, freq: closing ? 900 : 1500, endFreq: closing ? 2200 : 500, q: 1.2, attack: 0.04 });
      for (const t of closing ? [0.06, 0.13, 0.19] : [0.1, 0.24, 0.42]) this.hiss(bus, 0.04, { gain: 0.07, type: 'highpass', freq: 2600, delay: t });
    } else if (voice === 'bone') {
      for (const [i, t] of (closing ? [0.03, 0.08, 0.13, 0.17] : [0, 0.12, 0.26, 0.38]).entries()) this.tone(bus, (closing ? 420 : 560) - i * (closing ? -60 : 70), 0.06, { wave: 'triangle', gain: 0.075, endFreq: 260, delay: t });
      if (!closing) this.hiss(bus, 0.5, { gain: 0.05, freq: 300, endFreq: 180, q: 1.2, attack: 0.08 });
    } else if (voice === 'grate') {
      if (closing) for (const [f, g] of [[610, 0.05], [905, 0.035], [1370, 0.02]]) this.tone(bus, f, 0.5, { wave: 'triangle', gain: g, endFreq: f * 0.985, delay: 0.14 });
      else for (let i = 0; i < 6; i++) this.hiss(bus, 0.035, { gain: 0.06, freq: 1500 - i * 90, q: 4, delay: i * 0.085 });
    } else if (voice === 'dial') {
      for (let i = 0; i < 4; i++) this.tone(bus, closing ? 1180 + i * 60 : 1360 - i * 90, 0.035, { wave: 'square', gain: 0.022, filter: 2600, delay: i * (closing ? 0.045 : 0.12) });
      if (closing) this.tone(bus, 740, 0.4, { wave: 'triangle', gain: 0.04, delay: 0.17 });
    } else if (voice === 'glass') {
      for (const [i, f] of (closing ? [980, 1310, 1640] : [1640, 1230, 820]).entries()) this.tone(bus, f, closing ? 0.22 : 0.5, { wave: 'sine', gain: 0.04, endFreq: closing ? f * 0.8 : f * 1.1, delay: i * (closing ? 0.05 : 0.09) });
    } else {
      // Reeds pass one by one, and the threads between them are pulled tight or let go.
      for (const [i, t] of (closing ? [0.02, 0.07, 0.12] : [0.05, 0.17, 0.3]).entries()) this.tone(bus, closing ? 196 * (1 + i * 0.25) : 294 / (1 + i * 0.25), 0.3, { wave: 'sawtooth', gain: 0.035, filter: 1100, endFreq: closing ? 330 : 110, delay: t });
      this.hiss(bus, 0.25, { gain: 0.05, freq: 700, endFreq: 400, q: 1.5 });
    }
  }

  roomCleared(): void {
    for (const [i, n] of [0, 4, 7, 12].entries()) this.tone(this.uiBus, 392 * Math.pow(2, n / 12), 0.35, { wave: 'triangle', gain: 0.06, delay: i * 0.07 });
  }

  bossIntro(): void {
    for (const [i, n] of [0, 7, 12].entries()) this.tone(this.sfxBus, 55 * Math.pow(2, n / 12), 2.4, { wave: 'sawtooth', gain: 0.07, filter: 500, attack: 0.6, delay: i * 0.15 });
    this.hiss(this.sfxBus, 2, { gain: 0.08, type: 'lowpass', freq: 300, attack: 0.8 });
  }

  bossPhase(id = '', phase = 2): void {
    BOSS_VOICES[id]?.phase(this.voicesOfSpells, phase);
    this.hiss(this.sfxBus, 1.2, { gain: 0.22, type: 'bandpass', freq: 300, endFreq: 1200, q: 0.8, attack: 0.05 });
    this.tone(this.sfxBus, 73, 1.2, { wave: 'sawtooth', gain: 0.14, filter: 700, endFreq: 49 });
  }

  /**
   * Bell toll for each expanding ring wave: a struck bell (inharmonic partials, long decay). The boss
   * bell is a fifth lower and louder. Voice-limited so overlapping peals never stack into noise.
   */
  bellToll(boss: boolean, voice?: WaveVoice): void {
    if (voice) { if (this.allow(`bell:${voice}`, 3, 0.2, 1.2)) morvaneToll(this.voicesOfSpells, voice); return; }
    if (!this.allow('bell', 2, 0.25, 1.6)) return;
    const f = boss ? 98 : 147;
    for (const [i, r] of [1, 2.01, 2.76, 4.07].entries()) {
      this.tone(this.sfxBus, f * r, (boss ? 2.2 : 1.4) / (1 + i * 0.5), { wave: 'sine', gain: (boss ? 0.09 : 0.06) / (1 + i), attack: 0.004 });
    }
    this.hiss(this.sfxBus, 0.08, { gain: 0.06, type: 'bandpass', freq: 2600, q: 2 });
  }

  /** Echo theft: a falling glissando when echoes are taken, a rising chime when they come back. */
  echoes(kind: 'stolen' | 'returned' | 'escaped'): void {
    if (!this.allow(`echo-${kind}`, 1, 0.15, 0.5)) return;
    if (kind === 'stolen') {
      for (let i = 0; i < 4; i++) this.tone(this.sfxBus, 880 * Math.pow(2, -i / 6), 0.14, { wave: 'triangle', gain: 0.05, delay: i * 0.04 });
    } else if (kind === 'returned') {
      for (const [i, n] of [0, 4, 7, 12, 16].entries()) this.tone(this.uiBus, 660 * Math.pow(2, n / 12), 0.3, { wave: 'sine', gain: 0.05, delay: i * 0.05 });
    } else {
      this.hiss(this.sfxBus, 0.5, { gain: 0.08, type: 'bandpass', freq: 1800, endFreq: 400, q: 1.2 });
    }
  }

  /** Wax Twins: a snuffed flame (soft breath) and a relit one (whoomph). */
  twinFlame(relit: boolean): void {
    if (!this.allow('twin', 2, 0.2, 0.6)) return;
    if (relit) {
      this.hiss(this.sfxBus, 0.5, { gain: 0.16, type: 'lowpass', freq: 400, endFreq: 2400, attack: 0.08 });
      this.tone(this.sfxBus, 110, 0.4, { wave: 'sine', gain: 0.12, endFreq: 165 });
    } else {
      this.hiss(this.sfxBus, 0.35, { gain: 0.12, type: 'bandpass', freq: 1200, endFreq: 300, q: 0.8 });
    }
  }

  /** Ember's fire on Tallow's wax: it bursts `seconds` from now. */
  waxLit(seconds: number): void {
    if (this.allow('waxlit', 2, 0.15, seconds)) waxCatches(this.voicesOfSpells, seconds);
  }

  /** Wax walls rising from the floor: a dull, short grind. */
  wax(): void {
    if (!this.allow('wax', 1, 0.3, 0.4)) return;
    this.hiss(this.sfxBus, 0.3, { gain: 0.1, type: 'lowpass', freq: 500, endFreq: 180 });
    this.tone(this.sfxBus, 70, 0.3, { wave: 'triangle', gain: 0.08, endFreq: 50 });
  }

  /**
   * Crimson Citadel cues (procedural, voice-limited like every other SFX): shield clang, the executioner's wall
   * slam, the gargoyle's latch (grab, drain pulse, release), the banner rally, Hemora's coagulating cape and guard
   * break, her hounds, and the blood maze (walls rising, then each shrink step).
   */
  /** What common enemies do besides striking: hide in the shadow, plant a banner or a spore. */
  creatureCue(kind: 'veil' | 'unveil' | 'planted' | 'bannerFalls' | 'spore'): void {
    if (!this.ready) return;
    switch (kind) {
      case 'veil':
        if (!this.allow('veil', 2, 0.15, 0.7)) return;
        // A breath drawn in backwards, and padded feet going round behind.
        this.hiss(this.sfxBus, 0.42, { gain: 0.08, type: 'bandpass', freq: 1500, endFreq: 320, q: 1.4, attack: 0.3 });
        for (let i = 0; i < 3; i++) this.tone(this.sfxBus, 96 - i * 8, 0.07, { wave: 'sine', gain: 0.07, endFreq: 60, delay: 0.3 + i * 0.13 });
        break;
      case 'unveil':
        if (!this.allow('unveil', 2, 0.15, 0.3)) return;
        this.hiss(this.sfxBus, 0.2, { gain: 0.07, type: 'bandpass', freq: 500, endFreq: 1700, q: 1.3 });
        break;
      case 'planted':
        if (!this.allow('planted', 1, 0.3, 0.8)) return;
        // Iron into stone, then the cloth snapping open.
        this.tone(this.sfxBus, 88, 0.3, { wave: 'sine', gain: 0.18, endFreq: 48, attack: 0.002 });
        this.tone(this.sfxBus, 540, 0.18, { wave: 'triangle', gain: 0.04, attack: 0.002 });
        this.hiss(this.sfxBus, 0.12, { gain: 0.11, type: 'highpass', freq: 1400 });
        this.hiss(this.sfxBus, 0.3, { gain: 0.08, type: 'lowpass', freq: 1300, endFreq: 380, delay: 0.14 });
        break;
      case 'bannerFalls':
        if (!this.allow('bannerFalls', 1, 0.3, 0.6)) return;
        this.hiss(this.sfxBus, 0.45, { gain: 0.07, type: 'lowpass', freq: 900, endFreq: 240, attack: 0.08 });
        this.tone(this.sfxBus, 150, 0.16, { wave: 'triangle', gain: 0.07, endFreq: 90, delay: 0.3 });
        break;
      case 'spore':
        if (!this.allow('sporeLaid', 2, 0.1, 0.3)) return;
        this.tone(this.sfxBus, 210, 0.14, { wave: 'sine', gain: 0.07, endFreq: 330 });
        this.hiss(this.sfxBus, 0.16, { gain: 0.05, type: 'lowpass', freq: 700, endFreq: 1500, delay: 0.04 });
        break;
    }
  }

  citadel(kind: CitadelCue): void {
    if (!this.ready) return;
    switch (kind) {
      case 'clang':
        if (!this.allow('clang', 2, 0.08, 0.4)) return;
        // Struck iron plate: inharmonic partials, fast decay, a little noise on the strike.
        for (const [i, r] of [1, 2.32, 3.86].entries()) this.tone(this.sfxBus, 620 * r, 0.32 / (1 + i * 0.6), { wave: 'triangle', gain: 0.05 / (1 + i), attack: 0.002 });
        this.hiss(this.sfxBus, 0.05, { gain: 0.05, type: 'highpass', freq: 3000 });
        break;
      case 'wallSlam':
        if (!this.allow('slam', 1, 0.2, 0.6)) return;
        this.tone(this.sfxBus, 62, 0.45, { wave: 'sine', gain: 0.2, endFreq: 38, attack: 0.003 });
        this.hiss(this.sfxBus, 0.4, { gain: 0.14, type: 'lowpass', freq: 900, endFreq: 200 });
        for (const [i, r] of [1, 1.47].entries()) this.tone(this.sfxBus, 180 * r, 0.25, { wave: 'square', gain: 0.025, filter: 700, delay: 0.02 * i });
        break;
      case 'latch':
        if (!this.allow('latch', 1, 0.2, 0.4)) return;
        this.hiss(this.sfxBus, 0.18, { gain: 0.1, type: 'bandpass', freq: 700, endFreq: 1400, q: 2 });
        this.tone(this.sfxBus, 240, 0.2, { wave: 'sawtooth', gain: 0.04, filter: 1200, endFreq: 160 });
        break;
      case 'unlatch':
        if (!this.allow('unlatch', 1, 0.2, 0.3)) return;
        this.hiss(this.sfxBus, 0.25, { gain: 0.08, type: 'bandpass', freq: 1600, endFreq: 500, q: 1.2 });
        break;
      case 'drain':
        if (!this.allow('drain', 1, 0.3, 0.3)) return;
        // A muffled heartbeat pulse on each drain tick (quiet: it repeats every 0.5 s).
        this.tone(this.sfxBus, 55, 0.12, { wave: 'sine', gain: 0.1, endFreq: 45 });
        this.tone(this.sfxBus, 52, 0.1, { wave: 'sine', gain: 0.07, endFreq: 42, delay: 0.14 });
        break;
      case 'rally':
        if (!this.allow('rally', 1, 1.2, 0.6)) return;
        // A short horn fifth: the banner calls its allies.
        this.tone(this.sfxBus, 196, 0.5, { wave: 'sawtooth', gain: 0.03, filter: 900, attack: 0.05 });
        this.tone(this.sfxBus, 294, 0.5, { wave: 'sawtooth', gain: 0.025, filter: 900, attack: 0.05, delay: 0.06 });
        break;
      case 'coagulate':
        if (!this.allow('coag', 2, 0.06, 0.25)) return;
        this.tone(this.sfxBus, 1760, 0.2, { wave: 'sine', gain: 0.035, attack: 0.002 });
        break;
      case 'guardBreak':
        if (!this.allow('gbreak', 1, 0.3, 1.0)) return;
        for (let i = 0; i < 6; i++) this.tone(this.sfxBus, 2200 + i * 370, 0.3, { wave: 'triangle', gain: 0.03, delay: i * 0.025, attack: 0.002 });
        this.hiss(this.sfxBus, 0.45, { gain: 0.12, type: 'highpass', freq: 2500 });
        this.tone(this.sfxBus, 98, 0.8, { wave: 'sine', gain: 0.12, endFreq: 70 });
        break;
      case 'hounds':
        if (!this.allow('hounds', 1, 0.8, 0.8)) return;
        // A rough, low snarl: filtered noise over a wobbling saw.
        this.tone(this.sfxBus, 90, 0.7, { wave: 'sawtooth', gain: 0.06, filter: 500, endFreq: 70, detune: 25 });
        this.hiss(this.sfxBus, 0.6, { gain: 0.08, type: 'bandpass', freq: 400, endFreq: 250, q: 3 });
        break;
      case 'maze':
        if (!this.allow('maze', 1, 0.5, 1.2)) return;
        this.hiss(this.sfxBus, 1.0, { gain: 0.12, type: 'lowpass', freq: 300, endFreq: 900, attack: 0.2 });
        this.tone(this.sfxBus, 49, 1.1, { wave: 'sine', gain: 0.14, endFreq: 65, attack: 0.15 });
        break;
      case 'mazeStep':
        if (!this.allow('mazestep', 1, 0.5, 0.8)) return;
        this.tone(this.sfxBus, 73, 0.7, { wave: 'triangle', gain: 0.1, endFreq: 55 });
        this.hiss(this.sfxBus, 0.5, { gain: 0.08, type: 'lowpass', freq: 700, endFreq: 250 });
        break;
    }
  }

  /**
   * Arcane Ruins cues (procedural, voice-limited): a wandering glyph adopting an element, the prism beam,
   * a paper swarm taking wing, scribe glyphs (quill scratch, fuse tick, strike), the Archivist's grimoire (read swell, torn-page
   * interrupt, mimic chord) and the walking shelves (rise, step, fall).
   */
  ruins(kind: RuinsCue): void {
    if (!this.ready) return;
    switch (kind) {
      case 'adopt':
        if (!this.allow('adopt', 2, 0.1, 0.3)) return;
        // A small glassy chord bend: the glyph re-tunes itself to the element that struck it.
        this.tone(this.sfxBus, 990, 0.22, { wave: 'triangle', gain: 0.03, endFreq: 1320, attack: 0.004 });
        this.tone(this.sfxBus, 1485, 0.18, { wave: 'sine', gain: 0.02, endFreq: 1980, delay: 0.03 });
        break;
      case 'prism':
        if (!this.allow('prism', 2, 0.15, 0.5)) return;
        // A bright crystalline zap with a ringing tail.
        this.hiss(this.sfxBus, 0.25, { gain: 0.07, type: 'bandpass', freq: 4200, endFreq: 2400, q: 3 });
        for (const [i, r] of [1, 1.5, 2.01].entries()) this.tone(this.sfxBus, 1175 * r, 0.4 / (1 + i * 0.5), { wave: 'sine', gain: 0.035 / (1 + i), attack: 0.003 });
        break;
      case 'swarm':
        if (!this.allow('swarm', 1, 0.6, 0.8)) return;
        // A flurry of paper wings: short fluttering noise bursts, rising in pitch.
        for (let i = 0; i < 5; i++) this.hiss(this.sfxBus, 0.07, { gain: 0.06, type: 'bandpass', freq: 1400 + i * 260, q: 2.5, delay: i * 0.06 });
        break;
      case 'glyphDraw':
        if (!this.allow('gdraw', 2, 0.15, 0.3)) return;
        // Quill scratch on stone.
        this.hiss(this.sfxBus, 0.16, { gain: 0.05, type: 'bandpass', freq: 3000, endFreq: 5200, q: 4 });
        this.hiss(this.sfxBus, 0.12, { gain: 0.04, type: 'bandpass', freq: 4400, endFreq: 2600, q: 4, delay: 0.12 });
        break;
      case 'glyphFuse':
        if (!this.allow('gfuse', 2, 0.1, 0.45)) return;
        // Rising warning tick (telegraph audio: louder than ambience, short).
        this.tone(this.sfxBus, 660, 0.4, { wave: 'square', gain: 0.03, filter: 2400, endFreq: 1320, attack: 0.01 });
        break;
      case 'glyphStrike':
        if (!this.allow('gstrike', 2, 0.08, 0.4)) return;
        this.hiss(this.sfxBus, 0.18, { gain: 0.12, type: 'highpass', freq: 2200 });
        this.tone(this.sfxBus, 220, 0.25, { wave: 'square', gain: 0.05, filter: 1800, endFreq: 110 });
        break;
      case 'read':
        if (!this.allow('read', 1, 0.5, 1.4)) return;
        // Page-riffle swell under a held fifth: the grimoire opens.
        this.hiss(this.sfxBus, 1.1, { gain: 0.06, type: 'bandpass', freq: 1800, endFreq: 3600, q: 1.5, attack: 0.3 });
        this.tone(this.sfxBus, 131, 1.2, { wave: 'triangle', gain: 0.06, attack: 0.35 });
        this.tone(this.sfxBus, 196, 1.2, { wave: 'triangle', gain: 0.04, attack: 0.35 });
        break;
      case 'interrupt':
        if (!this.allow('interrupt', 1, 0.4, 1.0)) return;
        // Torn pages and a broken chord falling apart.
        this.hiss(this.sfxBus, 0.5, { gain: 0.16, type: 'bandpass', freq: 2600, endFreq: 700, q: 0.9 });
        for (const [i, n] of [0, -1, -5].entries()) this.tone(this.sfxBus, 392 * Math.pow(2, n / 12), 0.6, { wave: 'sawtooth', gain: 0.035, filter: 1400, endFreq: 196 * Math.pow(2, n / 12), delay: i * 0.05 });
        break;
      case 'mimic':
        if (!this.allow('mimic', 1, 1, 1.4)) return;
        // A mirrored arpeggio (up, then the same notes down): the Archivist copies your casting.
        for (const [i, n] of [0, 5, 9, 9, 5, 0].entries()) this.tone(this.sfxBus, 523 * Math.pow(2, n / 12), 0.3, { wave: 'triangle', gain: 0.04, delay: i * 0.07 });
        break;
      case 'shelves':
        if (!this.allow('shelves', 1, 1, 1.2)) return;
        this.hiss(this.sfxBus, 0.9, { gain: 0.1, type: 'lowpass', freq: 400, endFreq: 1000, attack: 0.2 });
        this.tone(this.sfxBus, 55, 1.0, { wave: 'triangle', gain: 0.12, endFreq: 70, attack: 0.15 });
        break;
      case 'shelfStep':
        if (!this.allow('shelfstep', 1, 0.5, 0.6)) return;
        // Heavy wood grinding over stone.
        this.hiss(this.sfxBus, 0.45, { gain: 0.08, type: 'bandpass', freq: 500, endFreq: 300, q: 1.4 });
        this.tone(this.sfxBus, 82, 0.4, { wave: 'triangle', gain: 0.08, endFreq: 62 });
        break;
      case 'shelfFall':
        if (!this.allow('shelffall', 1, 1, 1.2)) return;
        this.tone(this.sfxBus, 49, 0.9, { wave: 'sine', gain: 0.18, endFreq: 33, attack: 0.003 });
        this.hiss(this.sfxBus, 1.0, { gain: 0.14, type: 'lowpass', freq: 1200, endFreq: 200 });
        break;
    }
  }

  /**
   * Void Dimension cues (procedural, voice-limited): a Light Devourer swallowing and spitting light, a weaver's thread
   * catching, the hourglass bubble forming and popping, the Unraveler's cut and its closing chasm, and the sever
   * (mark tick, cut, restore). Swallow and link are frequent, so they stay short and quiet.
   */
  voidCue(kind: VoidCue): void {
    if (!this.ready) return;
    switch (kind) {
      case 'tug':
        if (!this.allow('tug', 1, 0.3, 0.5)) return;
        // A string wound tight, then let go into the pull.
        this.tone(this.sfxBus, 330, 0.3, { wave: 'triangle', gain: 0.06, endFreq: 620, attack: 0.01 });
        this.hiss(this.sfxBus, 0.35, { gain: 0.05, type: 'bandpass', freq: 900, endFreq: 2400, q: 3, delay: 0.05 });
        break;
      case 'implode':
        if (!this.allow('implode', 2, 0.3, 0.6)) return;
        // Air drawn inward over the 1 s windup: a rising, tightening rush that the burst (explosion cue) ends.
        this.hiss(this.sfxBus, 0.95, { gain: 0.07, type: 'bandpass', freq: 300, endFreq: 2200, q: 1.5, attack: 0.6 });
        this.tone(this.sfxBus, 70, 0.95, { wave: 'sine', gain: 0.07, endFreq: 150, attack: 0.5 });
        break;
      case 'swallow':
        if (!this.allow('swallow', 2, 0.08, 0.25)) return;
        // A downward gulp: light pitched down into the maw.
        this.tone(this.sfxBus, 880, 0.2, { wave: 'sine', gain: 0.035, endFreq: 220, attack: 0.004 });
        break;
      case 'spit':
        if (!this.allow('spit', 1, 0.3, 0.4)) return;
        this.tone(this.sfxBus, 220, 0.3, { wave: 'triangle', gain: 0.05, endFreq: 660, attack: 0.01 });
        this.hiss(this.sfxBus, 0.25, { gain: 0.04, type: 'bandpass', freq: 1400, endFreq: 2400, q: 2 });
        break;
      case 'link':
        if (!this.allow('link', 1, 0.4, 0.5)) return;
        // A taut thread plucked.
        this.tone(this.sfxBus, 1318, 0.35, { wave: 'triangle', gain: 0.025, attack: 0.002 });
        this.tone(this.sfxBus, 1975, 0.25, { wave: 'sine', gain: 0.012, delay: 0.01 });
        break;
      case 'bubble':
        if (!this.allow('bubble', 1, 0.5, 1.0)) return;
        // Time thickens: a slow falling swell under a soft sand hiss.
        this.tone(this.sfxBus, 330, 0.9, { wave: 'sine', gain: 0.06, endFreq: 165, attack: 0.2 });
        this.hiss(this.sfxBus, 0.9, { gain: 0.05, type: 'lowpass', freq: 900, endFreq: 400, attack: 0.15 });
        break;
      case 'bubblePop':
        if (!this.allow('bubblepop', 1, 0.3, 0.4)) return;
        this.tone(this.sfxBus, 196, 0.3, { wave: 'sine', gain: 0.05, endFreq: 392, attack: 0.003 });
        break;
      case 'cut':
        if (!this.allow('cut', 1, 0.2, 0.8)) return;
        // Cloth tearing over a deep drop.
        this.hiss(this.sfxBus, 0.5, { gain: 0.13, type: 'highpass', freq: 2000, endFreq: 600, attack: 0.003 });
        this.tone(this.sfxBus, 62, 0.8, { wave: 'sine', gain: 0.16, endFreq: 40, attack: 0.005 });
        break;
      case 'riftClose':
        if (!this.allow('riftclose', 1, 0.5, 0.6)) return;
        this.tone(this.sfxBus, 247, 0.5, { wave: 'triangle', gain: 0.03, endFreq: 494, attack: 0.05 });
        break;
      case 'severMark':
        if (!this.allow('severmark', 1, 0.1, 0.2)) return;
        // A dry tick per mark move (UI bus: it answers the player's Interact).
        this.tone(this.uiBus, 1568, 0.08, { wave: 'square', gain: 0.03, filter: 3000 });
        break;
      case 'severCut':
        if (!this.allow('severcut', 1, 1, 1.0)) return;
        this.hiss(this.sfxBus, 0.35, { gain: 0.12, type: 'highpass', freq: 3000, endFreq: 1200, attack: 0.002 });
        for (const [i, n] of [0, -1, -5].entries()) this.tone(this.sfxBus, 392 * Math.pow(2, n / 12), 0.4, { wave: 'triangle', gain: 0.05, delay: i * 0.08 });
        break;
      case 'severRestore':
        if (!this.allow('severrestore', 1, 1, 0.8)) return;
        for (const [i, n] of [0, 4, 7].entries()) this.tone(this.uiBus, 392 * Math.pow(2, n / 12), 0.35, { wave: 'sine', gain: 0.045, delay: i * 0.07 });
        break;
    }
  }

  /**
   * Prison's Heart cues. The Mantle opening is the fight's reward beat (a bright tear and a rising chord), the
   * re-knit a dry stitch run; the reel a low whirring pull for its whole window; the hand a creak that rises over
   * its warning and a muffled thud when the threads stand. Absorb is frequent, so it stays short and quiet.
   */
  heartCue(kind: HeartCue): void {
    if (!this.ready) return;
    switch (kind) {
      case 'mantleOpen':
        if (!this.allow('mantleopen', 1, 0.5, 1.0)) return;
        this.hiss(this.sfxBus, 0.45, { gain: 0.1, type: 'highpass', freq: 1800, endFreq: 700, attack: 0.003 });
        for (const [i, n] of [0, 7, 12].entries()) this.tone(this.sfxBus, 330 * Math.pow(2, n / 12), 0.5, { wave: 'triangle', gain: 0.045, delay: 0.05 + i * 0.07 });
        break;
      case 'mantleKnit':
        if (!this.allow('mantleknit', 1, 0.5, 0.6)) return;
        for (let i = 0; i < 5; i++) this.tone(this.sfxBus, 1100 + i * 90, 0.05, { wave: 'square', gain: 0.018, filter: 2600, delay: i * 0.06 });
        break;
      case 'throneDown':
        if (!this.allow('thronedown', 1, 1, 1.0)) return;
        // Ropes creak, then the seat stops hard on its strands.
        this.tone(this.sfxBus, 140, 0.7, { wave: 'sawtooth', gain: 0.03, endFreq: 90, filter: 600, attack: 0.2 });
        this.tone(this.sfxBus, 55, 0.6, { wave: 'sine', gain: 0.14, endFreq: 38, attack: 0.005, delay: 0.6 });
        break;
      case 'throneFall':
        if (!this.allow('thronefall', 1, 1, 1.0)) return;
        // The strands snap one after another.
        for (let i = 0; i < 4; i++) this.tone(this.sfxBus, 1760 - i * 180, 0.12, { wave: 'triangle', gain: 0.04, endFreq: 600, delay: i * 0.09 });
        break;
      case 'reel':
        if (!this.allow('reel', 1, 1, 0.8)) return;
        this.tone(this.sfxBus, 98, 2.4, { wave: 'sawtooth', gain: 0.035, endFreq: 147, filter: 500, attack: 0.3 });
        this.hiss(this.sfxBus, 2.4, { gain: 0.035, type: 'bandpass', freq: 500, endFreq: 900, q: 3, attack: 0.3 });
        break;
      case 'absorb':
        if (!this.allow('absorb', 2, 0.08, 0.25)) return;
        this.tone(this.sfxBus, 660, 0.15, { wave: 'sine', gain: 0.03, endFreq: 330, attack: 0.004 });
        break;
      case 'handWarn':
        if (!this.allow('handwarn', 1, 1, 0.8)) return;
        this.tone(this.sfxBus, 110, 1.4, { wave: 'sawtooth', gain: 0.03, endFreq: 220, filter: 700, attack: 0.4 });
        break;
      case 'handLand':
        if (!this.allow('handland', 1, 1, 0.9)) return;
        this.tone(this.sfxBus, 60, 0.6, { wave: 'sine', gain: 0.15, endFreq: 42, attack: 0.004 });
        this.hiss(this.sfxBus, 0.3, { gain: 0.06, type: 'lowpass', freq: 800, endFreq: 300, attack: 0.004 });
        break;
      // The three words, told apart without reading: one note that does not move, two that draw near, two that push away.
      case 'stay':
        if (!this.allow('order', 1, 0.3, 1.0)) return;
        for (const f of [110, 165]) this.tone(this.sfxBus, f, 1.0, { wave: 'triangle', gain: 0.07, attack: 0.02 });
        break;
      case 'come':
        if (!this.allow('order', 1, 0.3, 1.0)) return;
        for (const [i, f] of [110, 147, 196].entries()) this.tone(this.sfxBus, f, 0.55, { wave: 'triangle', gain: 0.07, delay: i * 0.17, attack: 0.02 });
        break;
      case 'go':
        if (!this.allow('order', 1, 0.3, 1.0)) return;
        for (const [i, f] of [196, 104].entries()) this.tone(this.sfxBus, f, 0.5, { wave: 'sawtooth', gain: 0.055, endFreq: f * 0.92, filter: 900, delay: i * 0.2, attack: 0.006 });
        break;
      case 'carried':
        if (!this.allow('carried', 1, 0.3, 0.9)) return;
        // Every thread in the floor stands up at once.
        this.hiss(this.sfxBus, 0.4, { gain: 0.15, type: 'bandpass', freq: 700, endFreq: 3800, q: 0.9, attack: 0.004 });
        for (let i = 0; i < 7; i++) this.tone(this.sfxBus, 380 + ((i * 137) % 420), 0.14, { wave: 'triangle', gain: 0.03, endFreq: 900 + i * 60, delay: i * 0.012, attack: 0.002 });
        this.tone(this.sfxBus, 58, 0.45, { wave: 'sine', gain: 0.16, endFreq: 40, attack: 0.004 });
        break;
      case 'wornShut':
        if (!this.allow('worn', 1, 0.3, 0.9)) return;
        this.hiss(this.sfxBus, 0.35, { gain: 0.18, type: 'lowpass', freq: 1400, endFreq: 220, attack: 0.02 });
        this.tone(this.sfxBus, 82, 1.1, { wave: 'triangle', gain: 0.08, endFreq: 76, attack: 0.05 });
        break;
      case 'wornTug':
        if (!this.allow('worntug', 2, 0.05, 0.6)) return;
        this.hiss(this.sfxBus, 0.12, { gain: 0.12, type: 'bandpass', freq: 900, endFreq: 2200, q: 1.2, attack: 0.004 });
        break;
      case 'wornOut':
        if (!this.allow('wornout', 1, 0.3, 0.9)) return;
        this.hiss(this.sfxBus, 0.4, { gain: 0.14, type: 'bandpass', freq: 500, endFreq: 1900, q: 0.7, attack: 0.006 });
        this.tone(this.sfxBus, 131, 0.35, { wave: 'triangle', gain: 0.06, endFreq: 196, attack: 0.006 });
        break;
      case 'grasp':
        if (!this.allow('grasp', 1, 0.3, 1.0)) return;
        // Cable let go of from above, all of it at once.
        this.tone(this.sfxBus, 70, 0.5, { wave: 'sine', gain: 0.2, endFreq: 38, attack: 0.003 });
        this.hiss(this.sfxBus, 0.25, { gain: 0.16, type: 'lowpass', freq: 1200, endFreq: 260, attack: 0.003 });
        for (let i = 0; i < 5; i++) this.hiss(this.sfxBus, 0.04, { gain: 0.09, type: 'bandpass', freq: 600 + i * 130, q: 3, delay: 0.02 + i * 0.022 });
        break;
      case 'threadsBack':
        if (!this.allow('threadsback', 1, 0.5, 0.8)) return;
        for (let i = 0; i < 6; i++) this.tone(this.sfxBus, 330 * Math.pow(2, i / 6), 0.12, { wave: 'sine', gain: 0.03, delay: i * 0.13, attack: 0.004 });
        break;
    }
  }

  echoCue(kind: EchoCue): void {
    if (!this.ready) return;
    switch (kind) {
      case 'rift':
        if (!this.allow('echorift', 1, 1, 1.0)) return;
        // A low tear, then the secret chord played backwards (falling): something of yours, reversed.
        this.hiss(this.sfxBus, 0.8, { gain: 0.09, type: 'bandpass', freq: 300, endFreq: 1400, q: 2, attack: 0.05 });
        for (const [i, n] of [14, 10, 7, 3, 0].entries()) this.tone(this.sfxBus, 262 * Math.pow(2, n / 12), 0.45, { wave: 'sine', gain: 0.04, delay: 0.25 + i * 0.07 });
        break;
      case 'dash':
        if (!this.allow('echodash', 1, 0.2, 0.6)) return;
        // The player's dash whoosh, darker and with a reversed swell.
        this.hiss(this.sfxBus, 0.2, { gain: 0.08, type: 'bandpass', freq: 700, endFreq: 2200, q: 1.5, attack: 0.12 });
        this.tone(this.sfxBus, 196, 0.2, { wave: 'triangle', gain: 0.03, endFreq: 131, attack: 0.1 });
        break;
      case 'steps':
        if (!this.allow('echosteps', 1, 0.4, 0.8)) return;
        // Footfalls heard backwards: each swells and stops short, closer and closer.
        for (let i = 0; i < 7; i++) this.hiss(this.sfxBus, 0.11, { gain: 0.05 + i * 0.008, type: 'bandpass', freq: 420 + (i % 2) * 90, endFreq: 760, q: 1.6, attack: 0.09, delay: 0.42 + i * 0.12 - i * i * 0.004 });
        break;
      case 'broken':
        if (!this.allow('echobroken', 2, 0.08, 0.5)) return;
        this.hiss(this.sfxBus, 0.22, { gain: 0.07, type: 'highpass', freq: 1400, endFreq: 3600, attack: 0.01 });
        this.tone(this.sfxBus, 659, 0.3, { wave: 'triangle', gain: 0.03, endFreq: 988, attack: 0.01 });
        break;
      case 'hesitate':
        if (!this.allow('echohesitate', 1, 0.4, 0.7)) return;
        // A held, wavering breath: the moment to strike.
        this.tone(this.sfxBus, 392, 0.6, { wave: 'sine', gain: 0.035, endFreq: 370, attack: 0.02 });
        this.tone(this.sfxBus, 587, 0.5, { wave: 'triangle', gain: 0.02, endFreq: 554, attack: 0.02, delay: 0.05 });
        break;
    }
  }

  /**
   * Forest cues (procedural, voice-limited like every other SFX). The Mend is a warm bell swell (support, not threat:
   * no harsh partials), its interruption a sputter that falls; roots creak and grind (wood), the uproot tears.
   */
  forestCue(kind: ForestCue): void {
    if (!this.ready) return;
    switch (kind) {
      case 'mendStart':
        if (!this.allow('mendstart', 2, 0.25, 1.2)) return;
        // The lantern gathers light over the 1.2 s windup: two soft bells rising a fifth (audible, interruptible cue).
        this.tone(this.sfxBus, 523, 1.1, { wave: 'sine', gain: 0.035, endFreq: 587, attack: 0.35 });
        this.tone(this.sfxBus, 784, 0.9, { wave: 'sine', gain: 0.02, endFreq: 880, attack: 0.4, delay: 0.2 });
        break;
      case 'mendHeal':
        if (!this.allow('mendheal', 1, 0.3, 0.6)) return;
        // The pulse: a gentle major chord, quick to fade.
        for (const [i, n] of [0, 4, 7].entries()) this.tone(this.sfxBus, 587 * Math.pow(2, n / 12), 0.5, { wave: 'triangle', gain: 0.03, delay: i * 0.03 });
        break;
      case 'mendSnuff':
        if (!this.allow('mendsnuff', 1, 0.2, 0.5)) return;
        // Snuffed: a short crackle and the bell bending down (the player's success, readable without the screen).
        this.hiss(this.sfxBus, 0.18, { gain: 0.09, type: 'highpass', freq: 2500, endFreq: 900 });
        this.tone(this.sfxBus, 587, 0.4, { wave: 'sine', gain: 0.04, endFreq: 220, delay: 0.04 });
        break;
      case 'rootRise':
        if (!this.allow('rootrise', 1, 0.3, 0.5)) return;
        // Roots burst up: a low wooden grind with a creak on top.
        this.hiss(this.sfxBus, 0.35, { gain: 0.11, type: 'lowpass', freq: 600, endFreq: 200 });
        this.tone(this.sfxBus, 82, 0.35, { wave: 'triangle', gain: 0.08, endFreq: 55 });
        this.tone(this.sfxBus, 330, 0.25, { wave: 'sawtooth', gain: 0.015, endFreq: 260, filter: 900, delay: 0.08 });
        break;
      case 'rootWither':
        if (!this.allow('rootwither', 1, 0.3, 0.4)) return;
        // Dry crumble as the wall sinks.
        this.hiss(this.sfxBus, 0.35, { gain: 0.06, type: 'bandpass', freq: 900, endFreq: 400, q: 0.9 });
        break;
      case 'rootBurn':
        if (!this.allow('rootburn', 1, 0.6, 0.6)) return;
        // Wet roots take fire: a breath of flame, sap cracking three times, then the weight coming down.
        this.hiss(this.sfxBus, 0.9, { gain: 0.1, type: 'bandpass', freq: 500, endFreq: 1500, q: 0.7 });
        for (let i = 0; i < 3; i++) this.hiss(this.sfxBus, 0.05, { gain: 0.09, type: 'highpass', freq: 2600, delay: 0.16 + i * 0.17 });
        this.tone(this.sfxBus, 98, 0.45, { wave: 'triangle', gain: 0.08, endFreq: 49, delay: 0.75 });
        break;
      case 'cageOpen':
        if (!this.allow('cageopen', 1, 0.8, 0.5)) return;
        // The rib cage creaks open on the heart: a wooden groan and a faint green chime (the opening to strike).
        this.tone(this.sfxBus, 147, 0.4, { wave: 'sawtooth', gain: 0.02, endFreq: 196, filter: 700 });
        this.tone(this.sfxBus, 880, 0.35, { wave: 'sine', gain: 0.02, delay: 0.12 });
        break;
      case 'uproot':
        if (!this.allow('uproot', 1, 1, 1.2)) return;
        // Tearing free: a long rumble, roots snapping, a falling groan.
        this.hiss(this.sfxBus, 1.0, { gain: 0.14, type: 'lowpass', freq: 450, endFreq: 120 });
        for (let i = 0; i < 4; i++) this.hiss(this.sfxBus, 0.08, { gain: 0.08, type: 'highpass', freq: 1800, delay: 0.1 + i * 0.17 });
        this.tone(this.sfxBus, 110, 0.9, { wave: 'triangle', gain: 0.07, endFreq: 46 });
        break;
    }
  }

  noMana(): void {
    if (!this.allow('nomana', 1, 0.3, 0.2)) return;
    this.tone(this.uiBus, 180, 0.12, { wave: 'square', gain: 0.05, filter: 900 });
  }

  secret(delay = 0): void {
    for (const [i, n] of [0, 3, 7, 10, 14].entries()) this.tone(this.uiBus, 523 * Math.pow(2, n / 12), 0.4, { wave: 'sine', gain: 0.05, delay: delay + i * 0.06 });
  }

  /** A blow on a secret wall that stays shut: a knock with room behind it. */
  hollow(): void {
    if (!this.allow('hollow', 1, 0.3, 0.5)) return;
    this.struck(() => {
      this.tone(this.sfxBus, 150, 0.1, { wave: 'triangle', gain: 0.14, endFreq: 92 });
      this.tone(this.sfxBus, 212, 0.42, { wave: 'sine', gain: 0.06, endFreq: 196, delay: 0.02 });
    });
    this.hiss(this.sfxBus, 0.22, { gain: 0.035, type: 'highpass', freq: 2600, delay: 0.05 });
  }

  /** Light finding the joints of a wall. */
  glimpse(): void {
    if (!this.allow('glimpse', 1, 2, 1.4)) return;
    for (const [i, f] of [988, 1319, 1480].entries()) this.tone(this.sfxBus, f, 1.1, { wave: 'sine', gain: 0.022, attack: 0.18, delay: i * 0.09 });
  }

  /** The ground that hurts taken hold of by magic, tile by tile (one voice for a whole patch), and giving way again. */
  ground(look: CalmLook, cue: 'calm' | 'warn'): void {
    const bus = this.sfxBus;
    if (cue === 'warn') {
      if (!this.allow('ground-warn', 1, 0.7, 0.9)) return;
      if (look === 'ice') for (const [f, t] of [[2600, 0], [3300, 0.16], [2100, 0.4]] as const) this.hiss(bus, 0.05, { gain: 0.05, freq: f, q: 7, delay: t });
      else if (look === 'script') this.tone(bus, 392, 0.7, { wave: 'triangle', gain: 0.03, endFreq: 370, attack: 0.1 });
      else if (look === 'stones') for (const t of [0, 0.13, 0.31]) this.tone(bus, 170, 0.07, { wave: 'triangle', gain: 0.06, endFreq: 120, delay: t });
      else for (const t of [0, 0.12, 0.2, 0.42]) this.hiss(bus, 0.05, { gain: 0.045, freq: look === 'ash' ? 1500 : 700, q: 3, delay: t });
      return;
    }
    if (!this.allow('ground-calm', 2, 0.12, 0.6)) return;
    if (look === 'ash') {
      this.hiss(bus, 0.55, { gain: 0.08, freq: 620, endFreq: 1500, q: 0.8, attack: 0.08 });
      for (const t of [0.05, 0.14, 0.19, 0.31, 0.44]) this.hiss(bus, 0.03, { gain: 0.07, type: 'highpass', freq: 2600, delay: t });
    } else if (look === 'ice') {
      this.hiss(bus, 0.3, { gain: 0.05, freq: 5200, endFreq: 2600, q: 3, attack: 0.03 });
      for (const [i, f] of [1760, 2349, 2093].entries()) this.tone(bus, f, 0.22, { wave: 'sine', gain: 0.025, delay: 0.05 + i * 0.05 });
    } else if (look === 'clot') {
      this.hiss(bus, 0.35, { gain: 0.09, type: 'lowpass', freq: 900, endFreq: 260 });
      this.tone(bus, 104, 0.3, { wave: 'sine', gain: 0.09, endFreq: 66 });
    } else if (look === 'script') {
      this.hiss(bus, 0.16, { gain: 0.045, freq: 3400, q: 2 });
      for (const [i, f] of [587, 880].entries()) this.tone(bus, f, 0.4, { wave: 'triangle', gain: 0.035, delay: 0.06 + i * 0.07 });
    } else {
      this.tone(bus, 70, 0.3, { wave: 'sine', gain: 0.1, endFreq: 120 });
      for (const t of [0.14, 0.2, 0.27]) this.hiss(bus, 0.05, { gain: 0.08, freq: 1100, q: 2, delay: t });
    }
  }

  /** Cold air through a joint. */
  draft(): void {
    if (!this.allow('draft', 1, 3, 1.8)) return;
    this.hiss(this.sfxBus, 1.7, { gain: 0.3, freq: 1050, endFreq: 1420, q: 16, attack: 0.7 });
    this.hiss(this.sfxBus, 1.5, { gain: 0.09, freq: 420, endFreq: 360, q: 2, attack: 0.5 });
  }

  /** A secret wall coming apart, in time with its pieces (render/secretSeal.ts): the blow, then each world's own way. */
  secretWall(voice: SealVoice): void {
    if (this.allow('secretWall', 1, 0.5, 1.4)) this.struck(() => this.wallFalls(voice));
  }

  private wallFalls(voice: SealVoice): void {
    const bus = this.sfxBus;
    this.tone(bus, 128, 0.14, { wave: 'triangle', gain: 0.17, endFreq: 62 });
    this.hiss(bus, 0.12, { gain: 0.09, freq: 1300, endFreq: 500 });
    if (voice === 'stone') {
      // Roots snap, then stones land one after another.
      for (const t of [0.05, 0.11, 0.15]) this.hiss(bus, 0.05, { gain: 0.09, type: 'highpass', freq: 2400, delay: t });
      for (const [i, t] of [0.34, 0.42, 0.47, 0.56, 0.63].entries()) {
        this.tone(bus, 96 - i * 7, 0.13, { wave: 'triangle', gain: 0.1, endFreq: 48, delay: t });
        this.hiss(bus, 0.09, { gain: 0.05, freq: 700, endFreq: 320, delay: t });
      }
    } else if (voice === 'tomb') {
      // Wax cracks, slabs drag, three heavy falls.
      for (const t of [0.04, 0.1]) this.hiss(bus, 0.07, { gain: 0.06, freq: 3100, q: 3, delay: t });
      this.hiss(bus, 0.4, { gain: 0.07, freq: 260, endFreq: 420, q: 1.4, attack: 0.1, delay: 0.14 });
      for (const [i, t] of [0.54, 0.64, 0.72].entries()) this.tone(bus, 70 - i * 6, 0.3, { wave: 'sine', gain: 0.17, endFreq: 38, delay: t });
    } else if (voice === 'hinge') {
      // Two leaves grind on old iron and stop against the wall.
      this.tone(bus, 178, 0.5, { wave: 'sawtooth', gain: 0.022, endFreq: 262, filter: 900, attack: 0.12, delay: 0.14 });
      this.hiss(bus, 0.62, { gain: 0.09, freq: 220, endFreq: 340, q: 1.6, attack: 0.12, delay: 0.14 });
      for (const t of [0.76, 0.8]) this.tone(bus, 84, 0.24, { wave: 'triangle', gain: 0.15, endFreq: 42, delay: t });
    } else if (voice === 'rail') {
      // A latch, then three shelves run down their rails.
      this.tone(bus, 1240, 0.08, { wave: 'triangle', gain: 0.05, endFreq: 980, delay: 0.1 });
      for (const [i, t] of [0.16, 0.28, 0.36].entries()) {
        this.hiss(bus, 0.42, { gain: 0.05, freq: 640 - i * 90, endFreq: 240, q: 1.2, attack: 0.04, delay: t });
        this.tone(bus, 92 - i * 8, 0.18, { wave: 'triangle', gain: 0.1, endFreq: 52, delay: t + 0.42 });
      }
    } else {
      // Glass lets go of glass, and nothing lands.
      for (const [i, f] of [1320, 1760, 990, 1480].entries()) this.tone(bus, f, 0.7, { wave: 'sine', gain: 0.035, endFreq: f * 1.06, delay: 0.08 + i * 0.07 });
      this.tone(bus, 74, 0.9, { wave: 'sine', gain: 0.12, endFreq: 128, attack: 0.2, delay: 0.12 });
    }
  }

  /**
   * The floor's mechanism (docs/world-interaction/ENVIRONMENTAL_MECHANISMS.md). What it takes, what it refuses and what it
   * loses each have their own shape in every voice; the wall that opens after it has its own sound (`secretWall`).
   */
  mechanism(voice: MechanismVoice, act: SimEvents['mechanism']['act'], step: number, part: number, goal: number): void {
    if (act === 'rest' || !this.allow(`mechanism-${act}`, 3, 0.05, 0.8)) return;
    const bus = this.sfxBus;
    if (act === 'solved') {
      // The same rising answer everywhere: it worked, look up.
      for (const [i, f] of [392, 523.25, 783.99].entries()) this.tone(bus, f, 0.9 - i * 0.15, { wave: 'triangle', gain: 0.05, delay: 0.06 + i * 0.09 });
      return;
    }
    if (voice === 'bell') {
      if (act === 'wake') return;
      if (act === 'fade') { this.tone(bus, 98, 0.8, { wave: 'sine', gain: 0.05, endFreq: 92 }); return; }
      if (act === 'wrong') { for (const f of [207.65, 220, 233.08]) this.tone(bus, f, 0.35, { wave: 'triangle', gain: 0.05, endFreq: f * 0.97 }); this.hiss(bus, 0.1, { gain: 0.06, freq: 420 }); return; }
      // Bronze: a strike, its hum and two partials that are not quite in tune. The larger the bell, the lower.
      const f = [293.66, 392, 523.25][part % 3], loud = act === 'part' ? 1 : 0.6;
      this.hiss(bus, 0.03, { gain: 0.07 * loud, freq: 2600, q: 1.5 });
      for (const [k, g, d] of [[1, 0.1, 1.5], [0.5, 0.05, 1.8], [2.4, 0.03, 0.7], [3.76, 0.014, 0.4]] as const) this.tone(bus, f * k, d, { wave: 'sine', gain: g * loud });
    } else if (voice === 'flame') {
      if (act === 'part') { this.hiss(bus, 0.5, { gain: 0.09, freq: 420, endFreq: 1400, q: 0.8, attack: 0.05 }); this.tone(bus, 196 * [1, 1.25, 1.5][Math.min(2, step - 1)], 0.5, { wave: 'triangle', gain: 0.05, attack: 0.04 }); }
      else if (act === 'fade') { this.hiss(bus, 0.09, { gain: 0.14, freq: 2600, endFreq: 900, q: 0.8 }); this.tone(bus, 147, 0.34, { wave: 'triangle', gain: 0.06, endFreq: 73, delay: 0.05 }); this.hiss(bus, 0.7, { gain: 0.05, type: 'highpass', freq: 5200, attack: 0.2, delay: 0.12 }); }
      else this.hiss(bus, 0.7, { gain: 0.03, freq: 900, q: 6, attack: 0.3 });
    } else if (voice === 'winch') {
      if (act === 'part') {
        // Each tooth is tighter than the last.
        const k = step / Math.max(1, goal);
        this.tone(bus, 118 + k * 60, 0.24, { wave: 'sawtooth', gain: 0.03, endFreq: 150 + k * 90, filter: 800, attack: 0.05 });
        for (const t of [0, 0.09, 0.18]) this.hiss(bus, 0.025, { gain: 0.1, freq: 1700 + k * 900, q: 4, delay: t });
        this.tone(bus, 82, 0.12, { wave: 'triangle', gain: 0.1, endFreq: 56, delay: 0.2 });
      } else if (act === 'fade') { this.hiss(bus, 0.03, { gain: 0.07, freq: 1200, q: 4 }); this.tone(bus, 74, 0.1, { wave: 'triangle', gain: 0.07, endFreq: 52 }); }
      else for (const t of [0, 0.14]) this.hiss(bus, 0.06, { gain: 0.05, freq: 2300, q: 6, delay: t });
    } else if (voice === 'rune') {
      if (act === 'part') { this.hiss(bus, 0.16, { gain: 0.09, type: 'lowpass', freq: 420 }); this.tone(bus, [440, 554.37, 659.25][Math.min(2, step - 1)], 0.6, { wave: 'triangle', gain: 0.05, delay: 0.08 }); }
      else if (act === 'wrong') { this.tone(bus, 311, 0.4, { wave: 'triangle', gain: 0.06, endFreq: 233 }); this.hiss(bus, 0.2, { gain: 0.07, type: 'lowpass', freq: 500, delay: 0.1 }); }
      else if (act === 'wake') for (const t of [0, 0.1, 0.19]) this.hiss(bus, 0.2, { gain: 0.06, type: 'lowpass', freq: 380, delay: t });
    } else {
      if (act === 'part') { this.tone(bus, 130, 2.2, { wave: 'sine', gain: 0.07, endFreq: 196, attack: 0.5 }); for (const [i, f] of [990, 1320, 1480].entries()) this.tone(bus, f, 0.5, { wave: 'sine', gain: 0.018, delay: 0.5 + i * 0.6 }); }
      else if (act === 'fade') for (const [i, t] of [0, 0.08, 0.15].entries()) { this.hiss(bus, 0.05, { gain: 0.09, freq: 1500 - t * 3000, q: 3, delay: t }); this.tone(bus, 660 - i * 110, 0.12, { wave: 'sine', gain: 0.045, endFreq: 440 - i * 80, delay: t }); }
      else this.tone(bus, 660, 0.9, { wave: 'sine', gain: 0.02, endFreq: 742, attack: 0.3 });
    }
  }

  /** Something left along the way, read: what it is is heard first, then two soft notes for the page it opens. */
  trace(kind: TraceKind): void {
    if (!this.allow('trace', 1, 0.4, 1.6)) return;
    const bus = this.sfxBus;
    if (kind === 'message') for (const t of [0, 0.09, 0.15, 0.27]) this.hiss(bus, 0.05, { gain: 0.05, freq: 4200, endFreq: 3000, q: 3, delay: t });
    else if (kind === 'record') { this.hiss(bus, 0.26, { gain: 0.07, freq: 1800, endFreq: 4600, q: 0.9, attack: 0.07 }); this.hiss(bus, 0.09, { gain: 0.05, freq: 700, q: 1.2, delay: 0.27 }); }
    else if (kind === 'keepsake') { this.tone(bus, 1318.5, 0.5, { wave: 'sine', gain: 0.03 }); this.tone(bus, 1975.5, 0.4, { wave: 'sine', gain: 0.012, delay: 0.03 }); }
    else if (kind === 'echo') { this.hiss(bus, 0.9, { gain: 0.05, freq: 520, endFreq: 1300, q: 2.6, attack: 0.35 }); this.tone(bus, 415.3, 1.1, { wave: 'sine', gain: 0.03, attack: 0.3, endFreq: 466.2 }); }
    else { this.tone(bus, 98, 0.7, { wave: 'triangle', gain: 0.12, endFreq: 92 }); this.hiss(bus, 0.2, { gain: 0.03, freq: 420, q: 1.4 }); }
    const late = kind === 'echo' ? 0.75 : 0.34;
    this.tone(bus, 493.9, 0.7, { wave: 'triangle', gain: 0.035, attack: 0.04, delay: late });
    this.tone(bus, 740, 0.9, { wave: 'triangle', gain: 0.028, attack: 0.05, delay: late + 0.16 });
  }

  /** A shrine takes its price and answers, in time with `poseShrine` (render/shrines.ts): the drop, then each world's own way. */
  offering(voice: ShrineVoice): void {
    if (!this.allow('offering', 1, 0.5, 1.6)) return;
    const bus = this.sfxBus;
    // The hero's side of it is the same everywhere: a heartbeat, and something falling.
    this.tone(bus, 62, 0.22, { wave: 'sine', gain: 0.2, endFreq: 44 });
    this.tone(bus, 880, 0.16, { wave: 'sine', gain: 0.03, endFreq: 420, delay: 0.16 });
    if (voice === 'root') {
      for (const [i, t] of [0.32, 0.46, 0.6].entries()) {
        this.hiss(bus, 0.22, { gain: 0.06, freq: 380 + i * 90, endFreq: 720 + i * 130, q: 2.4, attack: 0.06, delay: t });
        this.tone(bus, [523.25, 622.25, 783.99][i], 0.5, { wave: 'triangle', gain: 0.03, attack: 0.05, delay: t + 0.12 });
      }
    } else if (voice === 'bone') {
      this.hiss(bus, 0.34, { gain: 0.06, freq: 500, endFreq: 1100, q: 3, attack: 0.08, delay: 0.26 });
      for (const [i, t] of [0.45, 0.65, 0.81].entries()) { this.hiss(bus, 0.03, { gain: 0.1, freq: 1500 - i * 200, q: 4, delay: t }); this.tone(bus, 207.65 * [1, 1.2, 0.75][i], 0.7, { wave: 'sine', gain: 0.055, attack: 0.05, delay: t }); }
    } else if (voice === 'iron') {
      this.tone(bus, 240, 0.4, { wave: 'sawtooth', gain: 0.02, endFreq: 150, filter: 900, attack: 0.1, delay: 0.34 });
      for (const t of [0.4, 0.5, 0.58, 0.64]) this.hiss(bus, 0.03, { gain: 0.06, freq: 2100, q: 5, delay: t });
      this.tone(bus, 92, 0.4, { wave: 'triangle', gain: 0.16, endFreq: 56, delay: 0.74 });
      this.tone(bus, 740, 0.6, { wave: 'triangle', gain: 0.025, delay: 0.76 });
    } else if (voice === 'pen') {
      // Three strokes and a full stop.
      for (const t of [0.22, 0.44, 0.65]) this.hiss(bus, 0.17, { gain: 0.05, freq: 3400, endFreq: 2300, q: 2.2, attack: 0.03, delay: t });
      this.tone(bus, 659.25, 0.5, { wave: 'triangle', gain: 0.045, delay: 0.83 });
      this.tone(bus, 987.77, 0.6, { wave: 'triangle', gain: 0.03, delay: 0.88 });
    } else {
      this.tone(bus, 110, 0.55, { wave: 'sine', gain: 0.09, endFreq: 220, attack: 0.3, delay: 0.2 });
      this.hiss(bus, 0.05, { gain: 0.1, freq: 1900, q: 2, delay: 0.65 });
      for (const [i, f] of [987.77, 1318.5, 1479.98].entries()) this.tone(bus, f, 0.8 - i * 0.15, { wave: 'sine', gain: 0.03, delay: 0.66 + i * 0.03 });
    }
  }

  loot(rarityIndex: number): void {
    if (!this.allow('loot', 3, 0.05, 0.6)) return;
    const notes = [0, 4, 7, 11, 14].slice(0, 2 + rarityIndex);
    for (const [i, n] of notes.entries()) this.tone(this.uiBus, 440 * Math.pow(2, n / 12), 0.45, { wave: 'triangle', gain: 0.06, delay: i * 0.06 });
    // From rare up the last note is held, with its octave over it: heard before the name is read.
    if (rarityIndex >= 2) this.tone(this.uiBus, 880 * Math.pow(2, notes.at(-1)! / 12), 0.7 + rarityIndex * 0.2, { wave: 'sine', gain: 0.035, attack: 0.05, delay: notes.length * 0.06 });
  }

  /**
   * A chest opening, in time with what is seen (render/chest.ts): the knock, the lock giving at 0.14 s, the thing itself
   * moving from 0.24 to 0.5, and the light let out, brighter the rarer it is. `tied`: thread is cut first.
   */
  chest(rarityIndex: number, voice: ChestVoice, tied = false): void {
    if (!this.allow('chest', 1, 0.2, 1)) return;
    const bus = this.sfxBus;
    if (tied) for (const [i, f] of [1980, 1480, 990].entries()) this.tone(bus, f, 0.12, { wave: 'triangle', gain: 0.045, endFreq: f * 0.6, delay: 0.05 + i * 0.025 });
    this.tone(bus, 120, 0.12, { wave: 'triangle', gain: 0.16, endFreq: 70 });
    this.hiss(bus, 0.06, { gain: 0.09, type: 'bandpass', freq: 520, q: 1.2 });
    switch (voice) {
      case 'wood': // Resin cracks, high and dry; the lid creaks up.
        this.hiss(bus, 0.07, { gain: 0.13, type: 'highpass', freq: 2600, delay: 0.14 });
        this.tone(bus, 1500, 0.09, { wave: 'triangle', gain: 0.05, endFreq: 620, delay: 0.14 });
        this.tone(bus, 96, 0.3, { wave: 'sawtooth', gain: 0.05, filter: 620, endFreq: 178, attack: 0.05, delay: 0.24 });
        break;
      case 'stone': // Wax breaks, the slab grinds, then knocks on the floor.
        this.hiss(bus, 0.05, { gain: 0.09, type: 'bandpass', freq: 1500, q: 1.5, delay: 0.14 });
        this.hiss(bus, 0.26, { gain: 0.17, type: 'lowpass', freq: 420, endFreq: 260, attack: 0.03, delay: 0.24 });
        this.hiss(bus, 0.24, { gain: 0.05, type: 'bandpass', freq: 1150, endFreq: 760, q: 3, delay: 0.25 });
        this.tone(bus, 66, 0.26, { wave: 'sine', gain: 0.2, endFreq: 40, delay: 0.52 });
        this.hiss(bus, 0.08, { gain: 0.1, type: 'lowpass', freq: 900, delay: 0.52 });
        break;
      case 'steel': // Four bolts, one after the other, and the leaves ring out.
        for (const i of [0, 1, 2, 3]) { this.tone(bus, 760 + i * 95, 0.05, { wave: 'square', gain: 0.035, endFreq: 420, delay: 0.05 + i * 0.045 }); this.hiss(bus, 0.03, { gain: 0.07, type: 'highpass', freq: 2400, delay: 0.05 + i * 0.045 }); }
        this.hiss(bus, 0.2, { gain: 0.06, type: 'bandpass', freq: 1700, endFreq: 2900, q: 5, attack: 0.04, delay: 0.25 });
        for (const f of [523, 784, 1109]) this.tone(bus, f, 0.5, { wave: 'sine', gain: 0.02, delay: 0.5 });
        break;
      case 'rune': // The rings turn up to pitch and stop dead; stone comes apart without weight.
        this.tone(bus, 196, 0.32, { wave: 'triangle', gain: 0.07, endFreq: 588, attack: 0.04, delay: 0.02 });
        this.tone(bus, 1176, 0.1, { wave: 'triangle', gain: 0.05, delay: 0.34 });
        for (const [i, n] of [0, 5, 9, 14].entries()) this.tone(bus, 440 * Math.pow(2, n / 12), 0.4, { wave: 'sine', gain: 0.028, delay: 0.3 + i * 0.035 });
        break;
      case 'glass': // It folds the wrong way: every sound comes in backwards, one side after the other.
        for (const i of [0, 1, 2, 3]) this.tone(bus, 620 + i * 210, 0.15, { wave: 'sine', gain: 0.05, endFreq: 1150 + i * 330, attack: 0.12, delay: 0.17 + i * 0.045 });
        this.tone(bus, 220, 0.5, { wave: 'sine', gain: 0.08, endFreq: 55, attack: 0.2, delay: 0.2 });
        this.hiss(bus, 0.3, { gain: 0.05, type: 'bandpass', freq: 5200, endFreq: 1800, q: 6, attack: 0.2, delay: 0.2 });
        break;
      case 'iron':
        this.hiss(bus, 0.07, { gain: 0.13, type: 'highpass', freq: 1700, delay: 0.14 });
        this.tone(bus, 640, 0.09, { wave: 'square', gain: 0.05, endFreq: 380, delay: 0.14 });
        this.tone(bus, 150, 0.3, { wave: 'sawtooth', gain: 0.05, filter: 620, endFreq: 260, attack: 0.05, delay: 0.24 });
    }
    if (voice === 'wood' || voice === 'iron' || voice === 'steel') this.tone(bus, 84, 0.16, { wave: 'sine', gain: 0.13, endFreq: 58, delay: 0.5 });
    this.tone(bus, 392 * Math.pow(2, (rarityIndex * 2) / 12), 0.6, { wave: 'sine', gain: 0.045, endFreq: 784 * Math.pow(2, (rarityIndex * 2) / 12), attack: 0.16, delay: 0.26 });
  }

  /** Gold is thrown: a few coins say nothing yet, a handful is shaken out, a hoard pours. The coins ring as they land. */
  goldSpill(tier: number): void {
    if (tier === 0 || !this.allow('gold-spill', 1, 0.12, 0.5)) return;
    const hoard = tier === 2;
    this.hiss(this.sfxBus, hoard ? 0.42 : 0.2, { gain: hoard ? 0.085 : 0.045, type: 'highpass', freq: 3400, endFreq: 5200, attack: 0.02 });
    if (!hoard) return;
    this.tone(this.sfxBus, 98, 0.22, { wave: 'sine', gain: 0.12, endFreq: 62 });
    for (let i = 0; i < 5; i++) this.tone(this.sfxBus, 1900 + ((i * 677) % 1500), 0.13, { wave: 'sine', gain: 0.026, delay: 0.06 + i * 0.05 });
  }

  /** What an elite leaves: two notes over the fall. A boss: the same two, opened into the chord they belonged to. */
  spoils(tier: 'elite' | 'boss'): void {
    if (!this.allow('spoils', 1, 0.2, 1.4)) return;
    const boss = tier === 'boss', notes = boss ? [0, 7, 12, 16, 19, 24] : [7, 12];
    for (const [i, n] of notes.entries()) this.tone(this.uiBus, 294 * Math.pow(2, n / 12), boss ? 1.5 - i * 0.1 : 0.4, { wave: i < 2 ? 'triangle' : 'sine', gain: boss ? 0.055 : 0.05, attack: 0.02, delay: i * (boss ? 0.075 : 0.07) });
    if (boss) this.tone(this.sfxBus, 73, 1.2, { wave: 'sine', gain: 0.14, endFreq: 55, attack: 0.03 });
  }

  /** Something dropped touches the floor. Many coins make a shower, never a wall of sound. */
  land(kind: PickupKind): void {
    if (kind === 'gold') {
      if (!this.allow('coin-land', 3, 0.028, 0.16)) return;
      const f = 2300 + Math.random() * 1500;
      this.tone(this.sfxBus, f, 0.1, { wave: 'sine', gain: 0.028 });
      this.tone(this.sfxBus, f * 1.47, 0.06, { wave: 'sine', gain: 0.016 });
      this.tone(this.sfxBus, f * 1.04, 0.07, { wave: 'sine', gain: 0.012, delay: 0.19 });
    } else if (this.allow('drop-land', 2, 0.05, 0.2)) this.tone(this.sfxBus, 420, 0.12, { wave: 'sine', gain: 0.04, endFreq: 250 });
  }

  /** Hero-trait cues (procedural, voice-limited like every other SFX). Frequent kinds stay quiet. */
  trait(kind: TraitEventKind, value: number): void {
    if (!this.ready) return;
    switch (kind) {
      case 'threadPull':
        if (!this.allow('trait-pull', 2, 0.05, 0.2)) return;
        this.tone(this.sfxBus, 1760, 0.08, { wave: 'sine', gain: 0.035, endFreq: 2350 });
        break;
      case 'threadRecharge':
        for (const [i, n] of [0, 7].entries()) this.tone(this.uiBus, 784 * Math.pow(2, n / 12), 0.18, { wave: 'triangle', gain: 0.045, delay: i * 0.05 });
        break;
      case 'chainBind':
        if (!this.allow('trait-bind', 2, 0.06, 0.25)) return;
        this.tone(this.sfxBus, 220, 0.1, { wave: 'square', gain: 0.05, filter: 1600, endFreq: 180 });
        this.hiss(this.sfxBus, 0.08, { gain: 0.05, type: 'bandpass', freq: 4200, q: 6 });
        break;
      case 'chainShare':
        if (!this.allow('trait-share', 2, 0.08, 0.3)) return;
        this.tone(this.sfxBus, 880, 0.07, { wave: 'triangle', gain: 0.03 });
        break;
      case 'bloodPrice':
        if (!this.allow('trait-blood', 2, 0.1, 0.3)) return;
        this.tone(this.sfxBus, 110, 0.18, { wave: 'sine', gain: 0.1, endFreq: 70 });
        this.hiss(this.sfxBus, 0.12, { gain: 0.05, type: 'lowpass', freq: 500 });
        break;
      case 'bloodHeal':
        for (const [i, n] of [0, 5].entries()) this.tone(this.uiBus, 330 * Math.pow(2, n / 12), 0.25, { wave: 'sine', gain: 0.05, delay: i * 0.06 });
        break;
      case 'starAligned':
        this.tone(this.uiBus, 1046 * Math.pow(2, (value - 1) * 4 / 12), 0.35, { wave: 'sine', gain: 0.04 });
        break;
      case 'starsSpent':
        for (let i = 0; i < Math.min(3, value); i++) this.tone(this.sfxBus, 1318 * Math.pow(2, i * 5 / 12), 0.25, { wave: 'triangle', gain: 0.04, delay: i * 0.035 });
        break;
      case 'gravityTurn':
        this.hiss(this.sfxBus, 0.3, { gain: 0.12, type: 'bandpass', freq: 3000, endFreq: 400, q: 2 });
        this.tone(this.sfxBus, 90, 0.35, { wave: 'sawtooth', gain: 0.06, filter: 600, endFreq: 60 });
        break;
      case 'fusionReady':
        for (const [i, n] of [0, 7].entries()) this.tone(this.uiBus, 392 * Math.pow(2, n / 12), 0.3, { wave: 'sine', gain: 0.035, delay: i * 0.08 });
        break;
      case 'hybridWeave':
        for (const n of [0, 7, 12]) this.tone(this.sfxBus, 392 * Math.pow(2, n / 12), 0.45, { wave: 'triangle', gain: 0.04, attack: 0.02 });
        break;
      default:
        break;
    }
  }

  // ------------------------------------------------------------------ UI SFX
  ui(kind: 'hover' | 'confirm' | 'back' | 'error' | 'open'): void {
    if (!this.allow(`ui-${kind}`, 2, 0.03, 0.15)) return;
    switch (kind) {
      case 'hover': this.tone(this.uiBus, 1800, 0.04, { wave: 'sine', gain: 0.025 }); break;
      case 'confirm': this.tone(this.uiBus, 880, 0.09, { wave: 'triangle', gain: 0.06 }); this.tone(this.uiBus, 1320, 0.12, { wave: 'triangle', gain: 0.05, delay: 0.05 }); break;
      case 'back': this.tone(this.uiBus, 660, 0.1, { wave: 'triangle', gain: 0.05, endFreq: 440 }); break;
      case 'error': this.tone(this.uiBus, 150, 0.16, { wave: 'square', gain: 0.06, filter: 900 }); break;
      case 'open': this.hiss(this.uiBus, 0.2, { gain: 0.05, freq: 1200, endFreq: 3000 }); break;
    }
  }

  stinger(win: boolean): void {
    const seq = win ? [0, 4, 7, 12, 16] : [12, 8, 5, 0];
    for (const [i, n] of seq.entries()) this.tone(this.uiBus, (win ? 392 : 220) * Math.pow(2, n / 12), win ? 0.6 : 0.8, { wave: 'triangle', gain: 0.07, delay: i * (win ? 0.11 : 0.22) });
  }
}
