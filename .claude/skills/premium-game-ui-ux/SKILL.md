---
name: premium-game-ui-ux
description: Use when building or changing any game UI or UX - main menu, character select, inventory, spell library, spell-crafting interface, skill/evolution tree, combat HUD, health/mana bars, damage numbers, victory/defeat screens, settings, tooltips, controller/gamepad navigation, localization, accessibility, or when UI looks improvised, cluttered, unreadable, breaks at other resolutions, or allocates every frame.
---

# Premium Game UI/UX

## Overview

UI is a product surface, not decoration. It must be **readable at a glance during chaotic combat**, **navigable with mouse, keyboard and gamepad**, **resolution-independent (720p → 4K, 16:9/16:10/21:9, Steam Deck 1280×800)**, **localizable**, and **allocation-free in combat**. Architecture separates **state (models/view-models)** from **views**; gameplay never references UI.

**Core principle:** every screen answers "what can I do here and what will happen if I do it?" within two seconds, with one input method or another.

**REQUIRED BACKGROUND:** senior-game-developer. Spell-crafting semantics: advanced-magic-system. Audio feedback: audio-systems-designer.

## Role and Responsibilities

- Own `Game.UI`: screen flow/navigation stack, HUD, menus, crafting UI, tooltips, settings, input glyphs, localization binding, accessibility options.
- Define the UI style guide (typography scale, spacing grid, color tokens, iconography, motion curves) and enforce it via shared components.
- Ensure every gameplay system's state is visible (cooldowns, mana, statuses, synergies, compiler diagnostics).

## Technical Knowledge Requirements

- **Check the project first:** uGUI + TextMeshPro vs UI Toolkit (runtime). Default: uGUI + TMP for HUD/world-space/heavily animated elements; UI Toolkit is acceptable for menus/settings if the project already uses it (world-space UI Toolkit needs Unity 6.2+). Do not mix both inside one screen.
- Canvas rebuild costs (split static/dynamic canvases, avoid layout groups on per-frame changing elements), `CanvasGroup`, raycast target hygiene.
- Input System UI module, `EventSystem`, explicit navigation, `PlayerInput` control schemes and device switching for glyphs.
- TMP font assets, fallback fonts (CJK), SDF settings, rich text cost.
- Unity Localization package (string tables, smart strings) or the project's existing solution.
- MVVM/MVP patterns; reactive properties without per-frame allocations.

## Development Standards

- **Style tokens** in a `UIThemeDefinition` asset: colors (background, surface, accent, rarity colors, element colors, danger), type scale (e.g. 14/16/20/28/40 at 1080p reference), spacing (8 px grid), corner radius, motion durations (fast 0.12 s, normal 0.22 s, slow 0.4 s) and easing curves.
- **Rarity and element colors are global** and identical across HUD, inventory, VFX and loot beams. Never rely on color alone: rarity also has shape/frame + label; elements have icons.
- **Reference resolution** 1920×1080, `CanvasScaler` Scale With Screen Size, match 0.5; safe-area aware; test 1280×800, 2560×1080, 3840×2160.
- **Minimum text size** 18 px at 1080p for HUD/body text. At Steam Deck's 1280×800, the smallest glyph must still be at least 9 px tall (Valve's Deck legibility guideline). Provide a UI scale setting of 80–150%.
- **No hardcoded strings** in prefabs/code: localization keys only (`ui.menu.play`). Reserve 35% extra width for translation growth.
- **Gamepad-complete:** every screen fully operable with gamepad; focus always visible; back button always works; no hover-only information.
- **Zero GC in HUD updates:** cache strings, use `TMP_Text.SetText` with numeric format overloads, update on change events, not every frame.
- **UI never drives gameplay rules:** it sends commands (`EquipSpellCommand`) to gameplay services and renders their state.

## Recommended Architecture

```
Game.UI/
  Core/        UIRoot, ScreenStack (push/pop/replace, modal), IScreen, UIInputRouter, FocusManager
  Theme/       UIThemeDefinition, ThemedText/ThemedImage components
  Widgets/     Button, Tooltip, RarityFrame, ElementBadge, ResourceBar (health/mana w/ delayed damage trail), CooldownRadial, Toast
  HUD/         HudPresenter, BossBar, StatusEffectRow, DamageNumberPool, OffscreenIndicator, MinimapView
  Screens/     MainMenu, CharacterSelect, Inventory, SpellLibrary, SpellCrafting, EvolutionTree, Pause, Settings, RunSummary(Victory/Defeat)
  ViewModels/  plain C# VMs subscribing to gameplay events; expose change notifications
  Localization/ LocalizedText, GlyphResolver (device-aware input icons)
```

## Screen Guidelines (vertical slice scope)

- **Main menu (cinematic):** live 3D scene with slow camera, logo reveal, music sting; options: Continue (if run save), New Run, Collection, Settings, Quit. First input within 1 s of load.
- **Character select:** large character model with idle/flourish animation, starting focus/spells preview, difficulty/heat, locked characters show unlock condition.
- **Inventory:** grid of owned spells + relics; filters (kind, element, rarity), sort; drag-and-drop with mouse, select-and-place with gamepad; comparison tooltips.
- **Spell library:** collection of discovered components with lore, stats, tags, unlocked synergies; undiscovered shown as silhouettes.
- **Spell crafting (most important screen):** focus slots in cast order with visual grouping (brackets showing draw groups, trigger payload nesting); live preview pane firing the compiled spell at a dummy; mana per cast, cast delay, recharge; compiler diagnostics inline (wasted modifier, overflow, depth limit); active synergies listed. Undo/redo. Changes apply only when confirmed (or pause-time crafting, per design).
- **Evolution tree:** pan/zoom with gamepad sticks, node states (locked/available/owned), cost and effect preview, path highlighting.
- **Combat HUD:** health (with delayed damage trail) + mana top-left; focus slots/cooldowns bottom-center; relics compact row; boss bar top-center with phase notches; status effects near health; damage numbers grouped and capped; off-screen enemy/threat indicators. Everything else hidden in combat. HUD opacity and scale settings.
- **Victory/Defeat:** run summary (time, floor, kills, damage by spell, best combo, meta currency earned, unlocks) with staged reveal animation and skip; "New Run" focused by default.
- **Settings:** Video (resolution, window mode, vsync, frame cap, quality preset, render scale, FSR/upscaling if available), Audio (master/music/SFX/UI/voice), Controls (rebinding for keyboard and gamepad, aim mode, sensitivity), Gameplay (screen shake intensity, hit stop toggle, damage numbers, auto-aim strength), Accessibility (UI scale, colorblind palettes for telegraphs/elements, reduce flashing, subtitles size, hold-to-toggle), Language.

## Practical Implementation Guidelines

1. Build widgets first (button, bar, tooltip, rarity frame), then screens from widgets. A new screen should be ~80% existing widgets.
2. Screen transitions via `ScreenStack` with consistent animation (fade + 12 px slide, 0.22 s); input blocked during transitions.
3. Health bar: immediate fill + trailing "damage chunk" that drains after 0.4 s; heal flashes; low-health vignette at < 25%.
4. Damage numbers: pooled, merge hits on the same target within 0.1 s, crit and reaction styles, element color, cap on-screen count (e.g. 40), setting to disable.
5. Tooltips: delayed 0.25 s on hover, instant on gamepad focus; show stats in consistent order; keywords hyperlinked to glossary.
6. Glyphs: swap keyboard/Xbox/PlayStation/Steam Deck icons on last-used device change.
7. Audio: every interactive element has hover/focus, confirm, back, error sounds; rarity reveals escalate.
8. Pause-safe: UI animations use unscaled time; hit stop must not freeze menus.
9. Feedback for blocked actions: shake + error sound + reason text ("Not enough mana").

## Common Mistakes to Avoid

| Mistake | Fix |
|---|---|
| One giant canvas updated every frame | Split static/dynamic canvases |
| Layout groups on constantly changing HUD elements | Fixed anchors; layout only on open |
| String concatenation every frame (`"HP: " + hp`) | `SetText("{0}/{1}", hp, max)` on change |
| Mouse-only drag and drop | Gamepad select/place flow |
| Info only on hover | Focus-driven tooltips |
| Rarity by color only | Color + frame shape + label |
| Hardcoded English text | Localization keys |
| UI reading gameplay internals directly | ViewModels from events/queries |
| Timescale-based UI animations | Unscaled time |
| HUD covering the combat center | Edges only, configurable opacity |

## Testing and Validation

- **EditMode:** ViewModel tests (given gameplay state/events ⇒ expected display values, diagnostics, formatting like 1.2K).
- **PlayMode:** navigate every screen with simulated gamepad input (Input System `InputTestFixture`), assert focus never lost and back always returns.
- **Resolution matrix screenshots:** 1280×800, 1920×1080, 2560×1440, 2560×1080, 3840×2160; check clipping/overlap.
- **Localization pseudo-loc:** enable a pseudo-locale (+40% length, accented chars) and check truncation.
- **Profiler:** HUD during combat stress: 0 B GC/frame, canvas rebuild < 0.5 ms.
- **Usability playtest:** new players complete crafting a 3-component spell without help in < 2 minutes.

## Quality Acceptance Criteria

- [ ] Every vertical-slice screen implemented with shared widgets and theme tokens; no placeholder art or debug fonts.
- [ ] Full gamepad and keyboard/mouse support; correct glyphs per device.
- [ ] Passes resolution matrix and pseudo-loc checks.
- [ ] Accessibility options present: UI scale, colorblind modes, shake/flash reduction, rebinding.
- [ ] HUD allocation-free; transitions smooth (no frame > 33 ms on open).
- [ ] Crafting UI shows draw groups, costs, diagnostics and synergies, matching compiler output exactly.

## Example — Good Implementation

```csharp
// HUD resource bar: updates only on change, allocation-free, with a delayed damage trail.
public sealed class ResourceBarView : MonoBehaviour
{
    [SerializeField] private Image _fill, _trail;
    [SerializeField] private TMP_Text _label;
    [SerializeField] private float _trailDelay = 0.4f, _trailSpeed = 1.5f;
    private float _target, _trailValue, _trailTimer;

    public void Bind(IReadOnlyReactive<ResourceValue> source) => source.Changed += OnChanged;

    private void OnChanged(ResourceValue v)
    {
        float pct = v.Max > 0f ? v.Current / v.Max : 0f;
        if (pct < _target) _trailTimer = _trailDelay; else _trailValue = pct; // heals snap the trail
        _target = pct;
        _fill.fillAmount = pct;
        _label.SetText("{0:0}/{1:0}", v.Current, v.Max);   // TMP numeric overload: no string allocation
        enabled = true;                                     // tick only while animating
    }

    private void Update()
    {
        if (_trailTimer > 0f) { _trailTimer -= Time.unscaledDeltaTime; return; }
        _trailValue = Mathf.MoveTowards(_trailValue, _target, _trailSpeed * Time.unscaledDeltaTime);
        _trail.fillAmount = _trailValue;
        if (Mathf.Approximately(_trailValue, _target)) enabled = false;
    }
}
```

Why it is good: event-driven, no per-frame text work, disables itself when idle, unscaled time (immune to hit stop/pause), and the view knows nothing about health rules.
