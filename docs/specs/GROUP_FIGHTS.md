# Group fights (ENM-1)

**Problem.** Past the Forest, 52–67 % of waves hold a single foe (Forest: 15 %). The rules those worlds were built on (a
banner that rallies, a needle that links, a bell that stuns, a shield to hide behind) have nobody to work with. The
autopilot loses 2–6 % of its health to a whole fight. Measured with `npm run probe:encounters`, before any change.

**Cause.** One budget for every world, spent on dearer foes: a Shieldbearer costs 5 where a Thornling costs 2.

**Rule.** A world may name its `squads`: hand-written groups whose members work together. A wave is one squad the room's
budget affords (the cheapest when it affords none), then fillers with what is left, up to `ENCOUNTERS.maxWave` foes.

1. The Forest names none and is generated exactly as before, seed for seed.
2. Squads never hold more than two foes from behind the front line without something in front of them, except in the
   Arcane Ruins, whose foes all fight from afar: there the paper birds are the front.
3. A room's second wave comes when `nextWaveAt` foes are left (one, in these worlds), so a last straggler is not a pause.
4. Attack tokens are unchanged: two foes in melee and three at range act at once, however many stand there.
5. A floor pays the same gold: `foeGold` scales what each common foe drops. Elites and bosses keep their purse.
6. An elite room is its elite and one squad, on the old budget.

Measured (`npm run probe:encounters`, 8 floors a world for the robot, same seeds):

| World | Foes per wave | Waves with one | Seconds a fight | Health a fight costs | Gold by the boss |
|---|---|---|---|---|---|
| Forest (unchanged) | 2.4 | 15 % | 6.5 | 3 % | 157 |
| Catacombs | 1.6 → 5.1 | 53 → 0 % | 9.6 → 12.1 | 6 → 13 % | 209 → 230 |
| Citadel | 1.4 → 3.5 | 67 → 0 % | 9.8 → 12.3 | 2 → 2 % | 281 → 302 |
| Ruins | 1.5 → 5.2 | 52 → 0 % | 9.5 → 13.0 | 5 → 7 % | 357 → 350 |
| Void | 1.5 → 3.5 | 58 → 0 % | 11.2 → 13.7 | 6 → 6 % | 399 → 404 |

Whole expeditions by the same robot end as they did (12 per world, against 25 at the audit): it still never beats Morvane,
and still beats the Ruins, the Void and the Prison nearly every time. ENM-2 (the last worlds are the gentlest) stays open.

Acceptance (`tests/encounters.test.ts`, 300 floors per world): at least 3 foes per wave on average, under 15 % of waves
with one; deeper rooms cost more; every foe stands on floor. Gold by the boss within 10 % of before (probe).
Whether it is fun, and how hard, takes people: the robot compares versions, it does not judge them.

## More kinds of wave (ENM-4)

**Problem.** The same groups came back: in 60 floors, 38, 24, 31 and 22 different waves (Catacombs to Void), and
one single trio was 39 % of the Void's waves. A small purse could afford one squad only, so it always got that one.

**Rule.** 28 more squads out of foes that already exist. A poor wave may take any squad up to `ENCOUNTERS.squadSlack` dearer
than the world's cheapest. The Blood Hound costs 4, not 2: its price was set when only Lady Hemora called it, and it has
as much health as a Shieldbearer. Fillers are more varied; a dear one fits only from the fourth room on.

Measured, same 36 floors a world for the robot, before → after:

| World | Different waves in 60 floors | Commonest wave | Seconds a fight | Health a fight costs | Gold by the boss |
|---|---|---|---|---|---|
| Catacombs | 38 → 58 | 9 → 8 % | 11.8 → 11.0 | 9.2 → 7.7 % | 208 → 198 |
| Citadel | 24 → 52 | 23 → 15 % | 12.4 → 12.9 | 3.6 → 4.4 % | 278 → 271 |
| Ruins | 31 → 57 | 29 → 9 % | 13.3 → 13.7 | 8.7 → 9.0 % | 315 → 310 |
| Void | 22 → 50 | 39 → 14 % | 13.5 → 16.1 | 6.5 → 10.7 % | 396 → 417 |

Whole expeditions, Kaizz, 20 each, usual profile: Citadel won 50 → 70 %, Void 90 → 70 %, every loss to the boss. With 20
runs a few wins either way are chance. The Void was the lightest floor (docs/balance), so its rise is kept.
Acceptance (`tests/encounters.test.ts`): 50 different waves or more in 60 floors, none above one in six.
Not done: new foes, second attacks. Whether fights feel different takes people.
