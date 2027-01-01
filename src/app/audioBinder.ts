import { ELITE_TRAITS } from '../data/eliteTraits';
import { BIOME_BY_ID } from '../data/biomes';
import { chestLook } from '../data/chests';
import type { AudioEngine } from '../audio/audio';
import type { CaptionId } from '../data/soundCaptions';
import type { MusicState } from '../audio/soundtrack';
import type { Unsubscribe } from '../core/events';
import type { AttackKind } from '../data/enemies';
import { matterOf, THREAT_BURST_FROM } from '../data/threatVfx';
import { leadOf } from '../sim/deliveries';
import { RARITIES, getSigil } from '../data/sigils';
import { getRelic } from '../data/relics';
import type { SimEvents } from '../sim/types';
import type { World } from '../sim/world';
import { Tile } from '../world/tilemap';
import { secretDoor } from '../world/hidden';
import { SECRETS, SECRET_RULES } from '../data/secrets';
import { shrineLook } from '../data/shrines';
import { getTrace } from '../data/traces';
import { doorLook } from '../data/doors';
import { GROUND_ANSWERS } from '../data/ground';

/** What an attack sounds like as it lands. The rest have their own cue (tolls, glyphs, cuts, summons) or speak when they hit the floor. */
const STRIKE_SOUND: Partial<Record<AttackKind, 'swing' | 'loose' | 'beam'>> = {
  swipe: 'swing', lunge: 'swing', dive: 'swing', charge: 'swing', volley: 'loose', radial: 'loose', spiral: 'loose', beamSweep: 'beam', vineSweep: 'beam',
};

/** The picture's right in the world (the camera never turns), and how far from the hero a sound is fully to one side (m). */
const EAR = { x: Math.SQRT1_2, y: -Math.SQRT1_2, reach: 13 };
const HEART = { below: 0.25, every: 1.05 };

/** Where a place's music stands: its theme, its key and its speed. Unknown places borrow the Hearth's. */
export function musicOf(place: string): { world: string; root: number; bpm: number } {
  const b = BIOME_BY_ID.get(place) ?? BIOME_BY_ID.get('biome.hearth')!;
  return { world: b.id, root: b.music.root, bpm: b.music.bpm };
}

/**
 * Maps simulation events to sound effects and drives the adaptive music state
 * (explore → combat → boss) from the room director. Presentation-only: the sim never calls audio.
 */
export class AudioBinder {
  private readonly subs: Unsubscribe[] = [];
  private music: MusicState = 'explore';
  private phase = 1;
  /** The floor's breakable wall, if it has one, and when it may next whistle (world time). */
  private readonly secret: ReturnType<typeof secretDoor>;
  private whistleAt = 0;
  private beatAt = 0;
  /** Where the sound of the event at hand comes from: −1 left, 1 right. */
  private pan = 0;
  /** Told of each sound that is also written (sound captions). */
  told: ((id: CaptionId, pan: number) => void) | null = null;

  /** `music: false` leaves the music to someone else (the opening has its own score). */
  constructor(private readonly audio: AudioEngine, private readonly world: World, private readonly withMusic = true) {
    this.secret = secretDoor(world.floor);
    const a = audio;
    // Whatever happens somewhere is heard from there: the pan is set for the length of the handler.
    const ev = { on: <K extends keyof SimEvents>(type: K, handle: (e: SimEvents[K]) => void): Unsubscribe => world.events.on(type, (e) => {
      const at = e as { x?: number; y?: number };
      this.pan = at.x === undefined || at.y === undefined ? 0 : ((at.x - world.player.x) * EAR.x + (at.y - world.player.y) * EAR.y) / EAR.reach;
      a.from(this.pan);
      handle(e);
      a.from(0);
    }) };
    let mapHeard = false;
    const ground = GROUND_ANSWERS[world.biome.id];
    this.subs.push(
      ev.on('cast', (e) => a.cast(e.kinds, e.elements)),
      ev.on('hit', (e) => {
        if (!e.dot) a.hit(e.crit, e.element, e.toPlayer); else if (e.toPlayer) a.moment('sting');
        const hurt = e.dot || e.toPlayer ? null : world.actorById(e.targetId);
        if (hurt?.def) a.creatureHurt(hurt.def.id);
      }),
      ev.on('explosion', (e) => {
        if (!e.by) a.explosion(e.radius, e.element);
        else if (e.radius >= THREAT_BURST_FROM) a.threat('burst', matterOf(e.by), e.radius);
      }),
      ev.on('enemyAttack', (e) => {
        const who = world.actorById(e.actorId);
        if (!who?.ai || !who.def) return;
        if (who.def.archetype === 'boss') a.bossWarns(who.def.id, e.kind as AttackKind, who.ai.timer);
        else a.creatureWarns(who.def.id, e.kind as AttackKind, who.ai.timer);
      }),
      ev.on('lineStrike', (e) => a.threat('burst', matterOf(e.by), e.width * 1.5)),
      ev.on('lantern', (e) => a.bossCounts('enemy.warden', e.left)),
      ev.on('watch', (e) => a.bossCounts('enemy.hemora', e.left)),
      ev.on('parried', () => a.hemora('parry')),
      ev.on('bloodRain', (e) => { if (e.beat) a.hemora('rain', e.beat); }),
      ev.on('enemyStrike', (e) => {
        const how = STRIKE_SOUND[e.kind];
        if (how === 'beam') a.threatBeam(matterOf(e.by), e.duration);
        else if (how) a.threat(how, matterOf(e.by));
      }),
      ev.on('blastFalls', (e) => a.sigilRule('fall', e.time)),
      ev.on('sparkLeap', () => a.sigilRule('leap')),
      ev.on('gathered', () => a.sigilRule('gather')),
      ev.on('loomRecharge', (e) => {
        // Only while the button is held: the same moment the floor shows the blast gathering.
        const blast = world.castHeld ? world.run.compiled.casts[0]?.nodes.find((n) => n.kind === 'explosion') : undefined;
        if (blast) a.gather(e.duration, leadOf(blast.elements));
      }),
      ev.on('reaction', (e) => a.reaction(e.id)),
      ev.on('synergy', (e) => a.synergy(e.id)),
      ev.on('kill', (e) => a.kill(e.elite, e.boss, e.enemyId)),
      ev.on('playerDash', () => a.dash()),
      ev.on('playerSwing', (e) => a.swing(e)),
      ev.on('strikeHit', (e) => a.weaponHit(e.weapon, e.heavy || e.ender)),
      ev.on('blowBurst', (e) => a.blowBurst(e.kind)),
      ev.on('gear', (e) => a.gearMoment(e.kind)),
      ev.on('deed', (e) => a.deed(e.kind)),
      ev.on('gearDropped', (e) => a.loot(RARITIES.indexOf(e.rarity))),
      ev.on('gearTaken', (e) => { if (!e.worn) a.gear(RARITIES.indexOf(e.item.rarity), false); }),
      ev.on('gearChanged', (e) => { const it = world.run.worn[e.slot]; a.gear(it ? RARITIES.indexOf(it.rarity) : 0, !!it); }),
      ev.on('pickup', (e) => a.pickup(e.kind, e.amount)),
      ev.on('goldSpill', (e) => a.goldSpill(e.tier)),
      ev.on('spoils', (e) => a.spoils(e.tier)),
      ev.on('pickupLand', (e) => a.land(e.kind)),
      ev.on('chestOpen', (e) => a.chest(RARITIES.indexOf(e.tier), chestLook(world.biome.id).voice, e.secret)),
      ev.on('propHit', (e) => a.prop(world.props[e.index].def.material, 'hit', e.felt)),
      ev.on('groundCalmed', () => { if (ground) a.ground(ground.look, 'calm'); }),
      ev.on('groundWarns', () => { if (ground) a.ground(ground.look, 'warn'); }),
      ev.on('propFuse', (e) => { a.prop(world.props[e.index].def.material, 'fuse'); this.tell('fuse'); }),
      ev.on('propToll', () => a.propToll()),
      ev.on('propBreak', (e) => {
        a.prop(world.props[e.index].def.material, 'break');
        if (e.reward === 'sigil') a.loot(RARITIES.indexOf('rare'));
      }),
      ev.on('telegraph', (e) => {
        // The danger beep says "now": not what already falls, nor a guard that says "hold".
        if (e.falling || e.hold) return;
        const actor = world.actorById(e.actorId);
        a.telegraph(actor?.def?.archetype === 'boss');
        // The implode's pull ring (the second of its two telegraphs) starts the inward rush.
        if (e.kind === 'ring' && actor?.ai?.attack?.kind === 'implode') a.voidCue('implode');
      }),
      ev.on('roomLocked', () => { a.doors(true, doorLook(world.biome.id).voice); this.tell('shut'); }),
      ev.on('roomCleared', () => { a.doors(false, doorLook(world.biome.id).voice); a.roomCleared(); this.tell('open'); }),
      ev.on('bossIntro', () => a.bossIntro()),
      ev.on('bossPhase', (e) => { if (e.phase > 1) a.bossPhase(world.actors.find((x) => x.alive && x.def?.archetype === 'boss')?.def!.id, e.phase); }),
      ev.on('noMana', () => a.noMana()),
      // The Void rift's wall has its own tear; every other one comes apart in its world's voice, then the secret chord.
      ev.on('secretRevealed', () => {
        this.tell('secret');
        if (world.floor.rift) { a.echoCue('rift'); return; }
        const look = SECRETS[world.biome.id];
        if (look) a.secretWall(look.voice);
        a.secret(SECRET_RULES.chordDelay);
      }),
      ev.on('secretStruck', () => { a.hollow(); this.tell('hollow'); }),
      ev.on('traceFound', (e) => a.trace(getTrace(e.id).kind)),
      ev.on('offering', () => a.offering(shrineLook(world.biome.id).voice)),
      ev.on('mechanism', (e) => { const def = world.rooms.mechanism.state!.def; a.mechanism(def.voice, e.act, e.step, e.part, def.amount); }),
      ev.on('secretGlimpsed', () => a.glimpse()),
      ev.on('purchaseFailed', () => a.ui('error')),
      ev.on('interactRefused', () => a.ui('error')),
      ev.on('trait', (e) => a.trait(e.kind, e.value)),
      ev.on('ringWave', (e) => a.bellToll(e.heavy, e.voice)),
      ev.on('hush', (e) => { if (e.state === 'still') { a.hushMusic(e.seconds); this.tell('hush'); } }),
      ev.on('echoStolen', () => { a.echoes('stolen'); this.tell('thief'); }),
      ev.on('echoReturned', () => a.echoes('returned')),
      ev.on('thiefEscaped', () => a.echoes('escaped')),
      ev.on('waxLit', (e) => a.waxLit(e.seconds)),
      ev.on('twinFlame', (e) => a.twinFlame(e.relit)),
      ev.on('waxChanged', (e) => {
        if (world.biome.id === 'biome.forgotten_forest') a.forestCue(e.raised ? 'rootRise' : 'rootWither');
        else if (e.raised && world.biome.id !== 'biome.crimson_citadel' && world.biome.id !== 'biome.arcane_ruins') a.wax();
      }),
      ev.on('guarded', () => a.citadel('clang')),
      ev.on('eliteStep', () => a.voidCue('riftClose')),
      // The three blows that undo a knot, and the threads closing again.
      ev.on('eliteKnot', (e) => (e.left === 0 ? a.voidCue('cut') : e.left === ELITE_TRAITS.knot.hits ? a.voidCue('link') : a.citadel('clang'))),
      ev.on('chargeImpact', () => a.citadel('wallSlam')),
      ev.on('latch', (e) => a.citadel(e.drain > 0 ? 'drain' : e.attached ? 'latch' : 'unlatch')),
      ev.on('rally', () => a.citadel('rally')),
      ev.on('coagulate', (e) => { if (e.charges > 0) a.citadel('coagulate'); }),
      ev.on('guardBreak', () => a.citadel('guardBreak')),
      ev.on('maze', (e) => a.citadel(e.step === 0 ? 'maze' : 'mazeStep')),
      ev.on('bossPhase', (e) => {
        const boss = world.actors.find((x) => x.alive && x.def?.boss?.rules === 'hemora');
        if (boss && e.phase === 2) a.citadel('hounds');
      }),
      ev.on('glyphAdopt', () => a.ruins('adopt')),
      ev.on('prismBeam', () => a.ruins('prism')),
      ev.on('summon', (e) => { if (e.enemyId === 'enemy.paper_bird') a.ruins('swarm'); }),
      ev.on('glyph', (e) => {
        if (e.state === 'drawn') a.ruins('glyphDraw');
        else if (e.state === 'fused') a.ruins('glyphFuse');
        else if (e.state === 'struck') a.ruins('glyphStrike');
      }),
      ev.on('grimoire', (e) => {
        if (e.state === 'read') a.ruins('read');
        else if (e.state === 'interrupted') a.ruins('interrupt');
      }),
      ev.on('mimic', () => a.ruins('mimic')),
      ev.on('shelves', (e) => a.ruins(e.step === 0 ? 'shelves' : e.step > 0 ? 'shelfStep' : 'shelfFall')),
      ev.on('swallow', (e) => a.voidCue(e.released ? 'spit' : 'swallow')),
      ev.on('link', (e) => { if (e.linked) a.voidCue('link'); }),
      ev.on('tug', () => a.voidCue('tug')),
      ev.on('veil', (e) => { a.creatureCue(e.on ? 'veil' : 'unveil'); if (e.on) this.tell('veil'); }),
      // The wet is many drops a sweep: the beam that leaves it is what is heard.
      ev.on('leaving', (e) => { if (e.kind === 'banner') a.creatureCue(e.laid ? 'planted' : 'bannerFalls'); else if (e.kind === 'spore' && e.laid) a.creatureCue('spore'); }),
      ev.on('bubble', (e) => a.voidCue(e.formed ? 'bubble' : 'bubblePop')),
      ev.on('cut', () => a.voidCue('cut')),
      ev.on('rift', (e) => { if (!e.opened) a.voidCue('riftClose'); }),
      ev.on('sever', (e) => {
        if (e.state === 'mark') a.voidCue('severMark');
        else if (e.state === 'cut') a.voidCue('severCut');
        else if (e.state === 'restore') a.voidCue('severRestore');
      }),
      ev.on('mantle', (e) => a.heartCue(e.open ? 'mantleOpen' : 'mantleKnit')),
      ev.on('throne', (e) => a.heartCue(e.lowered ? 'throneDown' : 'throneFall')),
      ev.on('reel', () => a.heartCue('reel')),
      ev.on('reelAbsorb', () => a.heartCue('absorb')),
      ev.on('order', (e) => { if (e.state === 'given') a.heartCue(e.word); else if (e.state === 'carried') a.heartCue('carried'); }),
      ev.on('wear', (e) => a.heartCue(e.state === 'caught' ? 'wornShut' : e.state === 'tug' ? 'wornTug' : 'wornOut')),
      ev.on('grasp', (e) => { if (e.state === 'closes') a.heartCue('grasp'); }),
      ev.on('reelBack', () => a.heartCue('threadsBack')),
      ev.on('handClose', (e) => a.heartCue(e.landed ? 'handLand' : 'handWarn')),
      ev.on('echo', (e) => {
        if (e.kind === 'dash' || e.kind === 'mirror') a.echoCue('dash');
        else if (e.kind === 'hesitate') a.echoCue('hesitate');
      }),
      ev.on('steps', (e) => { if (e.state === 'rise') { a.echoCue('steps'); this.tell('steps'); } }),
      ev.on('hands', (e) => {
        if (e.state === 'shot') a.threat('loose', matterOf('enemy.echo'));
        else if (e.state === 'broken') a.echoCue('broken');
      }),
      ev.on('echoBlow', () => a.threat('swing', matterOf('enemy.echo'))),
      ev.on('mend', (e) => { a.forestCue(e.state === 'start' ? 'mendStart' : e.state === 'heal' ? 'mendHeal' : 'mendSnuff'); if (e.state === 'start') this.tell('mend'); }),
      ev.on('bossCore', (e) => {
        if (e.exposed && world.actors.some((x) => x.alive && x.def?.boss?.rules === 'warden')) a.forestCue('cageOpen');
      }),
      ev.on('uproot', () => a.forestCue('uproot')),
      ev.on('gateOpened', (e) => a.forestCue(e.by === 'fire' ? 'rootBurn' : 'rootWither')),
      ev.on('eventResolved', () => { if (world.rooms.explore.floorRead && !mapHeard) { mapHeard = true; a.secret(); } }),
      ev.on('playerDeath', (e) => { a.moment(e.revived ? 'back' : 'fall'); if (!e.revived) a.hushMusic(1.2); }),
      ev.on('floorComplete', () => a.moment('exit')),
      ev.on('spawnPortal', (e) => { a.moment('arrive', e.elite ? 1 : 0); this.tell(e.elite ? 'elite' : 'arrive'); }),
      ev.on('stagger', () => a.moment('stagger')),
      ev.on('immune', () => a.moment('immune')),
      ev.on('hpPaid', () => a.moment('paid')),
      ev.on('swingBroken', () => a.moment('broken')),
      ev.on('shoved', () => a.moment('shove')),
      ev.on('arenaWarning', (e) => { a.moment('rumble', e.duration); this.tell('rumble'); }),
      ev.on('fusion', () => a.moment('fusion')),
      ev.on('pageTurn', (e) => a.moment(e.state === 'rise' ? 'pageRise' : 'pageFall')),
      ev.on('seam', (e) => a.moment(e.state === 'dive' ? 'dive' : 'rise')),
      ev.on('bellThrow', () => a.moment('heave')),
      ev.on('pathTaken', () => a.loot(RARITIES.indexOf('epic'))),
      ev.on('loot', (e) => {
        if (e.kind === 'sigil' && e.id) a.loot(RARITIES.indexOf(getSigil(e.id).rarity));
        else if (e.kind === 'relic' && e.id) a.loot(RARITIES.indexOf(getRelic(e.id).rarity));
        else if (e.kind === 'catalyst' || e.kind === 'echoes') a.loot(RARITIES.indexOf('rare'));
      }),
    );
  }

  /** Per frame: pick the music layer set from the current room state. */
  update(): void {
    const w = this.world;
    let state: MusicState = 'explore';
    if (w.victory) state = 'victory';
    else if (w.gameOver) state = 'defeat';
    else {
      const cur = w.rooms.current;
      // Boss music in the floor's boss room and in any room holding a boss (the Wax Twins' secret arena).
      if (cur >= 0 && w.rooms.state[cur].phase === 'active') {
        state = cur === w.floor.bossRoom || w.actors.some((x) => x.alive && x.def?.archetype === 'boss') ? 'boss' : 'combat';
      }
    }
    this.whistle();
    // Near the end the heart is heard, while there is something to be afraid of.
    if ((state === 'combat' || state === 'boss') && w.time >= this.beatAt && w.player.hp < w.player.maxHp * HEART.below) {
      this.beatAt = w.time + HEART.every;
      this.audio.moment('beat');
      this.told?.('heart', 0);
    }
    const phase = state === 'boss' ? this.phaseNow() : 1;
    if (state !== this.music || phase !== this.phase) {
      this.music = state;
      this.phase = phase;
      this.apply();
    }
  }

  /** The draft through a secret wall, heard from close by when nothing is fought. */
  private whistle(): void {
    const w = this.world, d = this.secret, R = SECRET_RULES;
    if (!d || w.time < this.whistleAt || this.music === 'combat' || this.music === 'boss') return;
    if (Math.hypot(d.x + 0.5 - w.player.x, d.y + 0.5 - w.player.y) > R.whistleReach || w.map.get(d.x, d.y) !== Tile.SecretWall) return;
    this.whistleAt = w.time + R.whistleEvery;
    this.audio.draft();
    this.told?.('draft', ((d.x + 0.5 - w.player.x) * EAR.x + (d.y + 0.5 - w.player.y) * EAR.y) / EAR.reach);
  }

  private tell(id: CaptionId): void {
    this.told?.(id, this.pan);
  }

  /** (Re)applies the current state, e.g. right after the audio context unlocks. */
  apply(): void {
    if (!this.withMusic) return;
    this.audio.setMusic({ ...musicOf(this.world.biome.id), state: this.music, phase: this.phase });
  }

  /** The furthest phase among the bosses still standing. */
  private phaseNow(): number {
    let p = 1;
    for (const a of this.world.actors) if (a.alive && a.def?.archetype === 'boss') p = Math.max(p, a.phase);
    return p;
  }

  dispose(): void {
    for (const u of this.subs) u();
    this.subs.length = 0;
  }
}
