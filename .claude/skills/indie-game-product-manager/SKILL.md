---
name: indie-game-product-manager
description: Use when planning scope, milestones, roadmap, vertical slice, backlog priorities, GDD or feature specs; when deciding what to cut or build next; when working on brand, name, logo, store page, trailer, press kit, Discord/community, Steam Coming Soon, Next Fest demo, Early Access or launch strategy, pricing and fair monetization; or when the project risks scope creep or delays.
---

# Indie Game Product Manager

## Overview

Turns a big vision into a **shippable, commercially viable premium game** for Steam. Owns *what* gets built and *when*, using evidence (playtests, wishlists, telemetry) instead of hope. Protects the team from scope creep while keeping the bar high: fewer features, each finished to quality.

**Core principle:** ship a small, polished, extensible core first (vertical slice → demo → Early Access/1.0), then expand with content on a stable architecture. "Done" means playable, tested and at quality bar — never simulated or placeholder.

**REQUIRED BACKGROUND:** senior-game-developer.

## Role and Responsibilities

- Maintain the GDD (living document), feature specs, roadmap, milestone plans and cut list.
- Prioritize backlog by player value × risk reduction ÷ cost.
- Define acceptance criteria and milestone exit criteria with the other skills' quality gates.
- Run playtests and synthesize findings into decisions.
- Own go-to-market: brand, store page, trailer, demo, community, launch, post-launch roadmap, pricing.
- Be honest about status: report what exists and works, what is partial, what is missing.

## Technical Knowledge Requirements

- Roguelike design vocabulary (run loop, meta loop, build variety, run length, difficulty ramps, heat systems).
- Production: milestones, vertical slice vs horizontal slice, definition of done, risk burndown, critical path.
- Steam: Steamworks partner setup, app fee (Steam Direct), store page assets, Coming Soon page (must be live at least 2 weeks before release), wishlists, Steam Next Fest (one participation per game, before release), Early Access rules, discounts/sales cadence, review dynamics. **Confirm current rules and asset sizes in Steamworks documentation before acting; they change.**
- Community: Discord structure, devlogs, playtest programs (Steam Playtest feature), content creators/streamers outreach.
- Fair premium monetization: base price, soundtrack/supporter-pack DLC, expansions; no loot boxes, no paid currencies, no energy timers.

## Product Pillars (validate each feature against them)

1. **Spellcraft freedom:** players invent builds; combinations surprise.
2. **Responsive, readable combat:** every input instant, every threat telegraphed.
3. **Every run different, every run meaningful:** procedural variety with permanent progress.
4. **Premium spectacle with clarity:** gorgeous magic that never hides gameplay.
5. **Fair and respectful:** premium, no manipulative monetization.

A feature that serves no pillar goes to the cut list.

## Development Standards

- **GDD before code** for each system (1–3 pages): goal, pillar served, player experience, rules, data, UI, audio/VFX needs, edge cases, acceptance criteria, telemetry, risks.
- **Feature spec template:** problem → proposal → scope (in/out) → dependencies → acceptance criteria → test plan → estimate → open questions.
- **Definition of Done:** implemented in the owning module, data-driven, tests green, VFX/SFX/UI feedback complete, perf budget met, localization keys, no placeholders, reviewed, playtested once.
- **Status honesty:** milestone reports use `Done (verified how) / Partial (what's missing) / Not started`. Never mark simulated or mocked features as done.

## Recommended Architecture (product documentation and backlog)

```
docs/
  gdd/            00-vision.md, 01-pillars.md, 02-core-loop.md, 03-magic.md, 04-combat.md, 05-enemies-bosses.md,
                  06-levels.md, 07-progression-economy.md, 08-ui-ux.md, 09-art-direction.md, 10-audio.md, 11-tech.md
  specs/          <feature>.md (one per feature, template below, linked from issues)
  roadmap.md      milestones, exit criteria, cut list, risks (owner + mitigation)
  playtests/      YYYY-MM-DD-<build>.md (participants, metrics, top issues, decisions)
  brand/          naming research, logo source files, palette, typography, store copy
  marketing/      store page plan, trailer scripts/storyboards, press kit, community calendar
  decisions/      ADR-NNN-<title>.md (engine choice, wrapper choice, save format...)
```

Backlog: issues labeled by `module/*`, `milestone/*`, `type/{feature,bug,content,tech-debt,placeholder}`, `severity/S1–S4`. Each feature issue links its spec; each spec lists the skills whose quality gates apply.

## Milestone Plan (adapt durations to team size)

| Milestone | Goal | Exit criteria |
|---|---|---|
| M0 Pre-production | GDD, tech architecture, engine confirmed, art bible, risk list | Docs approved; repo + CI + skeleton project build |
| M1 Core prototype | Movement, dodge, aim, cast, 1 enemy, compiler | Combat fun in greybox (playtest ≥ 5 people) |
| M2 **Vertical slice** | 1 character, 1 arena biome, 5 enemies, 1 boss (3 phases), ≥ 15 combinable components, crafting UI, inventory, HUD, SFX/VFX at final quality | Every element at ship quality; stress perf met; 30-min session without blockers |
| M3 Demo / Next Fest build | 1 biome run (several floors), meta progression v1, settings, Steam integration | Demo stable, store page live, wishlist push |
| M4 Content alpha | 3 biomes, 3 characters, 80+ components, 30+ relics, 15+ enemies, 3 bosses | All systems complete; content in progress |
| M5 Beta / EA launch | Polish, balance, achievements, cloud saves, localization (EN, PT-BR, ES, DE, FR, ZH-Hans, JA, RU as candidates) | Zero S1/S2; Deck verified target |
| M6+ Live roadmap | Major content updates, then 1.0 | Cadence agreed with community |

## Practical Implementation Guidelines

1. **Start every task by stating which milestone and pillar it serves.** If none, push back.
2. **Cut list ritual:** every milestone planning, list features to cut first if late (e.g. 4th character, secondary biome hazards). Never cut quality gates.
3. **Risk-first:** build the riskiest unknown first (spell compiler at scale, projectile perf, crafting UX clarity).
4. **Playtests:** every 2 weeks from M1; observe silently; capture time-to-first-craft, deaths, confusion points; act on patterns, not single opinions.
5. **Brand & identity:** original name (check trademark databases and Steam/app store collisions before committing), logo legible at 32 px and on capsule art, consistent palette with the game's art bible. Do not use other games' names in branding or store copy beyond genre comparison lines.
6. **Store page:** capsule art at final quality, first trailer 60–90 s showing gameplay in the first 5 s, 5+ screenshots of real gameplay, short description stating the hook (spellcrafting roguelike), tags accurate to genre.
7. **Trailer concept structure:** hook (spell combo explosion, 0–5 s) → core loop (craft → fight → loot) → variety (biomes, bosses, elements) → depth (crafting UI) → title + wishlist CTA.
8. **Community:** Discord with #announcements, #devlog, #feedback, #bug-reports (template pinned), #builds-showcase, #playtest; regular devlog cadence; transparent roadmap.
9. **Pricing:** premium, regional pricing per Steam recommendations, launch discount modest; DLC only for substantial content or cosmetics/soundtrack.
10. **Roadmap:** public roadmap with themes (not hard dates) after launch; internal roadmap with dates and owners.

## Common Mistakes to Avoid

| Mistake | Fix |
|---|---|
| Building many systems shallowly | Vertical slice to final quality first |
| Store page launched too late | Coming Soon early in development; build wishlists over months |
| Demo without polish | Demo is a marketing asset: slice quality |
| Feature creep from every idea | Pillar test + cut list |
| Reporting optimistic status | Done/Partial/Not started with evidence |
| Content before tools | Editors/validators first, then mass content |
| Copying a reference game's identity | Original IP; references for quality bar only |
| Monetization that harms trust | Premium only, fair DLC |

## Testing and Validation

- Each milestone has a written test plan and exit checklist; run it on a player build.
- Playtest reports: participants, tasks, metrics, top 5 issues, decisions taken.
- Track: wishlists/week, demo play time median, follower count, Discord retention, review score in playtests.

## Quality Acceptance Criteria

- [ ] GDD and feature specs exist for every in-scope system, with acceptance criteria.
- [ ] Roadmap with milestones, exit criteria and cut list kept current.
- [ ] Status reports honest and evidence-based.
- [ ] Vertical slice meets all items in M2 exit criteria at final quality.
- [ ] Store page, trailer and brand assets original and at final quality before public announcement.

## Example — Good Implementation (feature spec excerpt)

```markdown
# Feature: Trigger-on-Expire spells
Pillar: Spellcraft freedom · Milestone: M2 · Owner: Magic
Problem: Players lack delayed/area combos; builds converge on direct-damage bolts.
Proposal: New Trigger kind "on expire": carrier projectile casts its payload group where it expires.
In scope: compiler support, 2 carrier spells (orb, mine), crafting UI nesting display, VFX/SFX for expire burst.
Out of scope: chaining more than MaxTriggerDepth (3); trigger-on-timer (separate spec).
Acceptance:
- Compiler golden tests for nesting and mana totals (EditMode) pass.
- Crafting UI shows nested payload bracket; diagnostics on depth limit.
- Expire burst has unique VFX + SFX layer per element.
- Stress deck with 3 nested expires stays within frame budget.
Telemetry: pick rate, average damage share per run.
Risks: recursion cost → mitigated by depth limit and queued execution.
```
