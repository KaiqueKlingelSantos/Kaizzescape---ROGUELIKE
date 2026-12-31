import type { AudioEngine } from '../audio/audio';
import { OPENING, openingBeats, type ShotDef } from '../data/opening';
import { OpeningScreen } from '../ui/opening';
import type { ScreenStack } from '../ui/dom';
import { OpeningFlow, type Beat, type OpeningEnd } from './openingFlow';
import { filmShot, type Shot } from './openingShots';

/** What the opening needs from the game around it. */
export interface OpeningHost {
  readonly audio: AudioEngine;
  readonly stack: ScreenStack;
  readonly still: boolean;
  keys(): { next: string; skip: string };
  /** Settles when Kaizz can be shown (at the latest when waiting has no more point). */
  heroReady(): Promise<unknown>;
  /** Puts a shot on the screen in place of the world there now. */
  film(shot: Shot): void;
  /** Builds the menu's living backdrop behind the cloth, then shows the menu itself. */
  buildMenu(): void;
  showMenu(): void;
  /** Over: `failed` leaves the menu still to be opened. */
  ended(how: OpeningEnd): void;
}

/** Longest the name waits for its music, in ms. */
const MUSIC_WAIT = 1200;
/** The line comes in this long after a shot opens and goes this long before it closes, in s. */
const LINE_IN = 0.7, LINE_OUT = 0.45;
const LETTERS = 'KAIZZESCAPE'.length;

/** Two frames: one to draw the new world, one to be sure that it was drawn. */
const drawn = (then: () => void): void => { requestAnimationFrame(() => requestAnimationFrame(then)); };

/** Runs the opening: the flow decides when, this puts the cloth, the worlds and the music in their places. */
export class OpeningDirector {
  readonly screen: OpeningScreen;
  private readonly flow: OpeningFlow;
  /** Seconds since the shot on screen began; it goes on while the cloth closes over it. */
  private shotTime = 0;
  private shot: Shot | null = null;
  /** Letters of the name already sewn: one sound each. */
  private stitches = LETTERS;

  constructor(private readonly host: OpeningHost) {
    this.screen = new OpeningScreen({ next: () => this.flow.advance(), skip: () => this.skip(), keys: host.keys }, host.still);
    this.flow = new OpeningFlow(openingBeats(), {
      prepare: (beat, ready) => this.prepare(beat, ready),
      close: () => { this.screen.close(); host.audio.openingCloth('close'); },
      begin: (beat) => this.begin(beat),
      finish: (how) => {
        if (how !== 'seen') host.audio.stopOpening();
        this.shot = null;
        host.ended(how);
      },
    });
  }

  get beat(): string { return this.flow.beat.id ?? this.flow.beat.kind; }
  get phase(): string { return this.flow.phase; }
  get time(): number { return this.shotTime; }

  start(): void {
    this.host.stack.replace(this.screen);
    this.host.audio.setMusic('silent');
    this.host.audio.setPlace(null);
    this.flow.start();
  }

  tick(dt: number): void {
    if (this.shot) this.shotTime += dt;
    this.screen.askForSound(!this.host.audio.ready);
    this.flow.tick(dt);
    if (this.flow.phase !== 'playing') return;
    // By the time of the shot, not of the clock: on a slow machine the line stays as long as its picture.
    if (this.flow.beat.kind === 'shot') this.screen.say(this.flow.elapsed >= LINE_IN && this.flow.elapsed < this.flow.beat.seconds - LINE_OUT ? this.shot!.def.caption : null);
    const { firstLetter, letterEvery } = OPENING.title;
    if (this.beat === 'title') {
      while (this.stitches < LETTERS && this.flow.elapsed >= firstLetter + this.stitches * letterEvery) { this.stitches++; this.host.audio.openingCloth('stitch'); }
    }
  }

  /** Sound has just become possible: the music joins where the picture is. */
  heard(): void {
    void this.host.audio.loadOpening().then(() => { if (this.flow.phase === 'playing') this.host.audio.openingMusic(this.beat, this.flow.elapsed); });
  }

  private skip(): void {
    this.host.audio.stopOpening();
    this.flow.skip();
  }

  private prepare(beat: Beat, ready: () => void): void {
    const go = (build: () => void): void => {
      try { build(); drawn(ready); } catch (e) { console.error(e); this.flow.fail(); }
    };
    if (beat.kind === 'shot') {
      this.screen.wait(true);
      const def = OPENING.shots.find((s) => s.id === beat.id)!;
      void this.host.heroReady().then(() => {
        // Skipped or given up while the hero was loading.
        if (this.flow.phase === 'loading' && this.flow.beat === beat) go(() => this.film(def));
      });
    } else if (beat.kind === 'arrival') {
      if (this.flow.skipped) this.screen.wait(true);
      else { this.screen.say(OPENING.arrival.caption, true); this.host.audio.openingMusic('arrival'); }
      this.shot = null;
      // A moment for the line to appear before the page is busy with the Hearth.
      setTimeout(() => { if (this.flow.phase === 'loading') go(() => this.host.buildMenu()); }, 60);
    } else {
      // The picture never waits long for the sound: music that is late joins the beat it finds.
      const late = setTimeout(() => { ready(); this.heard(); }, MUSIC_WAIT);
      void this.host.audio.loadOpening().then(() => { clearTimeout(late); ready(); });
    }
  }

  private film(def: ShotDef): void {
    this.shot = filmShot(def);
    this.shotTime = 0;
    this.host.film(this.shot);
    this.host.audio.setPlace(def.biome);
  }

  private begin(beat: Beat): void {
    const { audio } = this.host;
    switch (beat.kind) {
      case 'studio':
        this.screen.studio(OPENING.studio!);
        break;
      case 'title': {
        this.screen.title();
        this.stitches = 0;
        audio.openingMusic('title');
        break;
      }
      case 'shot':
        this.shotTime = 0;
        this.screen.open();
        audio.openingCloth('open');
        audio.openingMusic(beat.id!);
        break;
      case 'arrival':
        audio.openingCloth('open');
        this.host.showMenu();
        break;
    }
  }
}
