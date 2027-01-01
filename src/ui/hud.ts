import { gearName } from './gearText';
import { BOSS_RULES, FEEL, PICKUPS, ROOMS } from '../data/balance';
import { getBoon } from '../data/props';
import { bossTitleOf, getEnemy } from '../data/enemies';
import { getEvent } from '../data/events';
import type { EliteTraitId } from '../data/eliteTraits';
import { bossBarHp, crownGuarded } from '../sim/bossRules';
import { STATUS_COLOR, STATUS_IDS, type StatusId } from '../data/elements';
import { HERO_ASSET_BY_CHARACTER } from '../data/heroAssets';
import { getRelic } from '../data/relics';
import { relicOf } from '../data/relicVfx';
import type { DeedEventKind } from '../sim/deeds';
import { getSigil } from '../data/sigils';
import type { Unsubscribe } from '../core/events';
import { FlashGate } from '../core/flashGate';
import type { InputManager } from '../input/input';
import type { IsoCamera } from '../render/isoCamera';
import type { CompileResult } from '../magic/compiler';
import { castAffordability } from '../sim/traits';
import { TEAM_ENEMY, type Actor, type Interactable } from '../sim/types';
import type { World } from '../sim/world';
import { BossCard, phaseNumeral } from './bossCard';
import { clear, h } from './dom';
import { ThreatMarks } from './threats';
import { eventText } from './events';
import { contentDescription, contentName, formatNumber, t, type StringKey } from './i18n';
import { threadsLine } from './hudText';
import { stationName } from './hearthText';
import { heroIcon, icon } from './icons';
import { Minimap } from './map';
import { castSpans } from './weave';
import type { RunState } from '../sim/run';
import { REACTIONS, type ReactionId } from '../data/elements';
import { TRACE_SLIP } from '../data/traces';
import { tracePrompt, traceTail, traceText } from './traceText';
import type { LessonDef } from '../data/lessons';
import { COURT_WORDS, VOICE_TIME, type BossMoment } from '../data/voices';
import { bossGreeting, bossLine } from '../narrative/voices';
import type { Profile } from '../save/save';
import { VoiceLine } from './voice';
import { Captions } from './captions';
import type { Action } from '../input/input';
import { reactionRecipe } from './loom';
import { shopCard } from './offers';
import { kbd, pathName, relicChip, relicName, sigilChip, sigilName } from './widgets';

/**
 * Combat HUD. Event-driven where possible; per-frame work only touches values that changed (bar
 * transforms, cooldown sweeps), so steady-state frames do no DOM text writes.
 */
const statusColor = (id: StatusId): string => `#${STATUS_COLOR[id].toString(16).padStart(6, '0')}`;

/** Thread wound in a metal channel. The winding slides back as the value falls; the numbers stand on it. */
class ResourceBar {
  readonly root: HTMLElement;
  readonly track: HTMLElement;
  private readonly fill: HTMLElement;
  private readonly trail: HTMLElement | null;
  private readonly now = h('b');
  private readonly of = h('span');
  private shown = -1;
  private trailValue = 1;
  private trailDelay = 0;
  private lastNow = -1;
  private lastMax = -1;

  constructor(cls: string, withTrail: boolean) {
    this.fill = h('div', { class: 'fill' });
    this.trail = withTrail ? h('div', { class: 'trail' }) : null;
    this.track = h('div', { class: 'track' }, this.trail, this.fill);
    this.root = h('div', { class: `bar ${cls}` }, this.track, h('div', { class: 'label' }, this.now, this.of));
  }

  set(value: number, max: number, dt: number): void {
    const pct = max > 0 ? Math.max(0, Math.min(1, value / max)) : 0;
    if (Math.abs(pct - this.shown) > 0.0005) {
      if (pct < this.shown) this.trailDelay = 0.4;
      else if (pct > this.trailValue) this.trailValue = pct;
      this.shown = pct;
      this.fill.style.transform = `translateX(${((pct - 1) * 100).toFixed(2)}%)`;
    }
    if (this.trail) {
      if (this.trailDelay > 0) this.trailDelay -= dt;
      else if (this.trailValue > pct) {
        this.trailValue = Math.max(pct, this.trailValue - dt * 1.2);
        this.trail.style.transform = `translateX(${((this.trailValue - 1) * 100).toFixed(2)}%)`;
      }
    }
    const now = Math.ceil(value);
    const of = Math.round(max);
    if (now !== this.lastNow) { this.lastNow = now; this.now.textContent = String(now); }
    if (of !== this.lastMax) { this.lastMax = of; this.of.textContent = ` / ${of}`; }
  }

  pulse(cls: string): void {
    this.root.classList.remove(cls);
    void this.root.offsetWidth; // restart the CSS animation
    this.root.classList.add(cls);
  }
}

interface Toast { el: HTMLElement; life: number; text: string }

/** Seconds the gold just gained stays beside the purse; more within it adds to the same number. */
const GOLD_GAIN = 1.4;

export class Hud {
  /** The Citadel shield hint shows once per floor. */
  private shieldHinted = false;
  /** Ruins hints shown once per floor (adoption and grimoire reads repeat often). */
  private adoptHinted = false;
  private readHinted = false;
  private pageHinted = false;
  /** Once-per-floor rule hints (bit flags): Void 1–8, Prison's Heart 16–64, Your Echo 128, Forest 256–2048, the Unraveler 4096, the Sovereign 8192–32768. */
  private voidHints = 0;
  /** Loom slot elements by slot index (the sever mark and the cut slot are classes on them). */
  private slotEls: HTMLElement[] = [];
  private lastSeverCode = -3;
  readonly root: HTMLElement;
  private readonly hp = new ResourceBar('hp', true);
  private readonly mana = new ResourceBar('mana', false);
  /** The hero's face, set when a run is bound. */
  private readonly face = h('div', { class: 'medal-face' });
  private readonly vitals = h('div', { class: 'vitals' });
  private readonly studs: HTMLElement[] = [];
  private readonly dashPips = h('div', { class: 'dash-pips' });
  private readonly revive = h('div', { class: 'revive' });
  /** Hero trait: name plus its live state (stars, threads, bound foes...). */
  private readonly trait = h('div', { class: 'trait-chip' });
  private readonly traitState = h('span', { class: 'trait-state' });
  private traitCode = -1;
  private readonly statuses = h('div', { class: 'statuses' });
  /** Timed boons from destructible objects: name and whole seconds left, rebuilt only when that text changes. */
  private readonly boons = h('div', { class: 'statuses' });
  private lastBoons = '';
  private readonly statusEls: HTMLElement[] = [];
  private readonly gold = h('div', { class: 'gold' });
  private readonly goldText = h('span');
  /** What the last second or so brought in, added up into one number. */
  private readonly goldGain = h('span', { class: 'gain' });
  private gained = 0;
  private gainLeft = 0;
  private readonly relicRow = h('div', { class: 'relic-row' });
  private readonly loomBar = h('div', { class: 'loom-bar' });
  private readonly rechargeOverlay = h('div', { class: 'recharge' });
  private readonly rechargeLabel = h('div', { class: 'recharge-label' });
  private readonly boss = h('div', { class: 'boss' });
  private readonly bossName = h('div', { class: 'boss-name' });
  /** The elite in this fight: what its trait is called and the rule it plays by. */
  private readonly elite = h('div', { class: 'elite', 'data-hud': 'elite' });
  private eliteId = 0;
  private readonly bossBar = new ResourceBar('boss-hp', true);
  /** What the player's elements left on the boss: names with stacks, rebuilt only when they change. */
  private readonly bossStatus = h('div', { class: 'statuses boss-status' });
  private lastBossStatus = 0;
  private readonly bossPhase = h('div', { class: 'boss-phase' });
  private readonly toasts = h('div', { class: 'toasts' });
  private readonly top = h('div', { class: 'hud-top' });
  /** Holds the toasts while the HUD is hidden (menus, results), so a save warning is never lost with it. */
  readonly toastLayer = h('div', { class: 'toast-layer' });
  private readonly prompt = h('div', { class: 'prompt' });
  private readonly vignette = h('div', { class: 'vignette' });
  private readonly hurt = h('div', { class: 'hurt-flash' });
  private readonly hurtGate = new FlashGate();
  /** Boss title card (art bible §8.2): cosmetic, skippable, never blocks control. */
  readonly card = new BossCard();
  private readonly hints = h('div', { class: 'hints' });
  readonly minimap = new Minimap();
  private readonly toastList: Toast[] = [];
  private readonly subs: Unsubscribe[] = [];
  private world: World | null = null;
  private compiledRef: CompileResult | null = null;
  private groupEls: Array<{ el: HTMLElement; cast: number }> = [];
  private lastCast = -1;
  private lastRecharge = -1;
  private lastAfford = -1;
  private lastGold = -1;
  private relicCount = -1;
  /** The Crimson Grail is full: its chip stays lit until a cast spills it. */
  private grailLit = false;
  /** When each relic's chip last beat, in the time of the world. */
  private readonly beatAt = new Map<string, number>();
  private dashCount = -1;
  private bossId = -1;
  /** The current boss's short name (before the first comma) for the phase toast. */
  private bossShort = '';
  private promptId: number | null = null;
  /** What the Peddler's goods do, shown while the hero stands by them. */
  private readonly offer = h('div', { class: 'offer' });
  private offerKey = '';
  /** One thing to learn, while it helps (docs/specs/ONBOARDING.md). */
  private readonly lesson = h('div', { class: 'lesson', role: 'status' });
  private lessonKey = '';
  /** What was just found along the way: a few lines, no pause, gone as soon as a fight begins. */
  private readonly slip = h('div', { class: 'slip', role: 'status' });
  private slipLeft = 0;
  /** What the boss says, under the hints: a hint that has to show covers it. */
  private readonly voice = new VoiceLine();
  /** Sounds written down (accessibility): fed by the sound itself, in app/main.ts. */
  readonly captions = new Captions();
  private speaker: string | null = null;
  /** The profile the bosses know the player by; without it they are silent. */
  knows: (() => Profile) | null = null;
  private lastPromptText = '';
  private lowHp = false;
  private time = 0;
  private lastStatusMask = -1;
  private noManaToast = 0;
  private readonly screenPos = { x: 0, y: 0 };

  private readonly threats = new ThreatMarks();

  constructor(private readonly input: InputManager) {
    this.gold.append(this.goldGain, icon('gold'), this.goldText);
    for (const id of STATUS_IDS) {
      const el = h('div', { class: 'status-chip', style: { '--sc': statusColor(id), display: 'none' } });
      this.statusEls.push(el);
      this.statuses.append(el);
    }
    this.loomBar.append(this.rechargeOverlay, this.rechargeLabel);
    for (const f of [0.66, 0.33]) this.studs.push(h('div', { class: 'stud', style: { left: `${f * 100}%` } }));
    this.bossBar.root.append(h('div', { class: 'stud end', style: { left: '0' } }), h('div', { class: 'stud end', style: { left: '100%' } }), ...this.studs);
    this.vitals.append(h('div', { class: 'medal' }, this.face), h('div', { class: 'vital-bars' }, this.hp.root, this.mana.root, h('div', { class: 'hud-sub' }, this.dashPips, this.revive, this.statuses, this.boons)));
    this.boss.append(this.bossName, this.bossBar.root, this.bossPhase, this.bossStatus);
    this.top.append(this.elite, this.boss, this.toasts);
    this.root = h('div', { id: 'hud' },
      this.vignette,
      this.hurt,
      this.threats.root,
      this.card.root,
      h('div', { class: 'hud-tl' },
        this.vitals,
        this.trait,
      ),
      h('div', { class: 'hud-tr' }, this.gold, this.minimap.canvas, this.relicRow),
      // Boss bar and toasts share one top-center column, so a long name or a big UI scale stacks them, never overlaps.
      this.top,
      this.prompt, this.offer, this.lesson, this.slip, this.voice.root,
      h('div', { class: 'hud-bottom' }, this.loomBar),
      this.hints, this.captions.root,
    );
    this.refreshHints();
  }

  setVisible(v: boolean): void {
    this.root.classList.toggle('visible', v);
    (v ? this.top : this.toastLayer).append(this.toasts);
  }

  refreshHints(): void {
    clear(this.hints);
    const row = (action: 'loom' | 'map' | 'pause', key: StringKey) => h('div', { 'data-action': action }, kbd(this.input.glyph(action)), t(key));
    this.hints.append(row('loom', this.world?.hub ? 'arsenal.tab' : 'hud.loomHint'), row('map', 'hud.mapHint'), row('pause', 'hud.pauseHint'));
    this.lastPromptText = '';
  }

  bind(world: World): void {
    this.unbind();
    this.world = world;
    // The Weavers' Hearth: no fight, no build, one room. CSS (#hud.hub) hides health, mana, gold, the minimap, the
    // relics, the Loom bar and the map hint; the prompts, toasts and the hints for the arsenal and the pause stay.
    this.captions.clear();
    this.root.classList.toggle('hub', world.hub);
    this.refreshHints();
    // The HUD is built before the saved language is applied, so its fixed words are written here.
    this.rechargeLabel.textContent = t('hud.recharging');
    STATUS_IDS.forEach((id, i) => { this.statusEls[i].textContent = t(`status.${id}` as StringKey); });
    // In a fight only health, mana, spells and danger stay on screen (#hud.fight hides the rest).
    const at = world.rooms.current;
    this.root.classList.toggle('fight', at >= 0 && world.rooms.state[at].phase === 'active');
    this.showFace(world);
    this.shieldHinted = false;
    this.adoptHinted = false;
    this.readHinted = false;
    this.pageHinted = false;
    this.voidHints = 0;
    this.compiledRef = null;
    this.lastGold = -1;
    this.relicCount = -1;
    this.grailLit = false;
    this.beatAt.clear();
    this.dashCount = -1;
    this.bossId = -1;
    this.hurtGate.reset();
    this.promptId = null;
    this.lastStatusMask = -1;
    this.traitCode = -1;
    this.boss.classList.remove('visible');
    this.card.skip();
    this.voice.hush();
    this.speaker = null;
    this.prompt.classList.remove('visible');
    this.endSlip();
    this.showElite(0, null);
    this.dropNews();
    const ev = world.events;
    this.subs.push(
      ev.on('playerHurt', () => {
        if (!this.hurtGate.open(this.time)) return;
        this.hurt.classList.remove('on');
        void this.hurt.offsetWidth;
        this.hurt.classList.add('on');
      }),
      ev.on('heal', (e) => { if (e.amount >= 1) this.hp.pulse('heal'); }),
      ev.on('roomLocked', () => {
        this.root.classList.add('fight');
        this.toast(t('toast.roomSealed'), 'warn');
      }),
      ev.on('roomCleared', () => {
        this.root.classList.remove('fight');
        this.toast(t('toast.roomCleared'), 'good big');
      }),
      // The Void rift is the floor's secret wall once the rift is open (spec C7c).
      ev.on('secretRevealed', () => this.toast(t(world.floor.rift ? 'toast.riftOpen' : 'toast.secret'), world.floor.rift ? 'warn big' : 'good')),
      ev.on('deed', (e) => this.relicActs(e.kind, world.time)),
      ev.on('noMana', () => {
        this.mana.pulse('short');
        if (this.noManaToast <= 0) { this.toast(t('toast.noMana'), 'warn'); this.noManaToast = 2.5; }
      }),
      ev.on('pickup', (e) => {
        if (e.kind === 'mana') this.mana.pulse('gain');
        if (!e.boon) return;
        const b = getBoon(e.boon);
        this.toast(t('toast.boon', { name: contentName(b.id, b.name), text: contentDescription(b.id, b.description) }), 'boon');
      }),
      ev.on('propBreak', (e) => { if (e.reward === 'sigil') this.toast(t('toast.propSigil'), 'gold big'); }),
      ev.on('purchaseFailed', (e) => this.toast(t(e.reason === 'gold' ? 'toast.noGold' : e.reason === 'owned' ? 'toast.ownedRelic' : 'toast.fullHealth'), 'warn')),
      ev.on('interactRefused', (e) => this.toast(t(`toast.refused.${e.kind}`), 'warn')),
      ev.on('loot', (e) => {
        if (e.kind === 'sigil' && e.id) this.toast(t(getSigil(e.id).fusion ? 'toast.fused' : 'toast.newSigil', { name: sigilName(e.id) }), `t-${getSigil(e.id).rarity}`);
        else if (e.kind === 'relic' && e.id) this.toast(t('toast.newRelic', { name: relicName(e.id) }), `t-${getRelic(e.id).rarity}`);
        else if (e.kind === 'catalyst') this.toast(t('toast.catalyst'), 'good');
        else if (e.kind === 'echoes') this.toast(t('toast.echoCache', { n: e.amount }), 'good');
        else if (e.kind === 'gold') this.toast(t('toast.purse'), 'good');
      }),
      ev.on('eventResolved', (e) => {
        const option = getEvent(e.eventId).options.find((o) => o.id === e.optionId)!;
        if (option.effects.some((x) => x.op === 'readTheFloor')) this.toast(t('toast.floorRead'), 'good');
      }),
      ev.on('pathTaken', (e) => this.toast(t('toast.pathTaken', { sigil: sigilName(e.sigil), path: pathName(e.path) }), 'good')),
      ev.on('fusionFailed', (e) => { if (e.reason === 'gold') this.toast(t('toast.fusionNoGold'), 'warn'); }),
      ev.on('playerDeath', (e) => { if (e.revived) this.toast(t('toast.revived'), 'good big'); }),
      ev.on('bossIntro', (e) => {
        const name = this.showBossBar(e.id, e.name);
        // The card says it now: the "room seals" toast emitted in the same tick would sit on top of it (Phase 6 review).
        this.dropToast(t('toast.roomSealed'));
        this.card.intro(name);
        this.speaker = e.id;
        const profile = this.knows?.();
        if (profile) this.voice.say(bossGreeting(e.id, profile, world.run.character.id), VOICE_TIME.afterIntro);
      }),
      ev.on('bossPhase', (e) => {
        this.showPhase(e.phase);
        // Named after the boss on screen (it read "Thornveil grows wilder" for every boss before C8). Since Phase 6
        // the line is on the boss card (with the phase numeral) instead of a toast.
        if (e.phase > 1) {
          const short = this.bossShort || t('room.boss');
          this.card.phase(short, t('toast.bossPhase', { name: short }), t('hud.phase', { n: phaseNumeral(e.phase) }));
          this.bossSays(e.phase === 2 ? 'phase2' : 'phase3', VOICE_TIME.afterPhase);
        }
      }),
      ev.on('eliteMet', (e) => this.showElite(e.actorId, e.trait)),
      ev.on('traceFound', (e) => this.showSlip(e.id, e.mark)),
      ev.on('roomLocked', () => this.endSlip()),
      ev.on('interactPrompt', (e) => { this.promptId = e.id; this.lastPromptText = ''; }),
      ev.on('kill', (e) => {
        if (!e.boss) return;
        this.boss.classList.remove('visible');
        if (!world.actors.some((a) => a.alive && a.def?.boss)) this.bossSays('fall');
        // Only the floor boss opens the exit; a secret boss (the Wax Twins) just falls.
        if (e.enemyId === world.biome.bossId) this.toast(t('toast.portal'), 'gold big');
        else {
          const title = bossTitleOf(getEnemy(e.enemyId));
          this.toast(t('toast.bossDown', { name: contentName(title.id, title.name) }), 'good big');
        }
      }),
      ev.on('echoStolen', (e) => this.toast(t('toast.echoStolen', { n: e.amount }), 'warn')),
      ev.on('echoReturned', (e) => this.toast(t('toast.echoReturned', { n: e.amount }), 'good')),
      ev.on('thiefEscaped', (e) => { if (e.amount > 0) this.toast(t('toast.thiefEscaped', { n: e.amount }), 'warn'); }),
      ev.on('twinFlame', (e) => {
        this.bossSays(e.relit ? 'relit' : 'snuffed');
        if (e.relit) this.toast(t('toast.twinRelit'), 'warn');
        else this.toast(t('toast.twinSnuffed', { s: BOSS_RULES.waxTwins.snuffWindow }), 'warn big');
      }),
      // Citadel: the shield hint shows once per floor (blocks are frequent); the others on each event.
      ev.on('guarded', (e) => {
        if (this.shieldHinted || world.actorById(e.actorId)?.team !== TEAM_ENEMY) return;
        this.shieldHinted = true;
        this.toast(t('toast.guarded'), 'warn');
      }),
      ev.on('latch', (e) => { if (e.attached && e.drain === 0) this.toast(t('toast.latched'), 'warn'); }),
      ev.on('guardBreak', () => this.toast(t('toast.guardBreak'), 'good big')),
      ev.on('maze', (e) => { if (e.step === 0) this.toast(t('toast.maze'), 'warn big'); }),
      // Ruins: adoption and the first read are one-time hints; tearing a page and the mimic always show.
      ev.on('glyphAdopt', () => {
        if (this.adoptHinted) return;
        this.adoptHinted = true;
        this.toast(t('toast.adopt'), 'warn');
      }),
      ev.on('grimoire', (e) => {
        if (e.state === 'interrupted') this.toast(t('toast.interrupted'), 'good big');
        else if (e.state === 'blank') this.toast(t('toast.blank'), 'good big');
        else if (e.state === 'read' && !this.readHinted) {
          this.readHinted = true;
          this.toast(t('toast.read'), 'warn');
        }
      }),
      ev.on('pageTurn', (e) => {
        if (e.state !== 'rise' || this.pageHinted) return;
        this.pageHinted = true;
        this.toast(t('toast.pageTurn'), 'warn big');
      }),
      ev.on('mimic', (e) => this.toast(t('toast.mimic', { kind: t(`delivery.${e.delivery}`) }), 'warn big')),
      ev.on('shelves', (e) => { if (e.step === 0) this.toast(t('toast.shelves'), 'warn big'); }),
      // Void: each new rule explains itself once per floor; the sever always speaks (it changes the player's Loom).
      ev.on('swallow', (e) => { if (!e.released) this.voidHint(1, 'toast.swallow'); }),
      ev.on('link', (e) => { if (e.linked) this.voidHint(2, 'toast.link'); }),
      ev.on('leaving', (e) => { if (e.kind === 'banner' && e.laid) this.voidHint(262144, 'toast.banner'); }),
      ev.on('veil', (e) => { if (e.on) this.voidHint(524288, 'toast.veil'); }),
      ev.on('bubble', (e) => { if (e.formed) this.voidHint(4, 'toast.bubble'); }),
      ev.on('rift', (e) => { if (e.opened) this.voidHint(8, 'toast.rift'); }),
      ev.on('patch', (e) => { if (e.state === 'cut') this.voidHint(4096, 'toast.patch', 'warn big'); }),
      ev.on('sever', (e) => {
        if (e.state === 'mark' && world.sever.mark >= 0 && this.lastSeverCode === -1) this.toast(t('toast.severMark', { key: this.input.glyph('interact') }), 'warn big');
        else if (e.state === 'cut') this.toast(t('toast.severCut', { n: e.slot + 1, s: BOSS_RULES.unraveler.sever.duration }), 'warn');
        else if (e.state === 'restore') this.toast(t('toast.severRestored'), 'good');
      }),
      // Prison's Heart: the guard and the arena rules explain themselves once per floor; the Mantle's opening and
      // re-knitting always speak (they flip whether the Crown can be hurt).
      ev.on('immune', (e) => {
        const target = world.actorById(e.targetId);
        if (target && crownGuarded(world, target)) this.voidHint(16, 'toast.crownGuarded');
      }),
      ev.on('mantle', (e) => {
        if (e.open) this.toast(t('toast.mantleOpen', { s: BOSS_RULES.sovereign.openTime }), 'good big');
        else this.toast(t('toast.mantleKnit'), 'warn');
      }),
      ev.on('reel', () => this.voidHint(32, 'toast.reel')),
      ev.on('reelBack', () => this.voidHint(8192, 'toast.reelBack', 'warn')),
      // The Crown's orders are its voice; the first of each sort says what to do.
      ev.on('order', (e) => {
        if (e.state !== 'given') return;
        this.voice.say(COURT_WORDS[e.word]);
        if (e.word === 'go') this.voidHint(16384, 'toast.orderGo', 'warn big'); else this.voidHint(32768, 'toast.order', 'warn big');
      }),
      ev.on('wear', (e) => {
        if (e.state === 'caught') this.toast(t('toast.worn', { key: this.input.glyph('dash') }), 'warn big');
        if (e.state === 'caught' || e.state === 'out' || e.state === 'freed') this.voice.say(COURT_WORDS[e.state]);
      }),
      ev.on('handClose', (e) => { if (!e.landed) this.voidHint(64, 'toast.handClose'); }),
      // Your Echo: each phase names its rule; the hesitation (its weak point) is explained on the first one.
      ev.on('echo', (e) => {
        if (e.kind === 'repertoire') this.toast(t(e.phase >= 3 ? 'toast.echoMirror' : e.phase === 2 ? 'toast.echoPrevious' : 'toast.echoLoom'), 'warn big');
        else if (e.kind === 'hesitate') this.voidHint(128, 'toast.echoHesitate');
      }),
      ev.on('steps', (e) => { if (e.state === 'gone') this.voidHint(65536, 'toast.echoSteps', 'warn big'); }),
      ev.on('hands', (e) => { if (e.state === 'raised' && e.index === 0) this.voidHint(131072, 'toast.echoHands', 'warn big'); }),
      // Forest: the Mend, the cage and the uproot explain themselves once per floor; so does the first snuffed lantern.
      ev.on('mend', (e) => {
        if (e.state === 'start') this.voidHint(256, 'toast.mend');
        else if (e.state === 'interrupted') this.voidHint(512, 'toast.mendSnuffed', 'good');
      }),
      ev.on('bossCore', (e) => {
        if (!e.exposed || this.voidHints & 1024) return;
        if (world.actors.some((a) => a.alive && a.def?.boss?.rules === 'warden')) this.voidHint(1024, 'toast.cageOpen', 'good');
      }),
      ev.on('uproot', () => this.voidHint(2048, 'toast.uproot', 'warn big')),
    );
    // A HUD rebuilt mid-fight (language switch) picks the running boss up again: its intro will not come twice.
    const boss = this.bossActor(world);
    if (boss?.def) {
      const title = bossTitleOf(boss.def);
      this.showBossBar(title.id, title.name);
      this.speaker = title.id;
    }
    this.showPhase(boss?.phase ?? 1);
  }

  private showPhase(n: number): void {
    this.bossPhase.textContent = t('hud.phase', { n });
    this.studs.forEach((el, i) => el.classList.toggle('done', n > i + 1));
  }

  /** The hero's portrait in the medallion, cropped to the face; a hero without one shows its icon. */
  private showFace(world: World): void {
    const c = world.run.character;
    const portrait = HERO_ASSET_BY_CHARACTER.get(c.id)?.portrait;
    this.face.style.setProperty('--hero', `#${c.accent.toString(16).padStart(6, '0')}`);
    clear(this.face);
    if (portrait) {
      const [x, y, w] = portrait.face;
      this.face.style.backgroundImage = `url("${import.meta.env.BASE_URL}${portrait.url}")`;
      this.face.style.backgroundSize = `${(100 / w).toFixed(1)}%`;
      this.face.style.backgroundPosition = `${(((x - w / 2) / (1 - w)) * 100).toFixed(1)}% ${(((y - w / 2) / (1 - w)) * 100).toFixed(1)}%`;
    } else {
      this.face.style.backgroundImage = 'none';
      const mark = heroIcon(c.id, c.accent);
      if (mark) this.face.append(mark);
    }
  }

  /** Shows the boss bar under the boss's localized name, which it returns. */
  private showBossBar(id: string, fallback: string): string {
    const name = contentName(id, fallback);
    this.bossName.textContent = name;
    this.bossShort = name.split(',')[0];
    this.boss.classList.add('visible');
    this.bossId = -1;
    return name;
  }

  unbind(): void {
    for (const u of this.subs) u();
    this.subs.length = 0;
    this.world = null;
    this.threats.clear();
  }

  private chipOf(id: string): Element | null {
    return this.relicRow.querySelector(`[data-relic="${id}"]`);
  }

  /** The chip of a relic that has just acted beats once; several deeds in one moment are one beat. */
  private relicActs(kind: DeedEventKind, now: number): void {
    const id = relicOf(kind);
    if (now - (this.beatAt.get(id) ?? -1) < 0.3) return;
    this.beatAt.set(id, now);
    const chip = this.chipOf(id);
    if (!chip) return;
    chip.classList.remove('acts');
    void (chip as HTMLElement).offsetWidth; // restart the CSS animation
    chip.classList.add('acts');
  }

  toast(text: string, kind = ''): void {
    if (this.toastList.some((x) => x.text === text && x.life > 1.6)) return;
    const el = h('div', { class: `toast ${kind}`, text });
    this.toasts.append(el);
    this.toastList.push({ el, life: kind.includes('bought') ? 7 : kind.includes('big') ? 3 : 2.4, text });
    while (this.toastList.length > 4) this.toastList.shift()!.el.remove();
  }

  /** The journey is over: its news has nothing more to tell, and would lie over the results. What is said after this stays. */
  dropNews(): void {
    for (const toast of this.toastList) toast.el.remove();
    this.toastList.length = 0;
  }

  /** Removes a toast still on screen (by its text), when something else now carries its message. */
  private dropToast(text: string): void {
    for (let i = this.toastList.length - 1; i >= 0; i--) {
      if (this.toastList[i].text !== text) continue;
      this.toastList[i].el.remove();
      this.toastList.splice(i, 1);
    }
  }

  private voidHint(bit: number, key: StringKey, kind = 'warn'): void {
    if (this.voidHints & bit) return;
    this.voidHints |= bit;
    this.toast(t(key), kind);
  }

  /** Sever state as one code: the cut slot (≥ 0), else the marked slot offset by 100, else -1. */
  private updateSever(world: World): void {
    const severed = world.run.severedSlot;
    const mark = world.sever.ownerId && severed === null ? world.sever.mark : -1;
    const code = severed !== null ? severed : mark >= 0 ? 100 + mark : -1;
    if (code === this.lastSeverCode) return;
    this.lastSeverCode = code;
    this.slotEls.forEach((el, i) => {
      el.classList.toggle('severed', severed === i);
      el.classList.toggle('sever-mark', mark === i);
      const has = el.querySelector('.sever-scissors');
      if (mark === i && !has) el.append(icon('scissors', 'sever-scissors'));
      else if (mark !== i && has) has.remove();
    });
  }

  private buildLoom(world: World): void {
    const run = world.run;
    const compiled = run.compiled;
    this.compiledRef = compiled;
    for (const g of this.groupEls) g.el.remove();
    this.groupEls = [];
    this.slotEls = [];
    this.lastSeverCode = -2;
    const castOfSlot = castSpans(compiled);
    let current: { el: HTMLElement; cast: number } | null = null;
    for (let s = 0; s < run.loom.length; s++) {
      const cast = castOfSlot.get(s) ?? -1;
      if (!current || current.cast !== cast || cast === -1) {
        current = { el: h('div', { class: cast >= 0 ? 'cast-group' : 'cast-group loose' }), cast };
        this.groupEls.push(current);
        this.loomBar.insertBefore(current.el, this.rechargeOverlay);
      }
      const id = run.loom[s];
      const slot = id ? sigilChip(id, 'hud-slot', 'div', {}, run.paths.get(id)) : h('div', { class: 'hud-slot empty' });
      this.slotEls.push(slot);
      current.el.append(slot);
    }
    this.lastCast = -1;
    this.lastAfford = -1;
  }

  private bossActor(world: World): Actor | null {
    if (this.bossId >= 0) {
      const a = world.actorById(this.bossId);
      if (a && a.alive) return a;
    }
    // The Hollow Sovereign's Mantle is a guard, not the boss: the bar follows the Crown.
    const b = world.actors.find((a) => a.alive && a.def?.archetype === 'boss' && a.def.boss?.role !== 'mantle')
      ?? world.actors.find((a) => a.alive && a.def?.archetype === 'boss');
    this.bossId = b ? b.id : -1;
    return b ?? null;
  }

  private updateBossStatus(b: Actor): void {
    // A small rolling code of "which status, how many stacks", so quiet frames build no text.
    let code = 1;
    for (let i = 0; i < STATUS_IDS.length; i++) code = (Math.imul(code, 31) + (b.status.time[i] > 0 ? 1 + b.status.stacks[i] : 0)) | 0;
    if (code === this.lastBossStatus) return;
    this.lastBossStatus = code;
    clear(this.bossStatus);
    STATUS_IDS.forEach((id, i) => {
      if (b.status.time[i] <= 0) return;
      const n = b.status.stacks[i];
      this.bossStatus.append(h('div', { class: 'status-chip', style: { '--sc': statusColor(id) }, text: `${t(`status.${id}` as StringKey)}${n > 1 ? ` ×${n}` : ''}` }));
    });
  }

  /** Rebuilt only when the goods in reach, their price tag's color or the Loom they are judged against change. */
  private updateOffer(it: Interactable | undefined, run: RunState): void {
    const shop = it && (it.kind === 'shopSigil' || it.kind === 'shopRelic') ? it : undefined;
    const key = shop ? `${shop.id}/${run.gold >= shop.price}/${run.bag.length}/${run.loom.join()}` : '';
    if (key === this.offerKey) return;
    this.offerKey = key;
    clear(this.offer);
    const card = shop && shopCard(shop, run);
    if (card) this.offer.append(card);
    this.offer.classList.toggle('visible', !!card);
  }

  /** The hint on screen (app/coach.ts), rebuilt when it or the device in hand changes. */
  showLesson(def: LessonDef | null, reaction: ReactionId | null): void {
    const pad = this.input.lastDevice === 'gamepad';
    const tap = def?.id === 'cast' && !!this.knows?.().settings.castToggle;
    const key = def ? `${def.id}/${pad}/${tap}/${def.id === 'reaction' ? reaction : def.keys.map((k) => this.lessonKeys(k).join()).join()}` : '';
    if (key === this.lessonKey) return;
    this.lessonKey = key;
    this.lesson.classList.toggle('visible', !!def);
    if (!def) return; // the words stay for the fade
    clear(this.lesson);
    const r = def.id === 'reaction' ? REACTIONS.find((x) => x.id === reaction) : undefined;
    const text = t(`lesson.${def.id}${tap ? '.tap' : ''}${pad && def.pad ? '.pad' : ''}` as StringKey, r ? { name: contentName(`react.${r.id}`, r.name), recipe: reactionRecipe(r) } : {});
    // `{0}` in the sentence is where its key goes.
    const [before, after = ''] = text.split('{0}');
    this.lesson.append(before, ...(def.keys.length ? this.lessonKeys(def.keys[0]).map(kbd) : []), after);
  }

  private lessonKeys(k: LessonDef['keys'][number]): string[] {
    // Spelled out: a newcomer may not know what LMB stands for.
    const mouse: Record<string, StringKey> = { Mouse0: 'lesson.lmb', Mouse2: 'lesson.rmb' };
    const said = (a: Action) => {
      const word = this.input.lastDevice === 'gamepad' ? undefined : mouse[this.input.bindings.keys[a][0]];
      return word ? t(word) : this.input.glyph(a);
    };
    if (k !== 'move') return [said(k)];
    return this.input.lastDevice === 'gamepad' ? [t('lesson.stick')] : (['moveUp', 'moveLeft', 'moveDown', 'moveRight'] as const).map((a) => this.input.glyph(a));
  }

  /** An echo has just asked its question on screen, so only what it does is told; a thing is told whole. */
  private showSlip(id: string, mark: string): void {
    const text = traceText(id), tail = traceTail(id, mark), said = text.options ? tail! : text.text;
    clear(this.slip);
    this.slip.append(h('h3', { text: text.title }), h('p', { text: said }), ...(tail && !text.options ? [h('p', { class: 'slip-own', text: tail })] : []),
      h('span', { class: 'slip-kept' }, icon('book'), t('trace.kept')));
    this.slip.classList.add('visible');
    this.slipLeft = TRACE_SLIP.least + this.slip.textContent!.length / TRACE_SLIP.lettersPerSecond;
  }

  private bossSays(moment: BossMoment, wait = 0): void {
    const profile = this.knows?.();
    if (profile) this.voice.say(bossLine(this.speaker, moment, profile.runs), wait);
  }

  private showElite(id: number, trait: EliteTraitId | null): void {
    this.eliteId = id;
    this.elite.classList.toggle('visible', !!trait);
    if (trait) this.elite.replaceChildren(h('b', { text: t(`elite.${trait}`) }), h('span', { text: t(`elite.${trait}.rule`) }));
  }

  private endSlip(): void {
    this.slipLeft = 0;
    this.slip.classList.remove('visible');
  }

  private promptText(it: Interactable, world: World): string {
    if (it.kind === 'station') return t('prompt.station', { name: stationName(it.itemId!) });
    if (it.kind === 'mechanism') return t(`prompt.${it.itemId}` as StringKey);
    if (it.kind === 'feature') return eventText(it.itemId!).prompt;
    if (it.kind === 'trace') return tracePrompt(it.itemId!);
    const name = it.itemId ? (it.kind === 'shopRelic' ? relicName(it.itemId) : it.kind === 'shopSigil' ? sigilName(it.itemId) : '') : it.kind === 'shopGear' ? gearName(it.gear![0].def) : '';
    return t(`prompt.${it.kind}` as StringKey, { name, price: it.price, hp: Math.round(world.player.maxHp * ROOMS.shrineHpCost) });
  }

  /** Trait chip: a numeric state code per hero, so the text is rebuilt only when the state changes. */
  private updateTrait(world: World): void {
    const tr = world.run.character.trait;
    const s = world.traits;
    let code = 0;
    switch (tr.kind) {
      case 'threads': code = s.threads.length * 1000 + Math.round(s.rechargeCut * 100); break;
      case 'chainLinks': code = s.bound.length; break;
      case 'bloodPrice': {
        const casts = world.run.compiled.casts;
        const next = casts.length ? casts[world.ps.castIndex % casts.length].mana * world.stats.manaCostMul : 0;
        code = next > world.ps.mana ? 1 : 0;
        break;
      }
      case 'constellation': code = s.stars; break;
      case 'hybridWeave': {
        const room = world.map.roomAt(world.player.x, world.player.y);
        code = s.hybridRoom === (room >= 0 ? room : world.rooms.current) ? 0 : 1;
        break;
      }
      default: code = 0;
    }
    if (code === this.traitCode) return;
    const first = this.traitCode < 0;
    this.traitCode = code;
    if (first) {
      const c = world.run.character;
      clear(this.trait);
      this.trait.append(h('b', { text: contentName(c.traitText.id, c.traitText.name) }), this.traitState);
    }
    let text = '';
    switch (tr.kind) {
      case 'threads': text = threadsLine(s.threads.length, s.rechargeCut); break;
      case 'chainLinks': text = code > 0 ? t('hud.trait.chainLinks', { n: code }) : ''; break;
      case 'bloodPrice': text = code ? t('hud.trait.bloodPrice') : ''; break;
      case 'constellation': text = t('hud.trait.constellation', { n: code }); break;
      case 'hybridWeave': text = t(code ? 'hud.trait.hybridReady' : 'hud.trait.hybridSpent'); break;
      default: text = '';
    }
    this.traitState.textContent = text;
    this.trait.classList.toggle('active', code > 0);
  }

  /** `rem`: the UI's root font size in px, for what is placed by position rather than by style. */
  update(dt: number, cam: IsoCamera, width: number, height: number, rem: number): void {
    const world = this.world;
    if (!world) return;
    this.time += dt;
    this.card.update(dt);
    if (this.gainLeft > 0 && (this.gainLeft -= dt) <= 0) this.goldGain.classList.remove('on');
    if (this.noManaToast > 0) this.noManaToast -= dt;
    const p = world.player;
    const ps = world.ps;
    const stats = world.stats;
    const run = world.run;
    this.threats.update(world, cam, width, height, rem);
    this.hp.set(p.hp, p.maxHp, dt);
    this.mana.set(ps.mana, stats.maxMana, dt);

    // Dash pips.
    if (this.dashCount !== stats.dashCharges) {
      this.dashCount = stats.dashCharges;
      clear(this.dashPips);
      for (let i = 0; i < stats.dashCharges; i++) this.dashPips.append(h('div', { class: 'dash-pip' }, h('i')));
    }
    const pips = this.dashPips.children;
    for (let i = 0; i < pips.length; i++) {
      const fillEl = pips[i].firstElementChild as HTMLElement;
      const v = i < ps.dashCharges ? 1 : i === ps.dashCharges ? ps.dashRechargeTimer / FEEL.dashRecharge : 0;
      const tr = `scaleX(${v.toFixed(2)})`;
      if (fillEl.style.transform !== tr) fillEl.style.transform = tr;
    }
    const reviveReady = run.revivesLeft() > 0;
    if (reviveReady !== (this.revive.childElementCount > 0)) {
      clear(this.revive);
      if (reviveReady) this.revive.append(icon('heart'), t('hud.revive'));
    }

    this.updateTrait(world);

    // Player statuses (bitmask compare avoids DOM writes when nothing changes).
    let mask = 0;
    for (let i = 0; i < STATUS_IDS.length; i++) if (p.status.time[i] > 0) mask |= 1 << i;
    if (mask !== this.lastStatusMask) {
      this.lastStatusMask = mask;
      for (let i = 0; i < STATUS_IDS.length; i++) this.statusEls[i].style.display = mask & (1 << i) ? 'flex' : 'none';
    }

    let boons = '';
    for (const b of run.boons) boons += `${b.def.id}:${Math.ceil(b.left)};`;
    if (boons !== this.lastBoons) {
      this.lastBoons = boons;
      clear(this.boons);
      for (const b of run.boons) this.boons.append(h('div', { class: 'status-chip boon' }, t('hud.boon', { name: contentName(b.def.id, b.def.name), s: Math.ceil(b.left) })));
    }

    // Gold + relics.
    if (run.gold !== this.lastGold) {
      if (this.lastGold >= 0 && run.gold > this.lastGold) {
        this.gained = (this.gainLeft > 0 ? this.gained : 0) + run.gold - this.lastGold;
        this.gainLeft = GOLD_GAIN;
        this.goldGain.textContent = `+${formatNumber(this.gained)}`;
        this.goldGain.classList.add('on');
        this.gold.classList.remove('bump', 'hoard');
        void this.gold.offsetWidth;
        this.gold.classList.add(this.gained >= PICKUPS.purse[1] ? 'hoard' : 'bump');
      }
      this.lastGold = run.gold;
      this.goldText.textContent = formatNumber(run.gold);
    }
    if (run.relics.length !== this.relicCount) {
      this.relicCount = run.relics.length;
      clear(this.relicRow);
      for (const id of run.relics) this.relicRow.append(relicChip(id, 'relic-chip', {}, run.relics));
      this.grailLit = false;
    }
    if (this.grailLit !== world.deeds.brimming) {
      this.grailLit = world.deeds.brimming;
      this.chipOf(relicOf('grail'))?.classList.toggle('ready', this.grailLit);
    }

    // Loom bar.
    if (run.compiled !== this.compiledRef) this.buildLoom(world);
    this.updateSever(world);
    const casts = run.compiled.casts;
    const active = casts.length ? ps.castIndex % casts.length : -1;
    if (active !== this.lastCast) {
      this.lastCast = active;
      for (const g of this.groupEls) g.el.classList.toggle('active', g.cast === active);
    }
    // One base-3 digit per cast: paid in mana, paid in health (Vessa), or not at all.
    let afford = 1;
    for (let i = casts.length - 1; i >= 0; i--) { const a = castAffordability(world, casts, i); afford = afford * 3 + (a === 'mana' ? 0 : a === 'blood' ? 1 : 2); }
    if (afford !== this.lastAfford) {
      this.lastAfford = afford;
      for (const g of this.groupEls) {
        const digit = g.cast >= 0 ? Math.floor(afford / 3 ** g.cast) % 3 : 0;
        g.el.classList.toggle('blood-paid', digit === 1);
        g.el.classList.toggle('unaffordable', digit === 2);
      }
    }
    // The recharge winds a thread under the slots; nothing is written while the Loom is ready.
    const recharge = ps.recharge > 0 ? Math.round((ps.recharge / Math.max(0.01, ps.rechargeTotal)) * 1000) : 0;
    if (recharge !== this.lastRecharge) {
      this.lastRecharge = recharge;
      this.loomBar.classList.toggle('recharging', recharge > 0);
      this.rechargeOverlay.style.setProperty('--p', String(recharge / 1000));
    }

    if (this.eliteId && !world.actorById(this.eliteId)) this.showElite(0, null);

    // Boss bar.
    if (this.boss.classList.contains('visible')) {
      const b = this.bossActor(world);
      if (b) {
        // A boss pair shares one bar (a snuffed twin counts as empty until it relights).
        const bar = bossBarHp(world, b);
        this.bossBar.set(bar.hp, bar.maxHp, dt);
        this.updateBossStatus(b);
        this.boss.classList.toggle('immune', b.ai?.state === 'transition' || crownGuarded(world, b));
      }
    }

    // Interact prompt, above the interactable. A seam's sits at the hero's feet: above, it would cover the gate.
    const it = this.promptId !== null ? world.rooms.interactableById(this.promptId) : undefined;
    if (it && !it.used) {
      const text = this.promptText(it, world);
      if (text !== this.lastPromptText) {
        this.lastPromptText = text;
        clear(this.prompt);
        this.prompt.append(kbd(this.input.glyph('interact')), text);
      }
      this.prompt.classList.toggle('cant', it.price > 0 && run.gold < it.price);
      const below = it.kind === 'station' && it.itemId!.startsWith('station.seam.');
      if (cam.toScreen(it.x, it.y, below ? -0.9 : 2.4, width, height, this.screenPos)) {
        this.prompt.classList.add('visible');
        this.prompt.style.transform = `translate(${Math.round(this.screenPos.x)}px, ${Math.round(this.screenPos.y)}px) translate(-50%, ${below ? 0 : -100}%)`;
      } else this.prompt.classList.remove('visible');
    } else this.prompt.classList.remove('visible');

    this.updateOffer(it && !it.used ? it : undefined, run);

    // Low-health vignette.
    const low = p.alive && p.hp / p.maxHp < 0.25;
    if (low !== this.lowHp) {
      this.lowHp = low;
      this.vignette.classList.toggle('low', low);
      this.vitals.classList.toggle('low', low);
    }

    this.minimap.update(dt, world, cam, this.time);
    if (this.slipLeft > 0 && (this.slipLeft -= dt) <= 0) this.endSlip();
    this.voice.update(dt);
    this.captions.update(dt);
  }

  /** Casting is on by a tap: no finger on the button says so, the Loom does. */
  showCasting(on: boolean): void {
    if (on === this.castingShown) return;
    this.castingShown = on;
    this.loomBar.classList.toggle('casting', on);
  }
  private castingShown = false;

  /** Toast lifetimes: they run on every screen, with or without a world. */
  updateToasts(dt: number): void {
    for (let i = this.toastList.length - 1; i >= 0; i--) {
      const toast = this.toastList[i];
      toast.life -= dt;
      if (toast.life <= 0.4 && !toast.el.classList.contains('out')) toast.el.classList.add('out');
      if (toast.life <= 0) {
        toast.el.remove();
        this.toastList.splice(i, 1);
      }
    }
  }
}
