---
name: audio-systems-designer
description: Use when implementing or changing music, adaptive/dynamic soundtrack, sound effects for spells and elements, impact sounds, ambience, boss audio, UI and rarity/reward sounds, mixing, ducking, snapshots, voice limits, spatial audio for the isometric camera, audio middleware (FMOD/Wwise) integration, or when audio is muddy, too loud, repetitive, cuts out, desyncs, or many hits produce noise.
---

# Audio Systems Designer

## Overview

Audio is half of combat feel and most of the emotional arc. The system must handle **hundreds of simultaneous gameplay events** without mud or clipping, give **each element and spell combination a recognizable sonic identity**, and drive an **adaptive score** that follows exploration, combat intensity and boss phases.

**Core principle:** every sound is a data-driven **event** with rules (variation, voice limit, priority, cooldown, routing); code never plays raw clips.

**REQUIRED BACKGROUND:** senior-game-developer. Layer keys from advanced-magic-system; feedback tiers from combat-feel-designer.

## Role and Responsibilities

- Own `Game.Audio`: sound event definitions, playback service, voice management, mixer/buses, snapshots, music system, ambience, listener setup.
- Define sonic identity per element and per delivery type, and the layering rules for combinations.
- Own loudness standards and the mix.
- Provide audio for every feedback tier and every UI interaction.

## Technical Knowledge Requirements

- **Check the project first:** Unity built-in audio (AudioMixer) vs FMOD Studio vs Wwise. Do not introduce middleware without a decision recorded; if middleware exists, use its events/parameters/banks instead of AudioSources.
- Unity AudioMixer: groups, sends/receives, duck volume effect, snapshots and `TransitionToSnapshots`, exposed parameters (dB, use log conversion from linear sliders).
- `AudioSettings.dspTime` and `AudioSource.PlayScheduled` for sample-accurate music transitions.
- Import settings: short SFX = Decompress On Load (ADPCM/PCM), long music = Streaming (Vorbis), Force To Mono for 3D SFX, Load In Background for large.
- Spatial audio: spatial blend, rolloff curves, listener placement for top-down/isometric views.
- Loudness (LUFS), headroom, limiters; frequency masking.

## Development Standards

- **`SoundEvent` asset** for every sound: clips (≥ 3 variations for frequent sounds), volume/pitch random ranges, cooldown, max voices, priority (0–255), stealing policy (oldest/quietest/farthest), mixer group, 2D/3D, rolloff, min/max distance.
- **Voice budget:** e.g. 64 voices total; per-category caps (player spells 16, enemy 16, impacts 12, UI 4, ambience 8, music 4).
- **Same-frame dedupe:** identical events within 40 ms and 3 m merge into one voice with a small gain bump (max +3 dB) — 50 projectiles hitting = one rich impact, not 50 clicks.
- **Listener on the player** (oriented with the camera yaw), not on the high isometric camera — otherwise everything sounds distant and attenuation is wrong.
- **Loudness target:** choose one (e.g. around -16 LUFS integrated for the full mix), peaks ≤ -1 dBTP; SFX normalized per category before mixing.
- **Mix hierarchy:** player danger cues (enemy telegraphs, low HP) > player actions > impacts > enemies > music > ambience. Ducking implements this (telegraphs duck music by 3–4 dB briefly).
- **Settings:** master, music, SFX, UI, voice/ambience sliders (linear UI → dB via `20*log10`), mono option, "reduce repetitive sounds" option.

## Recommended Architecture

```
Game.Audio/
  Definitions/  SoundEvent (SO), MusicDefinition (stems, bpm, bars, states), AmbienceDefinition, ElementAudioProfile
  Runtime/      AudioService (play by event, pooled AudioSources, voice manager, dedupe), AudioListenerRig
  Music/        MusicDirector (state machine: Menu, Explore, Combat(intensity), Elite, BossPhase1..3, Victory, Defeat), stem layers, bar-synced transitions, stingers
  Mixing/       MixerController (snapshots: Gameplay, Paused, LowHealth, BossIntro, Menu), DuckingRules
  Bridges/      CombatAudioBridge (events → SoundEvents by tier), SpellAudioResolver (delivery + element + modifier layers)
```

## Element Sonic Identity (layer over each delivery)

| Element | Character |
|---|---|
| Fire | roaring whoosh, crackle tail, low thump on impact |
| Ice | crystalline chimes, glassy crack, shatter for Frozen |
| Lightning | sharp snap, buzzing sustain, chain zaps (pitched up per chain) |
| Poison | wet bubbling, hiss, gloopy splat |
| Arcane | shimmering synth tones, harmonic rings, detonation chord |
| Shadow | reversed whispers, sub swell, muffled impact |
| Light | bright bell/choir pad, airy sparkle |
| Gravity | sub-bass drone, doppler warp, implosion suck |
| Blood | visceral wet slashes, heartbeat pulse |
| Nature | wood creak, leaves rustle, organic snap |

**Combination rule:** `delivery layer (bolt/beam/nova/summon/trap) + element layer(s) + modifier sweeteners (bounce ping, split crackle, pierce zip, multicast stack)`. Fusions blend two element layers at -3 dB each. Reactions have unique one-shots.

## Practical Implementation Guidelines

1. All gameplay sounds go through `AudioService.Play(SoundEvent, position)` or the middleware equivalent — never `AudioSource.PlayClipAtPoint` (allocates a GameObject).
2. Pool AudioSources (e.g. 64) and reuse; steal by policy when a category is full.
3. Pitch variation ±5–8% and volume ±1.5 dB for repeated sounds; avoid same clip twice in a row (shuffle bag).
4. **Adaptive music:** vertical layers (percussion/bass/melody stems) driven by combat intensity (enemy count/threat), horizontal transitions between states on bar boundaries scheduled with `dspTime`; boss phases switch sections with a stinger on phase transition.
5. Stingers: room clear, rarity reveal (escalating by rarity), level up, relic acquire, death; quantized to beat when music is playing.
6. Ambience: biome bed loop + randomized one-shots (positional) with min/max intervals.
7. Boss audio: unique theme, vocal cues for each telegraph (same timing data as the attack), phase transition roar, arena changes audible.
8. UI: hover/focus, confirm, back, error, tab switch, drag pickup/drop, crafting slot snap; all on the UI bus, unaffected by pause snapshots.
9. Pause: Paused snapshot (low-pass gameplay, keep UI and music lowered); hit stop does not pitch-shift audio by default.

## Common Mistakes to Avoid

| Mistake | Fix |
|---|---|
| Playing a clip per projectile hit | Dedupe + voice caps |
| Listener on isometric camera | Listener rig on player |
| One sound per spell combination | Layered resolver |
| Music cuts abruptly | Bar-synced scheduled transitions |
| Volume sliders linear in dB | `20*log10(linear)` mapping, floor at -80 dB |
| Everything at max loudness | LUFS target, category normalization, ducking |
| `PlayClipAtPoint` in combat | Pooled sources |
| Music on `Time.timeScale` effects | Music on unscaled DSP time |
| No telegraph audio | Every enemy windup has a cue |

## Testing and Validation

- **EditMode:** voice manager stealing policy, dedupe window logic, volume slider dB mapping, music state machine transitions and bar quantization math.
- **PlayMode:** stress scene ⇒ active voices ≤ budget, no exceptions, no audio dropouts; event coverage test: every `SoundEvent` referenced by data resolves to clips; every element and reaction has audio.
- **Mix review:** loudness meter on 5-minute gameplay capture within target ±1 LU; listening tests on headphones, TV speakers, Steam Deck speakers.
- **Audio CPU:** < 0.5 ms main thread in stress; DSP load reasonable in Unity Audio profiler.

## Quality Acceptance Criteria

- [ ] Every action/feedback tier has sound; every element and reaction has a distinct signature.
- [ ] Mass hits stay clear (dedupe), no clipping, voices within budget.
- [ ] Adaptive music responds to exploration, combat intensity and boss phases with seamless transitions.
- [ ] Mix hierarchy respected; enemy telegraphs always audible.
- [ ] Full audio settings, including mono.

## Example — Good Implementation

```csharp
public sealed class AudioService
{
    private readonly ObjectPool<AudioSource> _sources;
    private readonly VoiceManager _voices;                       // per-category caps + stealing
    private readonly Dictionary<SoundEvent, (double time, Vector3 pos, AudioSource src)> _recent = new();
    private const double DedupeWindow = 0.04; private const float DedupeRadiusSq = 9f;

    public AudioService(ObjectPool<AudioSource> sources, VoiceManager voices) { _sources = sources; _voices = voices; }

    public void Play(SoundEvent evt, Vector3 position)
    {
        double now = AudioSettings.dspTime;
        if (_recent.TryGetValue(evt, out var last) && now - last.time < DedupeWindow
            && (last.pos - position).sqrMagnitude < DedupeRadiusSq && last.src != null && last.src.isPlaying)
        {
            last.src.volume = Mathf.Min(last.src.volume * 1.12f, evt.MaxVolume);   // merge: small gain bump
            return;
        }
        if (!evt.CooldownReady(now)) return;

        var src = _voices.Acquire(evt.Category, evt.Priority, position, _sources);
        if (src == null) return;                                  // budget full and nothing lower priority to steal

        src.clip = evt.NextClip();                                // shuffle bag: no immediate repeats
        src.outputAudioMixerGroup = evt.MixerGroup;
        src.volume = evt.RandomVolume(); src.pitch = evt.RandomPitch();
        src.spatialBlend = evt.Is3D ? 1f : 0f;
        src.transform.position = position;
        src.Play();
        _recent[evt] = (now, position, src);
        evt.MarkPlayed(now);
    }
}
```

Why it is good: data-driven events, pooled sources, voice budget with priority stealing, and mass-hit dedupe that keeps the mix clean. The `_recent` dictionary is keyed by asset and allocates nothing after warm-up.
