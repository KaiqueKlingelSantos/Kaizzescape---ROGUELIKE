import { shrineLook } from '../data/shrines';
import '@fontsource/cinzel/600.css';
import '@fontsource/cinzel/700.css';
import '@fontsource/inter/400.css';
import '@fontsource/inter/600.css';
import '@fontsource/inter/800.css';
import '@fontsource/eb-garamond/500.css';
import '@fontsource/eb-garamond/500-italic.css';
import '@fontsource/eb-garamond/600.css';
import '@fontsource/eb-garamond/600-italic.css';
import '../ui/styles.css';
import '../ui/chronicles/chronicles.css';
import '../ui/opening.css';
import { AudioEngine } from '../audio/audio';
import { ECONOMY } from '../data/balance';
import { CHARACTER_BY_ID } from '../data/characters';
import { bossTitleOf, getEnemy } from '../data/enemies';
import { Autopilot } from '../dev/autopilot';
import { Stage } from '../dev/stage';
import { CastHold } from '../input/castHold';
import { cloneBindings, InputManager } from '../input/input';
import { PAD_AIM, padAim } from '../input/padAim';
import { enterSeam, seamOpen, takeNews, traversalOpen } from '../meta/hearth';
import { characterUnlocked } from '../meta/progression';
import { dressAtHome, makeExpeditionRun, makeHearthRun, makeTraversalRun, resumeRun, settleOpenRun, settleRun } from '../meta/runSetup';
import type { SavedNotes } from '../save/openRun';
import { NoticeScreen, onlyTouch, pointersAtHand } from '../ui/notice';
import { Coach } from './coach';
import { FaultWatch } from './faults';
import { desktopBridge } from '../platform/desktop';
import { NullPlatform, type PlatformServices } from '../platform/platform';
import { HERO_ASSET_BY_CHARACTER, HERO_ASSETS } from '../data/heroAssets';
import { HEARTH_STATION_BY_ID, TRAVERSAL } from '../data/hearth';
import { RELICS } from '../data/relics';
import { browserDelay, browserFetchBytes, HeroAssetLoader, heroAssetMode } from '../render/heroAssetLoader';
import { HeroFigure } from '../render/heroFigure';
import { WornLoader } from '../render/wornLoader';
import { forgetWorn, paintWorn, wornUnder } from '../render/wornGear';
import { GEAR_FILE, parseGearFile } from '../render/gearFile';
import { gearAuthored, useGearFile } from '../render/gearModels';
import { HeroLineupView } from '../render/heroLineup';
import { GameRenderer } from '../render/renderer';
import { StepBlend } from '../render/stepBlend';
import { WorldView, type FeelSettings } from '../render/worldView';
import { defaultProfile, freshProgress, readCopy, SaveStore, withProgress, type AutoQualityState, type KeyValueStore, type Profile } from '../save/save';
import { AutoQuality, type Place, type Verdict } from './autoQuality';
import { activeRunPlan, RUN_PLAN, type FloorPlan } from '../data/runPlan';
import { nextFloorWorld, worldForRun } from '../sim/floorFlow';
import { RunState } from '../sim/run';
import type { Interactable } from '../sim/types';
import { EMPTY_INPUT, World, type SimInput } from '../sim/world';
import { DamageNumbers } from '../ui/damageNumbers';
import { h, ScreenStack, type Screen } from '../ui/dom';
import { Hud } from '../ui/hud';
import { contentName, detectLanguage, formatNumber, setLanguage, t } from '../ui/i18n';
import { LoomScreen } from '../ui/loom';
import { MapScreen } from '../ui/map';
import { CharacterSelect, ChoiceScreen, loomPadHint, MainMenu, PauseScreen, ResultScreen, SettingsScreen, ShrineScreen } from '../ui/menus';
import { downloadText, type ProgressCopy } from '../ui/progressCopy';
import { PathScreen } from '../ui/path';
import { echoQuote, EventScreen } from '../ui/events';
import { FusionScreen } from '../ui/fusion';
import type { GearItem } from '../sim/gearItems';
import { GearFindScreen } from '../ui/gearFind';
import { seamKitText, SeamScreen, VendorScreen } from '../ui/hearthScreens';
import { SeedScreen } from '../ui/seedScreen';
import { chapterOf } from '../narrative/chapters';
import { briefBook, markRead, opensBook, pendingReveals } from '../narrative/progress';
import type { ChapterDef, HeroChapter } from '../narrative/types';
import { BookScreen, type BookOptions } from '../ui/chronicles/book';
import { CodexScreen, type CodexShelf } from '../ui/chronicles/codex';
import { chapterName } from '../ui/chronicles/pages';
import { startPassage, type Passage } from '../ui/chronicles/passage';
import { HeroRevealScreen } from '../ui/chronicles/reveal';
import { boughtText, seamTargetName } from '../ui/hearthText';
import { SanctumScreen, type SanctumTab } from '../ui/sanctum';
import type { HeroPortrayal, UiContext } from '../ui/context';
import { readingSizes, uiRootPx } from '../ui/scale';
import { HEARTH_LOOK, UI_TOKENS } from '../data/artDirection';
import { AudioBinder, musicOf } from './audioBinder';
import { RunTracker } from './runTracker';
import { PerfOverlay } from '../dev/perfOverlay';
import { DRAW_BUDGET, TRIANGLE_BUDGET, type QualityPreset } from '../data/quality';
import { PIECES } from '../render/kits/shelves';
import { CreditsScreen } from '../ui/credits';
import { needsWarning, openWarning } from '../ui/warning';
import { openingPlays } from '../data/opening';
import { OpeningDirector } from './openingDirector';
import type { Shot, View } from './openingShots';
import { createBrowserPlaytest, groupFromUrl } from '../playtest/browser';
import type { RunEndHow } from '../playtest/recorder';
import type { Phase } from '../playtest/schema';
import { openConsent, playtestRows, RecordingBadge, type PlaytestUi } from '../playtest/ui';

/** Per frame, how long pieces of the next floor may be carved ahead under an open screen: a share of the frame, so a slow machine is done as soon. */
const CARVE = { least: 5, share: 0.35 } as const;

/**
 * Composition root and game-flow state machine (menu → Hearth → expedition → results → Hearth). Owns the fixed-step loop:
 * the simulation advances at exactly 60 Hz (accumulator) while rendering runs at display rate.
 */
const VERSION = __APP_VERSION__;
const DT = 1 / 60;
/** How long a portal flares before its chronicle opens over it. */
const PORTAL_ANSWER_MS = 420;

type AppState = 'menu' | 'run' | 'results';

interface Session {
  world: World;
  view: WorldView;
  demo: boolean;
  tracker: RunTracker | null;
  binder: AudioBinder | null;
  pilot: Autopilot | null;
  endTimer: number;
  /** Counts down after the exit portal of a non-final floor; at zero the next floor starts. */
  floorTimer: number;
  ended: boolean;
  unsubs: Array<() => void>;
  /** The tracker's counters as this floor began (what "Continue" goes back to). */
  floorNotes: SavedNotes | null;
  /** A shot of the opening: the world moves by itself, under the shot's camera. */
  film: Shot | null;
}

class LocalStore implements KeyValueStore {
  private readonly fallback = new Map<string, string>();
  getItem(key: string): string | null {
    try { return window.localStorage.getItem(key); } catch { return this.fallback.get(key) ?? null; }
  }
  setItem(key: string, value: string): void {
    try { window.localStorage.setItem(key, value); } catch { this.fallback.set(key, value); throw new Error('storage unavailable'); }
  }
  removeItem(key: string): void {
    try { window.localStorage.removeItem(key); } catch { this.fallback.delete(key); }
  }
}

/** The desktop shell around the page (`desktop/`), or null in a browser. */
const desktop = desktopBridge();
const params = new URLSearchParams(location.search);
/** The test tools. The public build leaves them out, whatever the address says (docs/specs/PROGRESS_COPY_AND_PAGE_SAFETY.md, rule 6). */
const DEBUG = import.meta.env.DEV || (import.meta.env.MODE !== 'public' && params.has('debug'));
/** Playtest recorder (docs/playtest/SPEC.md): only in `vite build --mode playtest`. A normal build drops the code. */
const playtest = import.meta.env.MODE === 'playtest' ? createBrowserPlaytest(VERSION, DEBUG) : null;

class App implements UiContext {
  readonly version = VERSION;
  readonly input: InputManager;
  readonly stack: ScreenStack;
  readonly quit = desktop && (() => desktop.quit());
  readonly window = desktop?.window ?? null;
  private readonly playtestUi: PlaytestUi | null = playtest && {
    playtest, stack: undefined as unknown as ScreenStack, profile: () => this.profile, toast: (text, warn) => this.hud.toast(text, warn ? 'warn' : 'good'),
    newParticipant: () => {
      const group = playtest.group;
      playtest.close(); // first: the reset below must not be recorded as the previous person's
      this.resetProgress(false);
      playtest.newParticipant();
      this.warn(() => this.playOpening(() => openConsent(this.playtestUi!, group)));
    },
  };
  readonly playtestSettings = this.playtestUi && ((refresh: (focusId?: string) => void) => playtestRows(this.playtestUi!, refresh));
  private readonly playtestBadge = playtest && new RecordingBadge();
  private playtestPhase: Phase = 'menu';
  /** Waiting for a hero file. */
  private playtestLoading = false;
  /** The pause menu is open, or a screen opened from it. */
  private playtestPaused = false;
  /** Teaches the controls while the player plays (docs/specs/ONBOARDING.md). */
  private readonly coach = new Coach(() => this.profile.lessons, () => this.saveProfile());
  profile: Profile;
  private readonly renderer: GameRenderer;
  private readonly audio = new AudioEngine();
  private readonly saves = new SaveStore(desktop?.saves ?? new LocalStore());
  private readonly platform: PlatformServices = new NullPlatform();
  private hud: Hud;
  private readonly numbers: DamageNumbers;
  private state: AppState = 'menu';
  private session: Session | null = null;
  /** The hero select's 3D stage (spec D12): shown instead of a session while the select is open. */
  private lineup: HeroLineupView | null = null;
  /** The menu backdrop holds its first framing (prefers-reduced-motion), read once when the backdrop starts. */
  private backdropStill = false;
  /** App time when the menu backdrop started: each visit to the menu opens on the same first framing. */
  private backdropStart = 0;
  /**
   * Authored hero files (CHARACTER_ASSET_PIPELINE.md §10): requested when the select opens or a run starts, never at
   * boot. Debug builds honor `?heroAsset=off|fail` and log why a file was not used.
   */
  private readonly heroAssets = new HeroAssetLoader({
    mode: DEBUG ? heroAssetMode(location.search) : 'on',
    baseUrl: import.meta.env.BASE_URL,
    fetchBytes: browserFetchBytes,
    // The glTF loader is its own chunk, fetched with the first hero file (never at boot).
    parse: async (entry, data) => (await import('../render/heroAssetParse')).parseHeroTemplate(entry, data),
    warn: DEBUG ? (m) => console.warn(m) : () => {},
    delay: browserDelay,
  });
  /** The models of weapons and equipment (`render/gearFile.ts`), asked for with the first hero; without them simple forms stand in. */
  private gearFile: Promise<void> | null = null;
  private requestGear(): Promise<void> {
    this.gearFile ??= browserFetchBytes(`${import.meta.env.BASE_URL}${GEAR_FILE}`).then((b) => useGearFile(parseGearFile(b)))
      .catch((e) => { this.gearFile = null; if (DEBUG) console.warn(`gear file not used: ${e instanceof Error ? e.message : String(e)}`); });
    return this.gearFile;
  }
  /** What the hero can wear, cut to that hero (render/wornGear.ts): asked for with the hero who sets out. */
  private readonly clothes = new WornLoader({ baseUrl: import.meta.env.BASE_URL, fetchBytes: browserFetchBytes, paint: paintWorn, forget: forgetWorn, warn: DEBUG ? (m) => console.warn(m) : () => {} });
  /** Only the latest run start goes ahead (a second click while a hero file loads replaces the first). */
  private runStartToken = 0;
  private readonly castHold = new CastHold();
  /** Visits to each keeper since the last journey: each one says the next thing (narrative/voices.ts). */
  private visits = { forge: 0, peddler: 0 };
  /** The picture between a chronicle's last page and the floor it opens on, while it covers the window. */
  private passage: Passage | null = null;
  /** The canvas was cleared by a resize: draw the next frame even behind a book. */
  private redraw = true;
  private acc = 0;
  /** What stands between two steps on a screen that is not in time with them. */
  private readonly blend = new StepBlend();
  private last = performance.now();
  private time = 0;
  private menuCharacter = 'char.kaizz';
  private readonly aim = { x: 0, y: 0 };
  private aimDir = { x: 0, y: 1 };
  private readonly simInput: SimInput = { ...EMPTY_INPUT };
  private timeScale = DEBUG ? Math.max(0.25, Math.min(8, Number(params.get('speed') ?? 1) || 1)) : 1;
  private language: string;
  /** The UI's root font size (px), from the window's height and the UI scale. */
  private rootPx = 16;
  private readonly faults = new FaultWatch();
  private faultsLogged = 0;
  /** Nothing works any more and the player has been told: no more frames. */
  private dead = false;
  private videoLost = false;
  private frames = 0;
  private fpsTime = 0;
  fps = 0;
  /** Debug-only capture stage (see src/dev/stage.ts); null in normal builds. */
  /** Debug performance overlay: dev server or `?debug=1` builds only; shown at start with `&perf=1`, toggled with F3. */
  private readonly perf: PerfOverlay | null = DEBUG ? new PerfOverlay(document.body, {
    quality: () => this.profile.settings.quality,
    counters: () => this.renderer.counters(),
    particles: () => {
      const v = this.session?.view;
      return v ? { alive: v.particles.alive, capacity: v.particles.capacity } : null;
    },
  }, params.has('perf')) : null;
  readonly stage: Stage | null = DEBUG ? new Stage({
    currentWorld: () => (this.session && !this.session.demo ? this.session.world : null),
    stepOnce: (input) => this.stepOnce(input),
    snapCamera: () => { const w = this.session?.world; if (w) this.renderer.iso.snap(w.player.x, w.player.y); },
    setHudVisible: (v) => this.hud.setVisible(v),
    startRun: (id) => { this.coach.quiet = !params.has('lessons'); return this.startRun(id); },
    startHearth: (id) => { this.coach.quiet = !params.has('lessons'); return this.startHearth(id); },
    loadHero: (id) => Promise.all([this.heroAssets.request(id), this.requestGear(), this.clothes.request(id)]).then(([t]) => t !== null),
    openScreen: (name) => { if (name === 'loom') this.openLoom(); else if (name === 'map') this.openMap(); else this.openPause(); },
    setQuality: (q) => { this.profile.settings.quality = q; this.applySettings(); },
    setSettings: (patch) => { Object.assign(this.profile.settings, patch); this.applySettings(); },
    setZoom: (k) => { if (this.session) this.session.view.zoomHeld = true; this.renderer.iso.setZoom(k); },
    lookAt: (x, y) => this.renderer.iso.snap(x, y),
    bones: (id, names) => this.session?.view?.entities.bones(id, names) ?? {},
  }) : null;

  constructor(canvas: HTMLCanvasElement, uiRoot: HTMLElement) {
    this.renderer = new GameRenderer(canvas);
    this.input = new InputManager(canvas);
    this.profile = this.saves.load(detectLanguage());
    this.language = this.profile.settings.language;
    const lastHero = this.profile.lastCharacter;
    if (lastHero && characterUnlocked(this.profile, lastHero)) this.menuCharacter = lastHero;
    this.stack = new ScreenStack(uiRoot, (k) => this.audio.ui(k));
    if (this.playtestUi) this.playtestUi.stack = this.stack;
    const dmgLayer = h('div', { class: 'dmg-layer' });
    uiRoot.append(dmgLayer);
    this.numbers = new DamageNumbers(dmgLayer);
    this.hud = new Hud(this.input);
    this.hud.knows = () => this.profile;
    uiRoot.append(this.hud.root, this.hud.toastLayer);
    if (this.playtestBadge) uiRoot.append(this.playtestBadge.root);
    this.input.onUiNav = (n) => {
      if (this.stack.size > 0 && !this.input.rebinding) {
        this.stack.nav(n);
        // Escape is both UI "back" and the pause key: a press that closed a screen must not also pause.
        if (n === 'back') this.input.consume('pause');
      }
    };
    this.input.onUiScroll = (f) => {
      if (this.stack.size > 0 && !this.input.rebinding) this.stack.scroll(f);
    };
    this.input.onDeviceChange = () => { this.hud.refreshHints(); this.opening?.screen.refreshKeys(); };
    // A pad that dies mid-fight must not leave the hero standing there.
    this.input.onPadLost = () => { if (this.state === 'run' && this.stack.size === 0) this.openPause(); };
    this.input.onPadPress = () => { unlock(); playtest?.input('pad'); };
    const unlock = () => {
      if (this.audio.ready) return;
      this.audio.unlock();
      this.audio.applyVolumes(this.profile.settings);
      this.audio.setMono(this.profile.settings.mono);
      if (this.opening) this.opening.heard();
      else if (this.session?.binder) this.session.binder.apply();
      else this.audio.setMusic({ ...musicOf('biome.hearth'), state: 'menu' });
    };
    window.addEventListener('pointerdown', unlock, true);
    window.addEventListener('keydown', unlock, true);
    window.addEventListener('resize', () => this.resize());
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && this.state === 'run' && this.stack.size === 0) this.openPause();
      // The picture stops with the page; the music must not go on without it.
      if (this.opening) this.audio.hold(document.hidden);
    });
    // A window that loses the focus stays in sight, so the page is not "hidden": alt-tab must pause all the same.
    this.window?.onBlur(() => { if (this.state === 'run' && this.stack.size === 0) this.openPause(); });
    this.window?.onChange(() => { if (this.stack.top instanceof SettingsScreen) this.stack.top.refreshWindow(); });
    // Closing or reloading the page mid-run keeps the journey open: the menu offers to continue it, or pays it (UX-2).
    const leaving = () => {
      const s = this.session;
      if (this.state === 'run' && s && !s.demo && !s.world.hub && !s.ended) {
        if (s.world.gameOver || s.world.victory) this.finishRun(s.world.victory, 'closed');
        else this.closeForLater();
      }
      playtest?.close(); // after the run has ended
    };
    window.addEventListener('pagehide', leaving);
    this.window?.onClose(leaving);
    // The browser may bring the same page back, after its journey was put away: to the menu, which offers it.
    window.addEventListener('pageshow', (e) => { if (e.persisted && this.state === 'run' && !this.session?.world.hub) this.goToMenu(); });
    if (playtest) window.addEventListener('pageshow', (e) => { if (e.persisted) playtest.open(this.profile); });
    // Who asked their system for less motion starts with fewer flashes too (ACC-02); the first warning and the settings can change it.
    if (this.saves.lastLoadSource === 'fresh' && prefersReducedMotion()) this.profile.settings.reduceFlashing = true;
    this.applySettings();
    this.resize();
    this.goToMenu();
    // The boss had fallen and only the portal was missing: that journey is a win, with nothing left to continue.
    if (this.profile.openRun?.won) this.settleOpen('toast.openRunWon');
    this.watchOtherWindows();
    this.watchVideo(canvas);
    playtest?.open(this.profile);
    // The warning first, then the opening, then what the menu has to say.
    const atMenu = () => {
      if (this.saves.newerSaveKept) window.setTimeout(() => this.hud.toast(t('toast.newerSave'), 'warn big'), 500);
      else if (this.saves.damagedSaveKept) window.setTimeout(() => this.hud.toast(t('toast.damagedSave'), 'warn big'), 500);
      else if (this.saves.lastLoadSource === 'backup') window.setTimeout(() => this.hud.toast(t('toast.loadedBackup'), 'warn'), 500);
      if (playtest?.shouldAsk) openConsent(this.playtestUi!, groupFromUrl(location.search));
    };
    const show = () => { if (openingPlays(this.profile, DEBUG)) this.playOpening(atMenu); else atMenu(); };
    const begin = () => { if (needsWarning(this.saves.lastLoadSource, DEBUG)) this.warn(show); else show(); };
    if (!desktop && onlyTouch(pointersAtHand())) {
      const notice: NoticeScreen = new NoticeScreen('touch', () => { this.stack.remove(notice); begin(); });
      this.stack.push(notice);
    } else begin();
    requestAnimationFrame(this.frame);
  }

  /** The photosensitivity warning, over everything. Its answer is saved, so it is given once per profile. */
  private warn(then: () => void): void {
    openWarning(this.stack, (reduce) => {
      if (reduce) { this.profile.settings.reduceFlashing = true; this.applySettings(); }
      this.saveProfile();
      then();
    });
  }

  /** The opening (docs/opening), over the menu it ends at. Noted in the save as it starts, so nothing makes it start over. */
  private playOpening(then: () => void): void {
    if (this.opening) return;
    if (!this.profile.openingSeen) { this.profile.openingSeen = true; this.saveProfile(); }
    this.opening = new OpeningDirector({
      audio: this.audio,
      stack: this.stack,
      still: prefersReducedMotion(),
      keys: () => (this.input.lastDevice === 'gamepad' ? { next: 'A', skip: 'B' } : { next: 'Enter', skip: 'Esc' }),
      heroReady: () => Promise.all([this.heroAssets.waitFor('char.kaizz', HERO_ASSETS.loadTimeout), this.clothes.request('char.kaizz')]),
      film: (shot) => {
        this.beginSession(shot.world.run, true, { world: shot.world, tracker: null });
        const s = this.session!;
        s.film = shot;
        shot.world.hitStopEnabled = false;
        this.numbers.enabled = false;
        s.binder = new AudioBinder(this.audio, shot.world, false);
      },
      buildMenu: () => this.showMenuBackdrop(this.menuCharacter),
      showMenu: () => this.showMenu(true),
      ended: (how) => {
        this.opening = null;
        if (how === 'failed') this.goToMenu();
        then();
      },
    });
    this.opening.start();
  }

  /** Settings → Accessibility → "Watch again", offered from the menu only. */
  get replayOpening(): (() => void) | null {
    return this.state === 'menu' && !this.opening ? () => this.playOpening(() => {}) : null;
  }

  // ---------------------------------------------------------------- UiContext
  readonly sound = (k: 'hover' | 'confirm' | 'back' | 'error' | 'open') => this.audio.ui(k);

  saveProfile(): void {
    if (!this.saves.save(this.profile) && !this.showElsewhere()) this.hud.toast(t('toast.saveFailed', { err: this.saves.lastError ?? '?' }), 'warn');
    playtest?.progress(this.profile);
    // The arsenal is worked in the Hearth: the hero there follows it piece by piece.
    if (this.session?.world.hub) dressAtHome(this.session.world.run, this.profile);
  }

  /** The machine's own quality (PRF-3). Off in debug builds unless asked for: captures and checks must not change under way. */
  private tuner: AutoQuality | null = null;
  private tunerState: AutoQualityState = 'off';
  /** On screen only while it is tried: never saved. */
  private triedQuality: QualityPreset | null = null;
  private drawTwice = false;

  private followQuality(state: AutoQualityState): void {
    if (state === this.tunerState || (DEBUG && !params.has('tune'))) return;
    this.tunerState = state;
    this.triedQuality = null;
    this.drawTwice = false;
    this.tuner = state === 'off' ? null : new AutoQuality(state === 'done' ? this.profile.settings.quality : null);
  }

  private tune(verdict: Verdict | null): void {
    if (!verdict) return;
    const s = this.profile.settings, before = s.quality;
    this.drawTwice = verdict.twice;
    this.triedQuality = verdict.settled ? null : verdict.quality;
    if (verdict.settled) {
      s.quality = verdict.quality;
      s.autoQuality = this.tunerState = 'done';
      this.saveProfile();
      if (before !== s.quality) this.hud.toast(t('toast.quality', { q: t(`settings.quality.${s.quality}`) }), 'info');
    }
    this.applySettings();
  }

  /** What the last frame says about the machine. */
  private tunerPlace(s: Session | null, held: boolean, simulate: boolean): Place {
    if (!s || held || this.opening || this.passage) return 'other';
    if (s.world.hub) return 'calm';
    return simulate ? 'fight' : 'other';
  }

  applySettings(): void {
    const s = this.profile.settings;
    setLanguage(s.language);
    this.followQuality(s.autoQuality);
    this.renderer.applySettings({ quality: this.triedQuality ?? s.quality, resolutionScale: s.resolutionScale, bloom: s.bloom, reduceFlashing: s.reduceFlashing });
    this.audio.applyVolumes(s);
    this.audio.setMono(s.mono);
    // CSS pulses (low-HP vignette, hurt flash, rarity glow) read this class: see ART_BIBLE §11.
    document.documentElement.classList.toggle('reduce-flashing', s.reduceFlashing);
    document.documentElement.classList.toggle('colorblind', s.colorblind);
    document.documentElement.classList.toggle('high-contrast', s.highContrast);
    if (this.session) this.writeSounds(this.session);
    if (!this.input.rebinding) this.input.bindings = cloneBindings(s.bindings);
    this.input.language = s.language;
    if (this.session) {
      this.session.view.applyFeel(this.feel());
      this.session.world.hitStopEnabled = s.hitStop;
    }
    this.updateUiScale();
    this.hud.refreshHints();
    if (s.language !== this.language) {
      this.language = s.language;
      this.rebuildForLanguage();
    }
  }

  private feel(): FeelSettings {
    const s = this.profile.settings;
    return { shake: s.shake, damageNumbers: s.damageNumbers, colorblindTelegraphs: s.colorblind, reduceFlashing: s.reduceFlashing, cameraDistance: s.cameraDistance };
  }

  /** Language switch: rebuild the screens under Settings so every string updates immediately. */
  private rebuildForLanguage(): void {
    const top = this.stack.top;
    const settings = top instanceof SettingsScreen ? { tab: top.currentTab, focus: top.lastFocusId } : null;
    if (this.state === 'menu') {
      this.stack.clear();
      if (this.lineup) this.showMenuBackdrop(this.menuCharacter);
      this.stack.push(new MainMenu(this));
    } else if (this.state === 'run' && this.session) {
      this.stack.clear();
      this.openPause();
    }
    const hud = new Hud(this.input);
    hud.knows = () => this.profile;
    this.hud.root.replaceWith(hud.root);
    this.hud.toastLayer.replaceWith(hud.toastLayer);
    this.hud = hud;
    if (this.session && !this.session.demo) { hud.bind(this.session.world); hud.setVisible(this.state === 'run'); }
    if (settings) this.stack.push(new SettingsScreen(this, settings.tab, settings.focus));
  }

  /**
   * Starts the Traversal (the continuous run). A hero with an authored file starts once the file is ready, waiting at most
   * `HERO_ASSETS.loadTimeout` s (then the procedural model plays this run); the promise settles when the run is on.
   */
  startRun(characterId: string, seed?: number): Promise<void> {
    return this.whenHeroReady(characterId, () => this.beginRun(characterId, seed));
  }

  /** Starts an expedition: one biome floor at its tier (spec D1). The caller has checked that its seam is open. */
  startExpedition(characterId: string, biomeId: string, seed?: number): Promise<void> {
    return this.whenHeroReady(characterId, () => this.launch(makeExpeditionRun(this.profile, characterId, seed ?? runSeed(), biomeId), null, seed !== undefined));
  }

  /**
   * To the Weavers' Hearth (spec HUB_AND_PROGRESSION H3–H5), at its arrival or at a station's prompt. The Hearth is
   * not a run: it has no run tracker and leaving it changes nothing in the profile.
   */
  startHearth(characterId: string, atStation?: string): Promise<void> {
    return this.whenHeroReady(characterId, () => this.beginHearth(characterId, atStation));
  }

  enterHearth(): void {
    void this.startHearth(this.menuCharacter);
  }

  /** Calls `begin` once the hero's authored file is ready, waiting at most `HERO_ASSETS.loadTimeout` s. */
  private whenHeroReady(characterId: string, begin: () => void): Promise<void> {
    const token = ++this.runStartToken;
    const gear = Promise.all([this.requestGear(), this.clothes.request(characterId)]);
    if (gearAuthored() && (!HERO_ASSET_BY_CHARACTER.has(characterId) || (this.heroAssets.get(characterId) && this.clothes.get(characterId)))) {
      begin();
      return Promise.resolve();
    }
    this.playtestLoading = true;
    this.showWait(characterId);
    const both = Promise.all([this.heroAssets.waitFor(characterId, HERO_ASSETS.loadTimeout), Promise.race([gear, browserDelay(HERO_ASSETS.loadTimeout)])]);
    return both.then(() => {
      if (token === this.runStartToken) { this.playtestLoading = false; this.endWait(); }
      if (token === this.runStartToken) begin();
    });
  }

  /** While a hero's files are on their way, says so (STB-5): a button that seems to do nothing gets pressed again. */
  private wait: HTMLElement | null = null;
  private showWait(characterId: string): void {
    this.endWait();
    // In the page at once, seen after a beat (styles.css): a file already here answers before anyone could read the line.
    this.wait = h('div', { class: 'setting-out', role: 'status' }, h('div', { class: 'loading-thread' }, h('i')), h('p', { text: t('app.heroComing', { name: CHARACTER_BY_ID.get(characterId)!.name }) }));
    document.body.append(this.wait);
  }
  private endWait(): void {
    this.wait?.remove();
    this.wait = null;
  }

  /** Continue (UX-2): the open journey, on the floor it was left on, as that floor began. */
  continueRun(): void {
    const open = this.profile.openRun;
    if (!open) return;
    void this.whenHeroReady(open.start.character, () => this.launch(resumeRun(this.profile, open.start), { ...open.startNotes, traces: open.nowNotes.traces }));
  }

  restartLessons(): void {
    this.coach.restart(this.session && !this.session.demo ? this.session.world : null);
  }

  giveUpOpenRun(): void {
    this.settleOpen('toast.openRunPaid');
    this.enterHearth();
  }

  /** Pays the open journey into the profile and closes it. */
  private settleOpen(message: 'toast.openRunPaid' | 'toast.openRunWon'): void {
    const unpaid = this.profile.openRun?.now.retraced;
    const settled = settleOpenRun(this.profile);
    if (!settled) return;
    if (!DEBUG) for (const a of settled.outcome.newAchievements) this.platform.unlockAchievement(a.id);
    this.saveProfile();
    const { outcome, expedition } = settled;
    const n = outcome.echoes + outcome.achievementEchoes + (expedition ? expedition.echoes + expedition.tierEchoes : 0);
    if (!unpaid) this.hud.toast(t(message, { n: formatNumber(n) }), 'gold');
    if (this.stack.top instanceof MainMenu) this.stack.replace(new MainMenu(this));
  }

  /** Writes down the journey in play, so it can be continued or paid whatever happens next. */
  private keepOpenRun(): boolean {
    const s = this.session;
    if (!s?.tracker || s.demo || s.ended || s.world.hub || s.world.gameOver || !s.world.run.floorStart || !s.floorNotes) return false;
    s.tracker.update();
    this.profile.openRun = { start: s.world.run.floorStart, startNotes: s.floorNotes, now: s.world.run.snapshot(), nowNotes: s.tracker.notes(), won: this.bossDown(s.world) };
    this.saveProfile();
    return true;
  }

  /** The last floor's boss has fallen: only the walk to the portal is missing. */
  private bossDown(world: World): boolean {
    return world.victory || (world.run.isLastFloor && world.player.alive && world.run.bossesDefeated.includes(world.biome.bossId));
  }

  /** The journey leaves the screen but stays open. */
  private closeForLater(): void {
    const s = this.session;
    if (!this.keepOpenRun() || !s) return;
    s.ended = true;
    playtest?.runEnd(s.tracker!.facts(false), 'closed');
  }

  private beginRun(characterId: string, seed?: number): void {
    this.launch(makeTraversalRun(this.profile, characterId, seed ?? runSeed(), debugRunPlan()), null, seed !== undefined);
  }

  /** The hero to come back with, remembered in the save. */
  private rememberHero(characterId: string): void {
    this.menuCharacter = characterId;
    if (this.profile.lastCharacter === characterId) return;
    this.profile.lastCharacter = characterId;
    this.saveProfile();
  }

  /** `retraced`: the player typed this run's seed, so it pays nothing (meta/seeds.ts). */
  private launch(run: RunState, resumed: SavedNotes | null = null, retraced = run.retraced): void {
    run.retraced = retraced;
    // Another journey still open (a debug start skips the menu's question) is paid, never overwritten.
    if (!resumed && this.profile.openRun) this.settleOpen('toast.openRunPaid');
    // Debug `&rift=1` forces the Void rift open for checks.
    if (DEBUG && params.get('rift') === '1') run.riftOpen = true;
    if (DEBUG && params.has('explore')) run.explore = params.get('explore') === '1';
    this.rememberHero(run.character.id);
    this.stack.clear();
    this.beginSession(run, false);
    if (resumed) {
      this.session!.tracker!.restore(resumed);
      this.session!.floorNotes = resumed;
    }
    this.keepOpenRun();
    playtest?.runStart(this.session!.world, this.profile);
    this.state = 'run';
    this.hud.bind(this.session!.world);
    this.hud.setVisible(true);
    this.input.gameplayEnabled = true;
    this.input.flush();
    this.announceFloor(this.session!.world);
    this.tellPurchases(run.character.id);
  }

  /** The first journey after a purchase says what it changed: the Forge is far from the fight where it counts. */
  private tellPurchases(heroId: string): void {
    if (!this.profile.newlyBought.length) return;
    const news = takeNews(this.profile, heroId);
    this.saveProfile();
    if (news.length) this.hud.toast(news.map(boughtText).join('\n'), 'good bought');
  }

  private beginHearth(characterId: string, atStation?: string): void {
    const run = makeHearthRun(this.profile, characterId, runSeed());
    this.rememberHero(characterId);
    this.stack.clear();
    const world = worldForRun(run);
    const at = world.floor.stations?.find((x) => x.id === atStation);
    if (at) {
      world.player.x = at.x + 0.5;
      world.player.y = at.y + 0.5;
    }
    this.beginSession(run, false, { world, tracker: null });
    this.state = 'run';
    this.hud.bind(this.session!.world);
    this.hud.setVisible(true);
    this.input.gameplayEnabled = true;
    this.input.flush();
    const biome = world.biome;
    this.hud.toast(contentName(biome.id, biome.name), 'good big');
    this.platform.setPresence(contentName(biome.id, biome.name));
    this.greetNewHeroes();
    if (this.profile.echoesReturned > 0) {
      this.hud.toast(t('toast.echoesReturned', { n: this.profile.echoesReturned }), 'good bought');
      this.profile.echoesReturned = 0;
      this.saveProfile();
    }
  }

  /** Builds the next floor from the same RunState and presents it, keeping the run tracker. */
  private continueToNextFloor(): void {
    const s = this.session;
    if (!s || s.demo || s.ended) return;
    const tracker = s.tracker;
    s.tracker = null; // endSession must not dispose the tracker that continues on the next floor
    const world = nextFloorWorld(s.world);
    if (!world) { s.tracker = tracker; return; }
    this.beginSession(world.run, false, { world, tracker });
    this.keepOpenRun();
    playtest?.floor(world);
    this.hud.bind(world);
    this.hud.setVisible(true);
    this.input.flush();
    this.announceFloor(world);
  }

  private announceFloor(world: World): void {
    const run = world.run;
    const name = contentName(world.biome.id, world.biome.name);
    this.hud.toast(run.expeditionBiome ? name : t('toast.floor', { n: run.floorIndex + 1, total: run.plan.length, name }), 'good big');
    this.platform.setPresence(`${CHARACTER_BY_ID.get(run.character.id)?.name ?? ''} — ${name}`);
  }

  goToMenu(): void {
    this.playtestLoading = false;
    this.endWait();
    this.runStartToken++; // a start still waiting for its hero file must not leave the menu later
    this.state = 'menu';
    this.hud.setVisible(false);
    this.hud.unbind();
    this.hud.dropNews(); // the place just left has nothing to say here
    this.input.gameplayEnabled = false;
    this.showMenuBackdrop(this.menuCharacter);
    // What Play will need is fetched while the menu is read (STB-5).
    void this.heroAssets.request(this.menuCharacter);
    void this.requestGear();
    this.showMenu(false);
  }

  /** The menu's screen, music and place. `arriving`: the opening's cloth draws back and becomes the menu's. */
  private showMenu(arriving: boolean): void {
    this.stack.replace(new MainMenu(this, arriving));
    this.audio.setPlace('biome.hearth');
    if (this.audio.ready) this.audio.setMusic({ ...musicOf('biome.hearth'), state: 'menu' });
  }

  openCredits(): void {
    this.stack.push(new CreditsScreen(this));
  }

  openSettings(): void {
    this.stack.push(new SettingsScreen(this));
  }

  openSanctum(tab: SanctumTab = 'constellation'): void {
    this.stack.push(new SanctumScreen(this, tab));
  }

  /**
   * The Hall of Weavers (spec D9): the hero select over the 3D lineup (D12). The Hearth's session ends and the lineup
   * takes the scene; the old view is released once the lineup has compiled its programs (KZS-032). Choosing a hero and
   * going back both return to the Hall's door, which releases the lineup in `beginSession`.
   */
  private openCharacterSelect(): void {
    this.state = 'menu';
    this.hud.setVisible(false);
    this.hud.unbind();
    this.input.gameplayEnabled = false;
    this.stack.clear();
    const previous = this.detachSession();
    previous?.detach();
    this.lineup?.dispose();
    const unlocked = (id: string) => characterUnlocked(this.profile, id);
    this.lineup = new HeroLineupView(this.renderer, unlocked, { reduceMotion: prefersReducedMotion(), reduceFlashing: this.profile.settings.reduceFlashing },
      (id) => this.heroAssets.get(id));
    previous?.dispose();
    void this.requestGear();
    // Authored files of the unlocked heroes load now; each swaps in on its pedestal as it arrives.
    for (const id of this.lineup.heroIds) {
      if (!unlocked(id) || !HERO_ASSET_BY_CHARACTER.has(id) || this.heroAssets.get(id)) continue;
      void this.heroAssets.request(id).then((t) => { if (t) this.lineup?.refreshModels(); });
    }
    const current = this.menuCharacter;
    const select = new CharacterSelect(this, {
      preview: (id) => this.lineup?.focus(id),
      unlocked: () => { this.lineup?.refreshUnlocks(); this.revealHeroes(() => {}); },
      choose: (id) => { void this.startHearth(id, 'station.hall'); },
      // Browsing does not change the hero: only "choose" does. This also replaces a choice still loading.
      back: () => { void this.startHearth(current, 'station.hall'); },
    });
    this.lineup.focus(select.selectedId, true);
    this.stack.push(select);
  }

  /** Erases the progress and keeps the settings (KZS-083); a playtest's next participant starts from the defaults. */
  resetProgress(keepSettings = true): void {
    this.saves.reset();
    this.profile = keepSettings ? freshProgress(this.profile) : defaultProfile(this.profile.settings.language);
    this.saveProfile();
    this.applySettings();
    this.goToMenu();
  }

  /** Settings → Gameplay: the progress as a file. The desktop keeps its own files, so there it only takes one in. */
  readonly progressCopy: ProgressCopy | null = playtest ? null : {
    save: desktop ? null : () => {
      this.saveProfile();
      const text = this.saves.copy();
      if (text) downloadText(text, `kaizzescape-${new Date().toISOString().slice(0, 10)}.json`);
      return !!text;
    },
    read: readCopy,
    bring: (from) => {
      this.profile = withProgress(this.profile, from);
      this.saveProfile();
      this.applySettings();
      this.goToMenu();
    },
  };

  // ---------------------------------------------------------------- sessions
  /** Where the menu backdrop frames the hero: in the free part of the screen on top (ART_BIBLE §10.1). */
  private readonly filmView: View = { x: 0, y: 0, zoom: 1 };
  private opening: OpeningDirector | null = null;

  private backdropFraming(): number {
    return UI_TOKENS.framing.menu;
  }

  private showMenuBackdrop(characterId: string): void {
    if (this.session?.demo && this.session.world.hub && this.session.world.run.character.id === characterId) return;
    // Spec H3 / D14: the menu's live backdrop is the Hearth, so its stations and seams show from boot.
    const run = makeHearthRun(this.profile, characterId, 20271);
    this.backdropStill = prefersReducedMotion();
    this.backdropStart = this.time;
    this.beginSession(run, true);
    // The hero is part of the picture: by the fire, turned to the player.
    const { hero } = HEARTH_LOOK.backdrop;
    const p = this.session!.world.player;
    p.x = hero.x; p.y = hero.y; p.facing = hero.facing;
  }

  /**
   * Starts presenting a World. `next` continues a run on its next floor: the World is already built and the
   * run tracker carries over, so achievement facts cover every floor.
   */
  private beginSession(run: RunState, demo: boolean, next?: { world: World; tracker: RunTracker | null }): void {
    PIECES.rest();
    if (!demo) this.setPlaytestPhase('loading'); // building the scene blocks the page; the next frame ends it
    const previous = this.detachSession();
    previous?.detach();
    const world = next?.world ?? worldForRun(run);
    world.hitStopEnabled = this.profile.settings.hitStop;
    this.numbers.enabled = true;
    const view = new WorldView(this.renderer, world, this.numbers, this.feel(), this.heroAssets.get(run.character.id), () => this.clothes.get(run.character.id));
    // The previous view, already out of the scene, is released only now (KZS-032): the new view's prewarm has
    // taken the shader programs both share, so three.js keeps them instead of deleting and recompiling them.
    previous?.dispose();
    // Leaving the hero select: the lineup goes once the new view holds the shared programs, like a view.
    this.lineup?.dispose();
    this.lineup = null;
    void this.clothes.request(run.character.id); // the menu's hero sets the scene before anyone set out
    this.clothes.keepOnly(run.character.id);
    view.zoomHeld = demo;
    if (demo) this.renderer.iso.setZoom(world.hub ? HEARTH_LOOK.backdrop.zoom : 1);
    this.castHold.release();
    const session: Session = { world, view, demo, tracker: null, binder: null, pilot: null, endTimer: -1, floorTimer: -1, ended: false, unsubs: [], floorNotes: null, film: null };
    view.hearth?.showSeams((target) => (target === TRAVERSAL.id ? traversalOpen(this.profile) : seamOpen(this.profile, target)));
    if (demo) {
      view.entities.picture = true;
      view.framing = this.backdropFraming();
    } else {
      // The Hearth is not a run: nothing there feeds achievements or the run summary.
      if (next?.tracker) { next.tracker.attach(world); session.tracker = next.tracker; } else if (!world.hub) session.tracker = new RunTracker(world);
      session.floorNotes = session.tracker?.notes() ?? null;
      this.coach.bind(world);
      session.binder = new AudioBinder(this.audio, world);
      this.writeSounds(session);
      this.audio.setPlace(world.biome.id);
      if (this.audio.ready) session.binder.apply();
      if (DEBUG && params.has('autopilot') && !world.hub) session.pilot = new Autopilot(world, { godMode: params.has('god') });
      session.unsubs.push(
        world.events.on('interact', (e) => this.onInteract(e.interactable)),
        world.events.on('victory', () => { session.endTimer = 1.4; }),
        // Written at the start of a floor and after every room: a crash costs the room at hand, never the journey.
        world.events.on('roomCleared', () => { if (!world.hub) this.keepOpenRun(); this.tune(this.tuner?.pause() ?? null); }),
        world.events.on('traceFound', () => { if (!world.hub) this.keepOpenRun(); }),
        world.events.on('floorComplete', () => { session.floorTimer = 1.0; }),
        world.events.on('kill', (e) => {
          if (!e.boss) return;
          const next = world.run.plan[world.run.floorIndex + 1];
          if (next) this.carveAhead(next.biomeId);
          const title = bossTitleOf(getEnemy(e.enemyId));
          this.platform.setPresence(t('presence.bossDefeated', { name: contentName(title.id, title.name) }));
        }),
      );
    }
    this.aim.x = world.player.x;
    this.aim.y = world.player.y + 4;
    this.session = session;
    this.stage?.onSession(demo ? null : world);
  }

  /**
   * Ends the current session and returns its world view undisposed: the caller releases it once the next view
   * is built, so the shader programs both views share stay warm across the change (KZS-032).
   */
  private detachSession(): WorldView | null {
    const s = this.session;
    if (!s) return null;
    for (const u of s.unsubs) u();
    s.tracker?.dispose();
    s.binder?.dispose();
    s.world.events.clear();
    this.coach.unbind();
    this.session = null;
    this.blend.clear();
    this.stage?.onSession(null);
    return s.view;
  }

  private onInteract(it: Interactable): void {
    const s = this.session;
    if (!s || s.demo || s.pilot) return;
    const rooms = s.world.rooms;
    if (it.kind === 'station') {
      this.onStation(it.itemId!);
      return;
    }
    if (it.kind === 'shrine' && !it.paid) {
      const screen: ShrineScreen = new ShrineScreen(shrineLook(s.world.biome.id).form, rooms.shrineOffer(), () => {
        // Closed as a modal: with no relic left to offer, no other screen opens to hand the controls back.
        this.closeModal(screen);
        if (rooms.acceptShrine(it.id)) s.tracker?.noteShrineAccepted();
      }, () => this.closeModal(screen));
      this.openModal(screen);
      return;
    }
    if (it.kind === 'feature') {
      const { player, run } = s.world;
      const screen: EventScreen = new EventScreen(rooms.explore.quote(it.id)!, { hp: player.hp, gold: run.gold }, (option, pick) => {
        // Closed first: an answer that brings a choice opens its own screen.
        this.closeModal(screen);
        this.audio.ui(rooms.explore.resolve(it.id, option, pick).ok ? 'confirm' : 'error');
      }, () => this.closeModal(screen), this.sound);
      this.openModal(screen);
      return;
    }
    if (it.kind === 'trace') {
      const { player, run } = s.world;
      const screen: EventScreen = new EventScreen(echoQuote(it.itemId!), { hp: player.hp, gold: run.gold }, (option) => {
        this.closeModal(screen);
        rooms.traces.answer(it.id, option);
      }, () => this.closeModal(screen), this.sound);
      this.openModal(screen);
      return;
    }
    if (it.kind === 'fusionLoom') {
      const screen = new FusionScreen(s.world.run, it.price, (id) => this.profile.discoveredSigils.includes(id), (a, b) => {
        if (rooms.fuse(it.id, a, b)) {
          this.audio.ui('confirm');
          this.closeModal(screen);
        } else this.audio.ui('error');
      }, () => this.closeModal(screen));
      this.openModal(screen);
      return;
    }
    if (it.kind === 'pathKnot') {
      const screen = new PathScreen(s.world.run, (path) => {
        if (rooms.choosePath(it.id, path)) {
          this.audio.ui('confirm');
          this.closeModal(screen);
        } else this.audio.ui('error');
      }, this.sound, () => this.closeModal(screen));
      this.openModal(screen);
      return;
    }
    if (it.kind === 'gearDrop' || it.kind === 'shopGear') {
      const screen: GearFindScreen = new GearFindScreen(it, s.world.run, (uid, wear) => {
        const done = it.kind === 'shopGear' ? rooms.buyGear(it.id, wear) : rooms.takeGear(it.id, uid, wear);
        if (!done) { this.audio.ui('error'); return; }
        this.closeModal(screen);
      }, () => this.closeModal(screen), (canvas) => this.figure(s.world.run.character.id, canvas));
      this.openModal(screen);
      return;
    }
    if (it.kind === 'sigilChoice' || it.kind === 'relicChoice' || (it.kind === 'shrine' && it.paid && !it.used)) {
      const screen = new ChoiceScreen(it, s.world.run, (pick) => {
        if (rooms.choose(it.id, pick)) this.audio.ui('confirm');
        this.closeModal(screen);
      }, () => this.closeModal(screen));
      this.openModal(screen);
    }
  }

  /** The hero of an equipment screen (`HeroFigure`), one at a time. */
  private portrayed: HeroFigure | null = null;
  figure(hero: string, canvas: HTMLCanvasElement): HeroPortrayal | null {
    const template = this.heroAssets.get(hero);
    if (!template) return null;
    void this.clothes.request(hero);
    this.portrayed?.dispose();
    return (this.portrayed = new HeroFigure(this.renderer, template, CHARACTER_BY_ID.get(hero)!.accent, canvas, () => this.clothes.get(hero),
      { still: prefersReducedMotion(), reduceFlashing: this.profile.settings.reduceFlashing }));
  }

  /** Draws the figure while its screen is up, and lets go of it with the last screen. */
  private drawFigure(dt: number): void {
    const f = this.portrayed;
    if (!f) return;
    if (f.canvas.isConnected) f.draw(dt);
    else if (this.stack.size === 0) { f.dispose(); this.portrayed = null; }
  }

  private openArsenal(): void {
    const screen: VendorScreen = new VendorScreen(this, 'forge', this.session!.world.run.character.id, () => this.closeModal(screen), 'arsenal', this.visits.forge++);
    this.audio.ui('open');
    this.openModal(screen);
  }

  /** The next floor's pieces are carved a few per frame while a screen is open, so its freeze is shorter (PRF-2). */
  private carveAhead(biomeId: string): void { PIECES.expect(biomeId, this.profile.settings.quality !== 'low'); }

  /** A Hearth station's screen (spec D8, D9, §4). */
  private onStation(id: string): void {
    const def = HEARTH_STATION_BY_ID.get(id)!;
    const hero = this.session!.world.run.character.id;
    if (def.kind === 'hall') {
      this.audio.ui('open');
      this.openCharacterSelect();
      return;
    }
    let screen: Screen;
    const leave = () => {
      this.runStartToken++; // an expedition still waiting for its hero file no longer starts
      this.endWait();
      this.closeModal(screen);
    };
    if (def.kind === 'starTable') screen = new SanctumScreen(this, 'constellation', leave);
    else if (def.kind === 'codex') { this.openCodex(); return; }
    else if (def.kind === 'seam') {
      const target = def.target!;
      if (target === TRAVERSAL.id) this.carveAhead(RUN_PLAN[0].biomeId);
      else if (seamOpen(this.profile, target)) this.carveAhead(target);
      const chapter = chapterOf(target);
      if (chapter && seamOpen(this.profile, target) && opensBook(this.profile, target)) { this.openChronicle(chapter, hero); return; }
      const reread = chapter && seamOpen(this.profile, target) ? () => { this.closeModal(screen); this.openChronicle(chapter, hero); } : undefined;
      screen = new SeamScreen(this, target, hero, () => this.enterSeam(target, hero), leave, reread, () => this.openSeeds(target, hero));
    }
    else screen = new VendorScreen(this, def.kind, hero, leave, 'upgrades', this.visits[def.kind]++);
    this.openModal(screen);
  }

  // ---------------------------------------------------------------- chronicles (spec docs/chronicles/CHRONICLES_SPEC.md)
  private newBook(chapter: ChapterDef, opt: Pick<BookOptions, 'mode' | 'brief' | 'facts' | 'begin' | 'leave'>): BookScreen {
    const still = prefersReducedMotion();
    this.audio.readingMusic(musicOf(chapter.id));
    return new BookScreen(chapter, { ...opt, profile: this.profile, sound: (cue) => this.audio.book(cue), still, dust: this.profile.settings.quality !== 'low' });
  }

  /** The portal's ceremony: its chronicle, then the expedition it stands for. Closing the book changes nothing (R4). */
  private openChronicle(chapter: ChapterDef, hero: string): void {
    this.session?.view.hearth?.surge(chapter.id);
    let book: BookScreen;
    const close = () => {
      this.runStartToken++;
      this.audio.readingMusic(null);
      this.closeModal(book);
    };
    book = this.newBook(chapter, {
      mode: 'portal', brief: briefBook(this.profile), facts: seamKitText(this.profile, chapter.id), leave: close,
      begin: (picture) => this.beginFromBook(chapter, hero, picture),
    });
    this.input.gameplayEnabled = false;
    // The portal answers first; then the codex rises over it.
    const s = this.session;
    window.setTimeout(() => {
      if (this.state === 'run' && this.session === s && this.stack.size === 0) this.stack.push(book);
      else this.audio.readingMusic(null);
    }, prefersReducedMotion() ? 0 : PORTAL_ANSWER_MS);
  }

  /** The last picture fills the window, the floor is built behind it, and the picture lets it through. */
  private beginFromBook(chapter: ChapterDef, hero: string, picture: HTMLElement | null): void {
    if (this.passage || !enterSeam(this.profile, chapter.id)) return;
    if (!briefBook(this.profile)) markRead(this.profile, chapter.id);
    this.saveProfile();
    this.audio.book('passage');
    this.audio.readingMusic(null);
    const last = chapter.pages[briefBook(this.profile) ? 0 : chapter.pages.length - 1].plate;
    const passage = startPassage(document.body, last, picture?.getBoundingClientRect() ?? null, chapterName(chapter), chapter.light, prefersReducedMotion());
    this.passage = passage;
    // The covered window hides the exchange of worlds; two frames later the new one has been drawn.
    void passage.covered.then(() => this.startExpedition(hero, chapter.id)).finally(() => {
      requestAnimationFrame(() => requestAnimationFrame(() => { passage.release(); this.passage = null; }));
    });
  }

  private openCodex(shelf: CodexShelf = 'biome'): void {
    this.audio.readingMusic(musicOf('biome.hearth'));
    this.audio.book('rise');
    let index: CodexScreen;
    index = new CodexScreen(this.profile, shelf, (chapter) => {
      const book = this.newBook(chapter, {
        mode: 'codex',
        leave: () => {
          book.noteCreatures();
          markRead(this.profile, chapter.id);
          this.saveProfile();
          this.stack.remove(book);
          index.refresh();
        },
      });
      this.stack.push(book);
    }, () => { this.audio.readingMusic(null); this.closeModal(index); });
    this.input.gameplayEnabled = false;
    this.stack.push(index);
  }

  /** Heroes who joined since the codex was last opened, one after the other (R9). `done` runs when none is left. */
  private revealHeroes(done: () => void): void {
    const id = pendingReveals(this.profile)[0];
    const chapter = id ? chapterOf(id) as HeroChapter : null;
    if (!chapter) { this.audio.readingMusic(null); done(); return; }
    this.audio.readingMusic(musicOf('biome.hearth'));
    this.audio.book('reveal');
    let screen: Screen;
    const next = () => { this.saveProfile(); this.stack.remove(screen); this.revealHeroes(done); };
    screen = new HeroRevealScreen(chapter, this.profile, prefersReducedMotion(), () => {
      this.saveProfile();
      this.stack.remove(screen);
      screen = this.newBook(chapter, { mode: 'hero', leave: () => { markRead(this.profile, chapter.id); next(); } });
      this.stack.push(screen);
    }, next);
    this.input.gameplayEnabled = false;
    this.stack.push(screen);
  }

  /** On arrival in the Hearth, after the floor is on screen. */
  private greetNewHeroes(): void {
    if (!pendingReveals(this.profile).length) return;
    this.revealHeroes(() => {
      if (this.stack.size || this.state !== 'run') return;
      this.input.gameplayEnabled = true;
      this.input.flush();
    });
  }

  private enterSeam(target: string, hero: string): void {
    if (target === TRAVERSAL.id) {
      this.audio.ui('confirm');
      void this.startRun(hero);
      return;
    }
    if (!enterSeam(this.profile, target)) return;
    this.audio.ui('confirm');
    this.saveProfile();
    void this.startExpedition(hero, target);
  }

  /** A cleared seam's "Use a seed". */
  private openSeeds(target: string, hero: string): void {
    const screen: SeedScreen = new SeedScreen(this.profile, target, (seed) => {
      this.audio.ui('confirm');
      void (target === TRAVERSAL.id ? this.startRun(hero, seed) : this.startExpedition(hero, target, seed));
    }, () => { this.runStartToken++; this.endWait(); this.stack.remove(screen); }, () => this.audio.ui('error'));
    this.audio.ui('open');
    this.stack.push(screen);
  }

  private openModal(screen: Screen): void {
    this.input.gameplayEnabled = false;
    this.audio.ui('open');
    this.stack.push(screen);
  }

  private closeModal(screen: Screen): void {
    this.stack.remove(screen);
    if (this.stack.size === 0 && this.state === 'run') {
      this.input.gameplayEnabled = true;
      this.input.flush();
    }
  }

  private openPause(): void {
    const s = this.session;
    if (!s || s.demo) return;
    // In the Hearth there is no run to abandon: the pause menu returns to the menu and the profile is untouched.
    const leave = s.world.hub ? () => this.goToMenu() : () => this.finishRun(this.bossDown(s.world), 'menu');
    const keeps = !s.world.hub && !s.world.gameOver && !this.bossDown(s.world);
    const save = keeps ? () => { this.closeForLater(); this.goToMenu(); } : null;
    const close = this.quit;
    const quit = close && (keeps || s.world.hub) ? () => { if (keeps) this.closeForLater(); close(); } : null;
    const screen: PauseScreen = new PauseScreen(this, s.world.run, { resume: () => this.closeModal(screen), leave, saveAndLeave: save, quit }, s.world.hub);
    this.playtestPaused = true;
    this.openModal(screen);
  }

  private openLoom(): void {
    const s = this.session;
    if (!s) return;
    const screen: LoomScreen = new LoomScreen(s.world.run, this.sound, () => {
      // A rewoven Loom restarts from its first cast.
      if (screen.modified) { s.world.ps.castIndex = 0; this.saveRunFactsHint(); }
      this.closeModal(screen);
    }, () => loomPadHint(this), {
      wear: (it) => s.world.rooms.wear(it), takeOff: (slot) => s.world.rooms.takeOff(slot),
      locked: () => (s.world.rooms.fighting ? t('gear.fighting') : null),
      figure: (canvas) => this.figure(s.world.run.character.id, canvas),
    });
    this.openModal(screen);
  }

  /** Loom changes may complete the "Full Loom" achievement fact; the tracker samples it next tick. */
  private saveRunFactsHint(): void {
    this.session?.tracker?.update();
  }

  private openMap(): void {
    const s = this.session;
    if (!s) return;
    this.coach.learn('map');
    const screen: MapScreen = new MapScreen(s.world, this.renderer.iso, () => this.closeModal(screen));
    this.openModal(screen);
  }

  private finishRun(victory: boolean, how: RunEndHow): void {
    const s = this.session;
    if (!s || s.demo || s.ended) return;
    s.ended = true;
    this.visits = { forge: 0, peddler: 0 };
    s.tracker?.update();
    const facts = s.tracker!.facts(victory);
    playtest?.runEnd(facts, how);
    const settled = settleRun(this.profile, facts);
    // Debug autopilot / god-mode runs still update the local profile (QA relies on it) but are never
    // reported to the platform layer, so a cheated run can never unlock a store achievement.
    // Runs touched by the debug capture stage are treated the same way.
    // So are debug builds and `?debug` sessions, whose URL switches change the run (seed, floors, speed, rift, loot).
    const reportToPlatform = !DEBUG && !s.pilot && !this.stage?.tainted;
    this.hud.dropNews(); // before the save: if that fails, its notice must stay
    // The results screen lists them, so no toast repeats them.
    if (reportToPlatform) for (const a of settled.outcome.newAchievements) this.platform.unlockAchievement(a.id);
    this.saveProfile();
    this.state = 'results';
    this.input.gameplayEnabled = false;
    this.hud.setVisible(false);
    this.audio.stinger(victory);
    this.audio.setMusic({ ...musicOf(s.world.biome.id), state: victory ? 'victory' : 'defeat' });
    const character = s.world.run.character.id;
    const biome = s.world.run.expeditionBiome;
    const opened = settled.expedition?.opened ?? [];
    this.stack.replace(new ResultScreen(this, s.world.run, victory, settled,
      () => void this.startHearth(character).then(() => {
        for (const id of opened) this.hud.toast(t('toast.seamOpened', { name: seamTargetName(id) }), 'gold');
      }),
      () => {
        const seed = s.world.run.retraced ? s.world.run.seed : undefined;
        void (biome ? this.startExpedition(character, biome, seed) : this.startRun(character, seed));
      },
      s.world.gameOver ? s.world.wound : undefined));
  }

  // ---------------------------------------------------------------- frame loop
  private resize(): void {
    this.renderer.resize(window.innerWidth, window.innerHeight);
    this.redraw = true;
    this.updateUiScale();
  }

  private updateUiScale(): void {
    this.rootPx = uiRootPx(window.innerHeight, this.profile.settings.uiScale);
    const style = document.documentElement.style;
    style.fontSize = `${this.rootPx.toFixed(2)}px`;
    const k = this.profile.settings.textScale;
    for (const [name, rem] of Object.entries(readingSizes(k))) {
      if (k > 1) style.setProperty(`--fs-${name}`, `${rem.toFixed(3)}rem`); else style.removeProperty(`--fs-${name}`);
    }
  }

  private writeSounds(s: Session): void {
    if (s.binder) s.binder.told = this.profile.settings.soundCaptions ? (id, pan) => this.hud.captions.say(id, pan) : null;
  }

  private buildInput(world: World): SimInput {
    const inp = this.simInput;
    const iso = this.renderer.iso;
    const mv = this.input.move;
    inp.moveX = iso.right.x * mv.x + iso.forward.x * mv.y;
    inp.moveY = iso.right.y * mv.x + iso.forward.y * mv.y;
    const p = world.player;
    let reachX = 0, reachY = 0;
    const pad = this.input.lastDevice === 'gamepad';
    if (pad) {
      const stick = this.input.aimStick;
      const walk = Math.hypot(inp.moveX, inp.moveY);
      let dx = this.aimDir.x, dy = this.aimDir.y, tilt = 0;
      if (stick.active) {
        dx = iso.right.x * stick.x + iso.forward.x * stick.y;
        dy = iso.right.y * stick.x + iso.forward.y * stick.y;
        tilt = Math.hypot(stick.x, stick.y);
      } else if (walk > 0.3) { dx = inp.moveX; dy = inp.moveY; }
      const len = Math.hypot(dx, dy) || 1;
      // At rest the aim keeps its line: only a direction given now is bent toward a foe.
      const aim = padAim(world, dx / len, dy / len, tilt, stick.active || walk > 0.3 ? this.profile.settings.aimAssist : 0);
      this.aimDir.x = aim.dirX;
      this.aimDir.y = aim.dirY;
      reachX = p.x + aim.dirX * aim.distance;
      reachY = p.y + aim.dirY * aim.distance;
      // The camera looks ahead a fixed way, or it would jump each time the aim passes from one foe to the next.
      this.aim.x = p.x + aim.dirX * PAD_AIM.far;
      this.aim.y = p.y + aim.dirY * PAD_AIM.far;
    } else {
      iso.groundFromNdc(this.input.mouseNdc.x, this.input.mouseNdc.y, this.aim, 0.6);
    }
    inp.aimX = pad ? reachX : this.aim.x;
    inp.aimY = pad ? reachY : this.aim.y;
    const castWasHeld = inp.castHeld;
    const tap = this.profile.settings.castToggle && !world.hub;
    if (!world.player.alive) this.castHold.release();
    const cast = this.castHold.read(this.input.held('cast'), this.input.consume('cast'), tap);
    inp.castHeld = cast.held;
    inp.castPressed = cast.pressed;
    this.hud.showCasting(tap && cast.held);
    inp.strikePressed = this.input.consume('strike');
    inp.strikeHeld = this.input.held('strike');
    inp.dashPressed = this.input.consume('dash');
    inp.interactPressed = this.input.consume('interact');
    // Any action press skips the boss card and camera pull (art bible §8.2); the press still acts.
    if ((inp.castHeld && !castWasHeld) || inp.castPressed || inp.strikePressed || inp.dashPressed || inp.interactPressed) this.skipCinematic();
    return inp;
  }

  /** Ends the boss title card and the intro camera pull at once (cosmetic only: nothing waits for them). */
  private skipCinematic(): void {
    if (this.hud.card.showing) this.hud.card.skip();
    this.session?.view.skipCinematic();
  }

  private handleGlobalInput(): void {
    const inp = this.input;
    if (this.state !== 'run' || !this.session || inp.rebinding) {
      inp.consume('pause'); inp.consume('loom'); inp.consume('map');
      return;
    }
    const top = this.stack.top;
    if (this.session.world.hub) {
      // The Hearth has no Loom or map: the build belongs to an expedition (spec D2) and the Hearth is one room.
      // What outlives an expedition does belong here: the Loom's key opens the arsenal.
      inp.consume('map');
      if (inp.consume('loom') && !top) this.openArsenal();
    }
    if (inp.consume('loom')) {
      if (top instanceof LoomScreen) top.onBack();
      else if (!top) this.openLoom();
    }
    if (inp.consume('map')) {
      if (top instanceof MapScreen) this.closeModal(top);
      else if (!top) this.openMap();
    }
    if (inp.consume('pause') && !top) {
      this.skipCinematic();
      this.openPause();
    }
  }

  /** Once per frame: what is on screen, and a held stick or key (which sends no event) as activity. */
  private updatePlaytest(): void {
    if (this.stack.size === 0) this.playtestPaused = false;
    this.setPlaytestPhase(this.playtestLoading ? 'loading' : this.state !== 'run' ? 'menu' : this.playtestPaused ? 'paused' : this.session?.world.hub ? 'hearth' : 'play');
    const { move, aimStick, lastDevice } = this.input;
    if (move.x !== 0 || move.y !== 0 || aimStick.active || this.input.held('cast')) playtest!.input(lastDevice === 'gamepad' ? 'pad' : 'kbm');
    this.playtestBadge!.update(playtest!, this.playtestPhase);
  }

  private setPlaytestPhase(p: Phase): void {
    if (p === this.playtestPhase) return;
    this.playtestPhase = p;
    playtest?.phase(p);
  }

  private readonly frame = (now: number): void => {
    requestAnimationFrame(this.frame);
    if (this.dead) return;
    try {
      this.tick(now);
    } catch (e) {
      this.onFault(e, now / 1000);
    }
  };

  /** A frame failed. One is skipped; when it goes on failing the journey is put away and the player is told (STB-1). */
  private onFault(e: unknown, now: number): void {
    const alarm = this.faults.note(now);
    if (this.faultsLogged++ < 20) {
      console.error(e);
      desktop?.log(`frame: ${e instanceof Error ? e.stack ?? e.message : String(e)}`);
    }
    if (alarm === 'none') return;
    try {
      if (alarm === 'fatal') throw e;
      this.closeForLater();
      this.goToMenu();
      const notice: NoticeScreen = new NoticeScreen('trouble', () => this.stack.remove(notice));
      this.stack.push(notice);
    } catch {
      // The way out failed too: plain text that needs nothing of the game to show.
      this.dead = true;
      document.body.append(h('div', { class: 'fatal col', role: 'alert', style: { gap: 'var(--sp-4)' } }, h('p', { text: t('notice.trouble.text') }),
        h('button', { class: 'btn', text: t('notice.video.answer'), onclick: () => location.reload() })));
    }
  }

  /** The graphics driver or the browser restarted the video (STB-2): pause, say so, go on when it returns. */
  private watchVideo(canvas: HTMLCanvasElement): void {
    let notice: NoticeScreen | null = null;
    canvas.addEventListener('webglcontextlost', () => {
      this.videoLost = true;
      if (this.state === 'run') this.keepOpenRun();
      if (notice) return;
      notice = new NoticeScreen('video', () => location.reload());
      this.input.gameplayEnabled = false;
      this.stack.push(notice);
    });
    canvas.addEventListener('webglcontextrestored', () => {
      this.videoLost = false;
      this.redraw = true;
      this.renderer.resize(window.innerWidth, window.innerHeight);
      if (notice) this.stack.remove(notice);
      notice = null;
      // The fight waits for the player: the way back is the pause menu, as after any interruption.
      if (this.state === 'run' && this.stack.size === 0) this.openPause();
    });
  }

  /** Two windows of the web version (STB-3): the second says so, and the older one stops instead of saving over it. */
  private watchOtherWindows(): void {
    if (desktop) return; // the desktop shell opens once
    window.addEventListener('storage', () => { if (this.saves.checkSuperseded()) this.showElsewhere(); });
    void navigator.locks?.request('kaizzescape', { ifAvailable: true }, (lock) => {
      if (lock) return new Promise<void>(() => {}); // held while this window lives
      const notice: NoticeScreen = new NoticeScreen('open', () => {
        this.stack.remove(notice);
        // Written now, so the other window hears of it at once and not in the middle of a journey.
        this.profile = this.saves.load(detectLanguage());
        this.saveProfile();
      });
      this.stack.push(notice);
      return undefined;
    });
  }

  /** Another window has newer progress: this one stops there. False when that is not what happened. */
  private showElsewhere(): boolean {
    if (!this.saves.superseded) return false;
    if (this.stack.top instanceof NoticeScreen && this.stack.top.kind === 'elsewhere') return true;
    this.input.gameplayEnabled = false;
    this.stack.push(new NoticeScreen('elsewhere', () => location.reload()));
    return true;
  }

  private tick(now: number): void {
    // Wall time since the previous frame; the game clamps its step at 0.1 s, the perf overlay must not.
    const wallDt = Math.max(0, (now - this.last) / 1000);
    const rawDt = Math.min(0.1, wallDt);
    this.last = now;
    this.time += rawDt;
    this.frames++;
    this.fpsTime += rawDt;
    if (this.fpsTime >= 1) { this.fps = this.frames / this.fpsTime; this.frames = 0; this.fpsTime = 0; }
    this.input.update(rawDt);
    this.handleGlobalInput();
    if (this.state !== 'run' || this.stack.size > 0) { this.castHold.release(); this.hud.showCasting(false); }
    this.opening?.tick(rawDt);
    // Only under an open screen: a piece takes a few milliseconds, and nothing moves under the player's hand there.
    if (PIECES.waiting && this.stack.size > 0) PIECES.work(Math.max(CARVE.least, rawDt * 1000 * CARVE.share));
    if (playtest) this.updatePlaytest();
    const s = this.session;
    // Behind an open book the last frame stays on the canvas: nothing to draw until it closes or the window changes.
    const held = !this.redraw && !!this.stack.top?.hidesWorld;
    if (s) {
      const w = s.world;
      const frozen = !s.demo && !!this.stage?.frozen;
      const simulate = !s.demo && this.state === 'run' && this.stack.size === 0 && !frozen;
      if (simulate) {
        this.acc += rawDt * this.timeScale;
        let steps = 0;
        const maxSteps = Math.ceil(5 * this.timeScale);
        while (this.acc >= DT && steps < maxSteps) {
          const input = this.nextInput(s);
          this.blend.remember(w);
          w.update(DT, input);
          s.tracker?.update();
          this.acc -= DT;
          steps++;
          if (w.gameOver && s.endTimer < 0) s.endTimer = 1.8;
        }
        if (steps === maxSteps) this.acc = 0; // drop backlog after a long stall instead of spiralling
        if (s.endTimer > 0) {
          s.endTimer -= rawDt;
          if (s.endTimer <= 0) this.finishRun(w.victory, 'played');
        }
        if (s.floorTimer > 0) {
          s.floorTimer -= rawDt;
          if (s.floorTimer <= 0) this.continueToNextFloor();
        }
      } else if (s.film) {
        for (this.acc = Math.min(this.acc + rawDt, 0.1); this.acc >= DT; this.acc -= DT) {
          this.blend.remember(w);
          s.film.step();
        }
      } else {
        this.acc = 0;
        this.blend.clear();
      }
      if (s.film) {
        s.film.camera(this.opening?.time ?? s.film.def.seconds, this.filmView, this.backdropStill);
        this.renderer.iso.setZoom(this.filmView.zoom);
        s.view.directed = this.filmView;
      } else if (s.demo) {
        s.view.framing = this.backdropFraming();
        if (s.view.hearth) {
          // The Hearth backdrop: the camera loops around the plaza so the seams and stations come into view.
          s.view.hearth.backdropOffset(this.backdropStill ? 0 : this.time - this.backdropStart, w.player.x, w.player.y, s.view.cameraOffset);
          this.aim.x = w.player.x;
          this.aim.y = w.player.y;
        } else {
          // Slow drift around the hero for the menu backdrop.
          this.aim.x = w.player.x + Math.cos(this.time * 0.15) * 10;
          this.aim.y = w.player.y + Math.sin(this.time * 0.15) * 10;
        }
      } else if (!s.pilot && !this.stage?.scripted && this.input.lastDevice === 'kbm' && simulate) {
        this.renderer.iso.groundFromNdc(this.input.mouseNdc.x, this.input.mouseNdc.y, this.aim, 0.6);
      }
      // A frozen capture stage keeps rendering the exact same frame.
      const viewDt = frozen ? 0 : rawDt;
      // The aim, the blows and the damage are the simulation's; only what is drawn stands between its steps.
      this.blend.apply(this.acc / DT);
      try {
        if (!held) s.view.update(viewDt, this.aim.x, this.aim.y);
      } finally {
        this.blend.restore();
      }
      s.binder?.update();
      if (simulate) this.coach.update(rawDt);
      if (!s.demo) this.hud.showLesson(this.state === 'run' && this.stack.size === 0 ? this.coach.current : null, this.coach.reaction);
      if (!s.demo && this.state === 'run') this.hud.update(viewDt, this.renderer.iso, window.innerWidth, window.innerHeight, this.rootPx);
    } else if (this.lineup && !held) {
      this.lineup.update(rawDt);
      this.renderer.update(rawDt);
    }
    this.hud.updateToasts(s && !s.demo && this.stage?.frozen ? 0 : rawDt);
    this.numbers.update(s && !s.demo && this.stage?.frozen ? 0 : rawDt, this.renderer.iso, window.innerWidth, window.innerHeight, s?.world.player ?? null);
    this.stack.update(rawDt);
    if (!held && !this.videoLost) { this.drawFigure(rawDt); this.renderer.render(); }
    if (this.drawTwice && !this.videoLost) this.renderer.render();
    this.redraw = false;
    if (this.tuner) this.tune(this.tuner.frame(wallDt * 1000, this.tunerPlace(s, held, this.state === 'run' && this.stack.size === 0)));
    this.perf?.frame(wallDt);
  }

  /** Input for one fixed step: capture stage script, then autopilot, then the player's devices. */
  private nextInput(s: Session): SimInput {
    const w = s.world;
    const stage = this.stage;
    if (stage) stage.beforeStep(w);
    const input = stage?.scripted ? stage.buildInput(w) : s.pilot ? s.pilot.next(DT) : this.buildInput(w);
    if (stage?.scripted || s.pilot) { this.aim.x = input.aimX; this.aim.y = input.aimY; }
    return input;
  }

  /** Debug stage: one synchronous fixed step of simulation and presentation (captures). */
  private stepOnce(input: SimInput): void {
    const s = this.session;
    if (!s || s.demo) return;
    const w = s.world;
    this.aim.x = input.aimX;
    this.aim.y = input.aimY;
    this.blend.clear();
    w.update(DT, input);
    s.tracker?.update();
    if (w.gameOver && s.endTimer < 0) s.endTimer = 1.8;
    s.view.update(DT, this.aim.x, this.aim.y);
    s.binder?.update();
    this.hud.update(DT, this.renderer.iso, window.innerWidth, window.innerHeight, this.rootPx);
    this.hud.updateToasts(DT);
    this.numbers.update(DT, this.renderer.iso, window.innerWidth, window.innerHeight, this.session?.world.player ?? null);
  }

  /** Read-only state for automated smoke tests (debug builds or ?debug only). */
  /** Debug only: GPU workload of the last rendered frame. */
  /** Debug (?debug=1): visible scene objects within `r` of a world point, with their material read. */
  probe(x: number, y: number, r: number): Array<Record<string, unknown>> {
    return this.renderer.probe(x, y, r);
  }

  /** Debug (?debug=1): screen pixel of a sim point, used by the boundary capture probe. */
  toScreen(x: number, y: number, h: number): { px: number; py: number } {
    return this.renderer.toScreen(x, y, h);
  }

  /** Debug (?debug=1): scene objects using a given program (hash from renderStats().programKeys). */
  /** Debug: what the hero in the world and the figure on the equipment screen have on. */
  dressed(): { world: ReturnType<typeof wornUnder>; figure: ReturnType<typeof wornUnder> } {
    return { world: wornUnder(this.renderer.scene), figure: this.portrayed ? wornUnder(this.portrayed.scene) : [] };
  }

  programOwners(hash: string): string[] {
    return this.renderer.programOwners(hash);
  }

  renderStats(): ReturnType<GameRenderer['frameStats']> {
    return this.renderer.frameStats();
  }

  /**
   * Debug (?debug=1): grants sigils, relics and fusion catalysts and places a Fusion Loom beside the
   * player, so the fusion flow and its screen can be checked in the real build without playing to a shop.
   */
  debugLoot(o: { sigils?: string[]; relics?: string[]; catalysts?: number; gold?: number; open?: boolean; gear?: GearItem[]; offer?: { kind: 'sigilChoice' | 'relicChoice' | 'pathKnot'; choices: string[] } | { kind: 'gearDrop' | 'shopGear'; choices?: undefined; gear: GearItem[]; price?: number } }): boolean {
    const s = this.session;
    if (!s || s.demo) return false;
    const w = s.world;
    for (const id of o.sigils ?? []) w.run.addSigil(id);
    for (const id of o.relics ?? []) w.run.addRelic(id);
    w.run.fusionCatalysts += o.catalysts ?? 0;
    w.run.gold += o.gold ?? 0;
    for (const g of o.gear ?? []) w.run.findGear(g);
    if (o.gear && !o.offer) return true;
    const pieces = o.offer && 'gear' in o.offer ? o.offer : null;
    const it: Interactable = { id: w.nextId(), kind: o.offer?.kind ?? 'fusionLoom', x: w.player.x + 1.4, y: w.player.y, room: w.floor.startRoom, used: false, price: o.offer ? pieces?.price ?? 0 : ECONOMY.fusionPrice, itemId: null, choices: o.offer?.choices ?? [], paid: false, ...(pieces ? { gear: pieces.gear } : {}) };
    w.interactables.push(it);
    if (o.open ?? true) this.onInteract(it);
    return true;
  }

  /** Debug (?debug=1): the simulation in play, for checks that place the hero. */
  debugWorld(): World | null {
    return this.session?.world ?? null;
  }

  /** Debug (?debug=1): the current world fails on every step from now on (e2e/recover.mjs). */
  debugBreak(): void {
    if (this.session) this.session.world.update = () => { throw new Error('broken on purpose'); };
  }

  playingMusic(): ReturnType<AudioEngine['playing']> {
    return this.audio.playing();
  }

  /** Debug (?debug=1): takes the exit portal of the current floor, so the end of a run can be checked quickly. */
  debugClear(boss = false): boolean {
    const w = this.session?.world;
    if (!w || this.session!.demo || w.hub) return false;
    if (boss) w.run.noteBossDefeated(w.biome.bossId);
    w.rooms.interact({ id: w.nextId(), kind: 'exitPortal', x: w.player.x, y: w.player.y, room: w.floor.bossRoom, used: false, price: 0, itemId: null, choices: [], paid: false });
    return true;
  }

  debugState(): Record<string, unknown> {
    const w = this.session?.world;
    return {
      state: this.state, demo: this.session?.demo ?? null, lineup: this.lineup ? { focused: this.lineup.focusedId, zoom: this.renderer.iso.zoom } : null, opening: this.opening ? { beat: this.opening.beat, phase: this.opening.phase } : null, numbers: this.numbers.enabled, screens: this.stack.size, top: this.stack.top?.constructor.name ?? null,
      fps: Math.round(this.fps), hp: w?.player.hp, maxHp: w?.player.maxHp, px: w?.player.x, py: w?.player.y, mana: w?.ps.mana, kills: w?.run.kills, rooms: w?.run.roomsCleared,
      room: w?.rooms.current, gold: w?.run.gold, loom: w?.run.loom, bag: w?.run.bag, casts: w?.run.compiled.casts.length,
      hero: w?.run.character.id ?? null, expedition: w?.run.expeditionBiome ?? null, plan: w?.run.plan.map((f) => f.biomeId) ?? null, hub: w ? w.hub : null, victory: w?.victory, gameOver: w?.gameOver, floor: w?.run.floorIndex, floors: w?.run.plan.length, biome: w?.biome.id, echoes: this.profile.echoes, runs: this.profile.runs, time: w?.run.time,
      achievements: this.profile.achievements.length, platformAchievements: this.platform instanceof NullPlatform ? this.platform.unlocked.length : null,
      enemies: w ? w.actors.filter((a) => a.alive && a.team !== w.player.team).length : 0, projectiles: w ? w.projectiles.filter((p) => p.active).length : 0,
      // Which body the player wears (CHARACTER_ASSET_PIPELINE.md §10): the authored file, the procedural fallback, or
      // null until the floor's view has drawn the player (a new floor's first frame; KZS-050).
      heroModel: w && this.session ? this.session.view.entities.modelOf(w.player.id) : null,
    };
  }
}

/** The run seed: `?seed=` in debug builds (deterministic checks and captures), else a fresh one. */
function runSeed(): number {
  return DEBUG && params.has('seed') ? Number(params.get('seed')) >>> 0 : (Math.floor(Math.random() * 0x7fffffff) ^ Date.now()) >>> 0;
}

/** The OS "reduce motion" preference (the hero select's camera cuts instead of easing). */
function prefersReducedMotion(): boolean {
  return typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Debug (?debug=1&floors=N): a run of N floors cycling through the implemented biomes, so the floor
 * transition can be tested in the real build before every biome exists. Debug `&biome=<id>` starts the
 * plan at that implemented biome (captures and checks of a later floor). Otherwise the normal plan.
 */
function debugRunPlan(): FloorPlan[] {
  let active = activeRunPlan();
  const from = DEBUG ? params.get('biome') : null;
  const at = from ? active.findIndex((f) => f.biomeId === from) : -1;
  if (at > 0) active = active.slice(at);
  const n = DEBUG && params.has('floors') ? Math.max(1, Math.min(12, Number(params.get('floors')) | 0)) : 0;
  return n ? Array.from({ length: n }, (_, i) => active[i % active.length]) : active;
}

/** Errors nobody would see in a window without developer tools go to the shell's log file, a few per session. */
function logErrors(write: (message: string) => void): void {
  let left = 20;
  const line = (what: string, e: unknown) => { if (left-- > 0) write(`${what}: ${e instanceof Error ? e.stack ?? e.message : String(e)}`); };
  window.addEventListener('error', (e) => line('error', e.error ?? e.message));
  window.addEventListener('unhandledrejection', (e) => line('rejection', e.reason));
}

function boot(): void {
  if (desktop) logErrors((m) => desktop.log(m));
  const canvas = document.getElementById('game') as HTMLCanvasElement;
  const ui = document.getElementById('ui') as HTMLElement;
  const loading = document.getElementById('loading');
  let app: App;
  try {
    app = new App(canvas, ui);
  } catch (e) {
    console.error(e);
    const lang = detectLanguage();
    setLanguage(lang);
    const why = (e as Error).message;
    desktop?.log(`could not start: ${why}`);
    document.body.append(h('div', { class: 'fatal col', style: { gap: 'var(--sp-4)' } }, h('p', { text: `${t(desktop ? 'app.webglErrorDesktop' : 'app.webglError')} (${why})` }),
      desktop ? h('button', { class: 'btn', text: t('menu.quit'), onclick: () => desktop.quit() }) : null));
    loading?.remove();
    return;
  }
  if (DEBUG) {
    (window as unknown as { __kzs: Record<string, unknown> }).__kzs = { state: () => app.debugState(), stage: app.stage, renderStats: () => app.renderStats(), renderBudget: () => ({ ...DRAW_BUDGET, triangles: { ...TRIANGLE_BUDGET } }), perfText: () => document.querySelector('.perf-overlay')?.textContent ?? null, probe: (x: number, y: number, r: number) => app.probe(x, y, r), toScreen: (x: number, y: number, h: number) => app.toScreen(x, y, h), programOwners: (h: string) => app.programOwners(h), dressed: () => app.dressed(), debugLoot: (o: Parameters<App['debugLoot']>[0]) => app.debugLoot(o), startRun: (id: string) => app.startRun(id), startExpedition: (id: string, biome: string) => app.startExpedition(id, biome), startHearth: (id: string) => app.startHearth(id), toMenu: () => app.goToMenu(), clear: (boss?: boolean) => app.debugClear(boss), music: () => app.playingMusic(), profile: () => structuredClone(app.profile), patchProfile: (patch: Partial<Profile>) => { Object.assign(app.profile, structuredClone(patch)); }, relicIds: () => RELICS.map((r) => r.id), save: () => app.saveProfile(), breakWorld: () => app.debugBreak(), world: () => app.debugWorld() };
  }
  if (loading) {
    loading.classList.add('hide');
    window.setTimeout(() => loading.remove(), UI_TOKENS.motionMs.slow + UI_TOKENS.motionMs.fast);
  }
}

boot();
