# Balance plan: from questions to decisions

Version 1 · 2026-12-24. **There is no player data yet. This plan recommends no balance change.** It says what to look at, when to investigate and what would be proposed.

Crossing a threshold opens an investigation; it does not decide a change. The thresholds are starting judgments, to be reviewed after the first round. Before acting: the sample is sufficient, the 95 % interval supports the reading, and observation or questionnaire agrees.

## 1. The owner's questions

| Question | Metric (card) | Investigate when | Minimum sample | What would be proposed |
|---|---|---|---|---|
| Does the first biome teach? | Forest: attempts until the first win; defeat rate in group A; questionnaire 1 and 4 | Median above 4 attempts, or questionnaire 4 averages below 3 | 5 people in group A | Clearer telegraphs or tutorial steps first; enemy numbers second |
| Is difficulty progressive? | Defeat by biome, in run order | A later biome has a clearly lower defeat rate than an earlier one (intervals apart), or a jump above 30 points | 12 runs and 5 people in each biome compared | Review the tier multipliers of the biome out of line |
| Is a boss out of proportion? | Bosses by defeat rate | The interval of one boss lies entirely above the others', or its rate exceeds 70 % | 10 encounters, 5 people | Look at causes and fight length: telegraph, recovery window, then health |
| Is a hero much stronger? | Victory by hero | Intervals of two heroes apart, within the same biome filter | 10 runs and 4 people per hero | Compare the same people across heroes first: experienced players may choose the harder hero |
| Which skills go unused? | Sigil pick rate | Interval entirely below 15 % | 12 offers, 5 people | Rewrite the description, then the effect, then the number |
| Are there dominant builds? | Sigil and relic pick and win rates; Loom contents in `runs.csv` | One item is in over half of the wins **and** wins more than average within the same biome | 12 finished runs with it, 5 people | Check with the simulation probes, then trim the interaction, not the item |
| Are rewards adequate? | Questionnaire 8; unlock times in the JSON | Average below 3, or no purchase in the first active hour | 5 people | Review the first prices and what an expedition pays |
| Is permanent progression too strong? | Victory by `constellation_nodes` and `hearth_levels` in `runs.csv` | People win only after many upgrades, or the first biome is lost by nobody once upgraded | 12 runs and 5 people on each side | Learning also raises the win rate: separate the two by comparing groups before touching nodes |
| Do players know why they died? | Questionnaire 2 against the recorded cause | Fewer than 7 in 10 answers match | 10 defeats, 5 people | Feedback of that damage source: color, sound, direction, summary on the results screen |
| Do they want another run? | Questionnaire 9; abandon rate; runs per session | Fewer than half say yes, or abandon above 25 % | 5 people, 20 runs | Read where they left and why before changing pace or rewards |

The dashboard does not chart the Loom combinations nor split victories by upgrades owned; both need `runs.csv`.

## 2. Priority after the first round

1. Anything that stops people from playing (crash, confusion in the first minutes).
2. Deaths people cannot explain.
3. A boss or biome out of proportion.
4. Length against the hypotheses.
5. Items and heroes.

One change per question and per version, then measure again with the version filter.

## 3. What is known today, and what it is worth

**None of this describes players.** It comes from bots, simulations and design intentions already in the repository.

| Fact | Kind | Source |
|---|---|---|
| A run is meant to last 20–30 min | Design intention | `docs/GDD.md` |
| Six first clears pay 987 Echoes in 14 min; 17 clears (43 min) pay for everything (1,960) | Simulation with a bot that cannot die | `docs/specs/HUB_AND_PROGRESSION.md` §4.4 |
| About 31 expeditions to buy everything at a 50 % win rate, 27 at 60 %, 42 at 35 % | Projection from that simulation | same |
| Ten floors with a bot that can die: 4 victories, 6 defeats | Bot | `docs/PERFORMANCE_REPORT.md` |
| A five-floor run could reach about 60 min | Estimated risk | `docs/specs/CONTENT_EXPANSION.md` |
| Boss fights have not been playtested by people | Stated gap | `docs/DEVELOPMENT_LOG.md` |

**What to watch.** The bot's clear times are far below the hypothesis of 15–25 h for the relevant unlocks. A person is slower, dies and explores, so this proves nothing yet, but the economy may end well before the content target. "Desbloqueios relevantes" is therefore the first length hypothesis to check with people who play for several days. A one-hour session cannot answer it.
