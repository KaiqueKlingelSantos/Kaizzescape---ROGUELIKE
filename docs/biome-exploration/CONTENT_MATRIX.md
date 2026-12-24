# Biome exploration: content matrix

> Every row is marked. `exists` was seen in code on 2026-12-24. `to build` is design only. Nothing marked `to build` is in the game.
> Lore follows `docs/chronicles/LORE_BIBLE.md`. Only the Forest is final canon, so the other biomes are outlines and may change.
> Numbers marked ◇ are taken from `src/data/balance.ts`. The others are starting values that a probe must confirm.

## 1. The six biomes at a glance

| | Forgotten Forest | Abyssal Catacombs | Crimson Citadel | Arcane Ruins | Void Dimension | Prison Heart |
|---|---|---|---|---|---|---|
| **What exploring means** | Being looked after too well | Answering the dead | Being on duty | Filing what you find | Falling with things that never land | Nothing to explore, on purpose |
| **Exclusive rooms** (`to build`) | The Kept, The Long Watch, The Unfinished Wall, The Register | The Note Too Soon: ring bells in the order heard. The Cell With No Name | The Changing of the Guard: hold a post. The Ninth Chair | The Catalogue: return three pages to their shelves. The Wrong Answer | The Unlanded Room: an arena in pieces. The Seam: two halves of one room | None. Two rooms, a boss floor |
| **Events** (`exists`: the shrine in all but the Heart) | 3 new, §2.4 | A candle that asks for your voice; a grave dug to your measure | A contract with no end date; a guard who wants to be relieved | A page that names a synergy you own; a fine for a late book | A letter from a run you lost; a door that leads to this room | None |
| **People met** (`to build`) | None alive: names, a voice, wrapped shapes | A mourner who keeps count | A soldier still on watch | An indexer who corrects you | Someone falling, who talks fast | None |
| **Enemy groups for special fights** (enemies `exists`) | Stag and Bramblebombs; Barkhide and Shaman | Carillon and Crawlers; Lamplighters in the dark corners | Standard-Bearer behind Shieldbearers; Executioner in a lane | Prism Sentinels across from each other; Bibliophage guarded by Glyphs | Hourglass and Inverse Shards; Devourer near the light | None |
| **Trap** | Thornbramble `exists`; Sporeswell `exists` | Black Water `exists`; Cracked Bell `exists` | Bloodfont `exists`; Blood Cask `exists` | Unstable Glyph `exists`; Unstable Prism `exists` | Null Rift `exists`; Collapsing Knot `exists` | Fraying Threads `exists` |
| **Mechanism** (`to build`) | Roots that close a door | Water that a bell lowers | A gate on a two-person winch | Shelves that slide when a glyph is lit | Islands that join while you stand still | None |
| **Secret** | Room behind a wall `exists`; the Lamp That Never Dimmed `to build` | Wax Twins `exists`; the bell niche `to build` | Room behind a wall `exists`; the postern `to build` | Room behind a wall `exists`; the missing shelf `to build` | The rift and Your Echo `exist` | None |
| **Reward theme** (`to build`) | Things people left behind | Voices, second chances | Power against health | Knowledge: fusions, sigils | Trades you cannot undo | None |
| **Challenge** (`to build`) | The Long Watch | Silence: a fight without ringing a bell | Hold the post | Three glyphs, in order | Cross before the floor lets go | None |
| **Link to the boss** | Thornveil keeps travelers safe by force. Every room shows whom he kept | Morvane wants the song finished. Every bell is a missing note | Hemora waits to be relieved. Every post is someone who was not | The Archivist looks for the last loose page. You keep finding loose pages | The Unraveler studies how things were sewn. You see what was cut to learn it | The Sovereign has an empty body and wants a name |

The Hearth is the hub. It gets no exploration rooms and no farming.

### What makes the rooms different and not recolored

Each biome asks for another verb: **watch** in the Forest, **listen** in the Catacombs, **hold** in the Citadel, **order** in the Ruins, **fall** in the Void. A room that would work in two biomes is not exclusive and does not enter the table.

## 2. The Forgotten Forest, complete

**Theme.** Osmery was a shrine-city round the first tree. Whoever slept there hung a lamp and said where they were going. If a lamp went dim, the city went to look for its owner. The city is gone and its habits are not.

### 2.1 Weights

| Slot | Draw | Share of floors holding it |
|---|---|---|
| Side fight | The Long Watch 40, The Kept 35, The Register 15, ordinary fight 10 | The Long Watch 38 %, The Kept 37 % |
| Second treasure (on 41 % of floors) | The Register 65, chest 35 | The Register 43 % from both slots, never two |
| Elite | Ordinary elite 70, The Unfinished Wall 30 | 30 % |
| Event | Shrine 28, Lamp 24, Voice 24, Stone 24 | One of four on every floor |

Measured on 1,000 prototype floors with these weights: room slates rise from 12 to 154. Room mix without start and boss: ordinary and elite fights 52 %, challenge, risk and mini-boss 9 %, events and narrative 13 %, chest and shop 19 %, secret 7 %.

**Against the owner's hypothesis:** fights are 2 points above the range and challenges about 6 below. The path fights cause both. Turning one of them into a challenge is the next lever, after people have played the slice.

### 2.2 Exclusive special rooms

All four are `to build`.

#### The Kept — risk and reward

| | |
|---|---|
| Id | `forest.kept`, type `combat`, consent |
| Story | Thornveil wrapped the travelers he would not let go. The boss tree already carries three such shapes |
| What you see | Three wrapped shapes hang over a clearing, low to high. A sign by each tells its prize |
| What you do | Walk up to the lowest one and cut it down. A spell that hits it does nothing. The doors seal and what guarded it comes. Clear it and it is yours. Stop after any cut |
| Cuts | 1: waves worth 35 % of the room's encounter budget ◇, prize 70 gold ◇ (`purseGold`). 2: 50 %, prize a choice of 3 sigils. 3: 70 %, prize a choice of 3 relics |
| Compare | An ordinary fight is 100 % of the budget. All three cuts are 155 % |
| Fight groups | Cut 1: Thornlings and a Gloomwing. Cut 2: adds Sporecasters. Cut 3: a Hollow Shaman or a Lantern Stag leads, if the room is deep enough for them ◇ |
| Composition | Focal piece `forest.keptBough`: two `wood` limbs crossing from a trunk of `heartTree`, `crown` above, three ropes with nothing on them. Teal `glowing` only on the shapes. No lamp: this is the one Forest room without a warm light |
| In the room | Three hanging shapes, the wrapped form of `heartTree` made larger, at 3 tiles from the center. `clearRadius` 5 |

| Text | English | Português |
|---|---|---|
| Name | The Kept | Os Guardados |
| Sign | Three travelers asked to leave. | Três viajantes pediram para partir. |
| Prompt 1 | Cut the first one down — a fight, then 70 gold | Soltar o primeiro — uma luta, depois 70 de ouro |
| Prompt 2 | Cut the second — a harder fight, then a sigil | Soltar o segundo — luta mais dura, depois um sigilo |
| Prompt 3 | Cut the last — the hardest fight, then a relic | Soltar o último — a luta mais dura, depois uma relíquia |
| When empty | Nobody inside. Only what they packed for the road. | Ninguém dentro. Só o que levavam para a estrada. |

#### The Long Watch — challenge

| | |
|---|---|
| Id | `forest.vigil`, type `combat`, consent |
| Story | The wardens' work was to keep lamps lit. This post still has its three |
| What you do | Light the post. The doors seal. For 35 s, keep three lamps from going dark while Osmery's habits come |
| Rule | Each lamp holds 16 s of light. Standing within 2.2 tiles fills it at 4 s per second. A dark lamp stays dark |
| Enemies | A pulse every 7 s, five in all, each worth 25 % of the encounter budget ◇. At most 8 enemies alive. Enemies ignore the lamps |
| End | At 35 s the enemies that are left withdraw and pay nothing. If all lamps go dark it ends at once |
| Reward | 3 lamps: a choice of 3 relics. 2: a choice of 3 sigils, uncommon or better. 1: the gold of an ordinary room ◇ (18 + 5 × depth). 0: nothing, and nothing lost |
| Why it is a decision | One place is never safe for long. The build decides whether you clear, push or run |
| First fairness check | Three lamps lose 105 s of light in 35 s and start with 48. About 14 s of standing covers the rest. A probe with the bot and then people must confirm it |
| Composition | Focal piece `forest.wardensPost`: `arch` of the arcade, three empty hooks, one `lantern` with no flame, `footing`. It lights when the watch begins |
| In the room | Three lamps on posts in a triangle, 4.5 tiles from the center. `clearRadius` 6.5. No thorns |

| Text | English | Português |
|---|---|---|
| Name | The Long Watch | A Longa Vigília |
| Sign | Three lamps. Thirty-five seconds. Nobody came to take over. | Três lâmpadas. Trinta e cinco segundos. Ninguém veio render a guarda. |
| Prompt | Take the watch — keep the lamps lit | Assumir a guarda — manter as lâmpadas acesas |
| Prizes | Three lit: a relic. Two: a sigil. One: gold. | Três acesas: uma relíquia. Duas: um sigilo. Uma: ouro. |
| Won | Three lamps still lit. Someone would have been proud. | Três lâmpadas acesas. Alguém teria ficado orgulhoso. |
| Lost | Dark. Nobody goes to look anymore. | Escuro. Ninguém mais sai para procurar. |

#### The Unfinished Wall — mini-boss

| | |
|---|---|
| Id | `forest.unfinished_wall`, type `elite`, sealed on entry like any elite |
| Story | The Barkhide is a wall that is still being built. This one never stopped |
| Enemy | New row `enemy.unfinished_wall`, model `barkhide`, name "Barkhide, the Unfinished Wall" / "Barkhide, o Muro Inacabado" |
| Numbers | Health 220 before the elite multiplier 2.6 ◇, so 572 at depth 1 and about 709 at depth 4. Speed 1.7. Armor and resistances of the Barkhide ◇: weak to fire. Gold 15 before the elite multiplier 3 |
| Attacks, all existing kinds | `slam` of the Barkhide ◇ (18 damage, 0.85 s warning). `wall`: 7 root tiles across your position for 6 s, 0.9 s warning, every 7 s. `summon`: 2 Thornlings every 12 s |
| Why it is not a big Barkhide | The arena changes under you. Walls cut your shots and your way out, then sink |
| Reward | The elite's choice of 3 relics ◇, plus 25 gold ◇ (`chestGold`) |
| Composition | Focal piece `forest.courses`: courses of `stone` rising in steps, the last block hanging from a `wood` limb, tools left on the ledge, two `brazier`. The wall is on both far sides if the room has space (`second: true`) |
| In the room | `clearRadius` 7, no columns: its walls are the only cover |

| Text | English | Português |
|---|---|---|
| Name plate | The Unfinished Wall | O Muro Inacabado |
| On entry | One stone at a time, for whoever was still inside. | Uma pedra por vez, por quem ainda estava dentro. |

#### The Register — narrative room and home of the secret

| | |
|---|---|
| Id | `forest.register`, type `event`, no fight |
| Story | Where travelers said aloud where they were going. The answers are still on the wall |
| What you see | Rows of small hooks. All the lamps are dark except one |
| What you do | Read three inscriptions, in any order. Each is one line and never stops play: a text over the stone, no screen |
| Consequence | The third line starts the secret of §2.5 and sends `special.forest.register` to the codex |
| Composition | Focal piece `forest.lampRow`: `column` pairs under a long `block`, 24 small dark `lantern` at 0.5 scale in three rows, one lit amber. `caps` at the foot. The lit one is the only warm light in the room |

| Inscription | English | Português |
|---|---|---|
| 1 | "To my sister's, before the snow." The lamp is dark. The snow never came. | "Para a casa da minha irmã, antes da neve." A lâmpada está apagada. A neve não veio. |
| 2 | "Back by supper." Someone hung a second lamp beside it, and a third. | "Volto para o jantar." Alguém pendurou outra lâmpada ao lado, e mais uma. |
| 3 | "After a star." No name. This one still burns. Two more were hung for whoever followed. | "Atrás de uma estrela." Sem nome. Esta ainda arde. Outras duas foram penduradas para quem viesse depois. |

The third is Orin's lamp, the one that never dimmed. The room does not say so. A player who read Orin's chapter will know.

### 2.3 The mechanism: roots that block a path

`to build`, except its model, which `exists` (`rootWall`).

| | |
|---|---|
| Where | The far door of a fork's side room, when that room does not seal on entry (`ARCHITECTURE.md` §4.3) |
| Never | On the tree of rooms itself. The way to the boss is always open |
| How | Walk up and choose on the event screen (`event.gate.forest`). A spell that hits it does nothing |
| Give blood | 10 % of max health: 10 for Kaizz, 15 for Brann. Closed when health is not above the cost |
| Burn it | Needs a fire sigil in the Loom. Free now, but **the next fight has one more wave**. Closed when only the boss is left |
| Look | Three `rootWall` tiles with TEAL sap in the seams. Burnt, they redden from the ground up and fall in 1.2 s. Paid with blood, they sink |
| Sound | A slow creak within 4 m |

| Text | English | Português |
|---|---|---|
| Prompt | Look at the roots | Examinar as raízes |
| Text | The roots hold the door the way a hand holds a sleeve. | As raízes seguram a porta como quem segura uma manga. |
| Give {hp} health | They drink, and let go. | Elas bebem e soltam. |
| Burn them | Smoke goes up. Something will come to look. | A fumaça sobe. Alguma coisa virá ver. |
| Closed: no fire | You carry no fire | Você não leva fogo |

### 2.4 Events

Each option lists everything it does. "Walk away" / "Ir embora" is always there and costs nothing.

#### The Blood-root Shrine — `event.shrine`

`exists` as code; becomes the first row of the new table. Price 15 % of max health ◇ for a choice of 3 relics ◇. New: closed when health is not above the price.

#### A Lamp for the Road — `event.forest.lamp`, `to build`

> EN: A hook at shoulder height, worn bright by hands. The jar below it still holds oil, and coins nobody came back for.
> PT: Um gancho na altura do ombro, polido por muitas mãos. O jarro embaixo ainda tem óleo, e moedas que ninguém voltou para buscar.

| Option | Cost | Effect | Why someone would |
|---|---|---|---|
| Hang a lamp / Pendurar uma lâmpada | 35 gold ◇ (a common sigil) | Every room of the floor shows its sign. The wall of the secret room is marked | Plan the route, find the secret |
| Take the coins / Levar as moedas | None now | +70 gold ◇ (`purseGold`). **The next fight has one more wave** | The shop is near and the build is strong |

#### A Voice Calling Names — `event.forest.voice`, `to build`

> EN: Behind the stones someone reads a list. After each name the voice waits, for exactly as long as an answer takes.
> PT: Atrás das pedras alguém lê uma lista. Depois de cada nome a voz espera, exatamente o tempo de uma resposta.

| Option | Cost | Effect | Why someone would |
|---|---|---|---|
| Answer to a name / Responder a um nome | None now | A choice of 3 sigils, rare or better. **An elite joins the next fight** | Power now, trouble in one room |
| Give it yours / Dar o seu | 15 % of max health ◇ (the shrine's price) | One fusion catalyst, worth 50 gold ◇ at the Loom | A fusion is one step away and gold is short |

#### A Stone for the Wall — `event.forest.stone`, `to build`

> EN: The wall stops at knee height. Beside it, a pile of things people gave when they had no stones left.
> PT: O muro para na altura do joelho. Ao lado, uma pilha de coisas que as pessoas deram quando acabaram as pedras.

| Option | Cost | Effect | Why someone would |
|---|---|---|---|
| Leave a sigil / Deixar um sigilo | One sigil from the bag, your pick | A choice of 3 sigils at least one rarity above it, epic at most | Turns a leftover into a chance |
| Rest against it / Descansar encostado | 45 gold ◇ (`healPrice`) | Heals 35 % of max health ◇ (`healFraction`) | The shop is on the other side of the floor |

**Closed options and their reasons**

| Reason | English | Português |
|---|---|---|
| Not enough gold | You have {n} gold | Você tem {n} de ouro |
| Health too low | It would take all you have | Levaria tudo o que você tem |
| Empty bag | Your bag holds no sigil | Não há sigilo na sua bolsa |
| No fight left but the boss | Nothing is left to come | Não resta nada por vir |
| No higher rarity | Nothing here is worth more | Nada aqui vale mais |

**Consequence shown on the option**

| | English | Português |
|---|---|---|
| Extra wave | The next fight has one more wave | A próxima luta tem uma onda a mais |
| Elite joins | An elite joins the next fight | Um inimigo de elite entra na próxima luta |

### 2.5 The secret in several steps: the Lamp That Never Dimmed

`to build`. Only on floors with The Register.

| Step | What happens | What the player knows |
|---|---|---|
| 1 | Read the third inscription | "Two more were hung for whoever followed" |
| 2 | Two cold lamps stand in two other rooms, never the secret room, the boss room or the start. One is on the path, one off it. They are there from the start of the floor and can be found first | Prompt: "A cold lamp" / "Uma lâmpada fria" |
| 3 | Light each one: walk up and interact. Never during a sealed fight | It burns the same amber as the one in the Register |
| 4 | With both lit, the lit lamp in the Register opens | A toast: "Somewhere, a lamp answered" / "Em algum lugar, uma lâmpada respondeu" |
| 5 | Return: a choice of 3 sigils, rare or better | `secret.forest.lamp` goes to the codex |

Finding a cold lamp before the Register is not a dead end: it lights, and the count is kept. The map never marks these lamps. The price is the walk, so the reward is one choice and not a relic.

**Order inside the slice.** This reward adds to the sigil count of `ARCHITECTURE.md` §12 (at most 0.43 per floor if every player finishes it). If the economy probe leaves the allowed range, the Voice's prize drops from rare to uncommon first.

### 2.6 Objects, enemies and boss

| Item | State |
|---|---|
| Traveler's Cocoon, Sap Bloom, Sporeswell | `exists` in ordinary rooms. Not placed inside `clearRadius` |
| Eight Forest enemies and their weights | `exists`, unchanged |
| Lit lamp, dark lamp, wrapped shape, inscription, root gate | `to build` (`src/render/features.ts`) |
| Springhead behind the breakable wall | `exists`. Its hint gets stronger: slow motes and a hairline of light (`to build`) |
| Thornveil | `exists`, unchanged. Nothing is added to the arena, which is at 98.9 % of its triangle limit |

**How the rooms lead to Thornveil.** The Kept shows whom he held. The Long Watch shows the work he was given. The Unfinished Wall uses root walls before he does, so the player learns to read them in a smaller fight. The Register names the one traveler who left and never wrote.

### 2.7 Codex facts

| Id | Sent when |
|---|---|
| `special.forest.register` | All three inscriptions read |
| `special.forest.kept` | Third shape cut down and cleared |
| `special.forest.vigil` | Watch ended with three lamps |
| `event.forest.lamp`, `.voice`, `.stone` | Any option but *Walk away* |
| `secret.forest.lamp` | Step 5 |

These ids go to `chronicles.discoveries` (`to build`, `ARCHITECTURE.md` §9). Two other facts need no id, because the codex prototype already keeps them: the breakable wall opens the Springhead page (`exists`), and the Unfinished Wall counts as a creature met. Finishing the lamp secret must not count as the breakable wall.

Page texts belong to the codex work and are not written here.

## 3. The other biomes, as outlines

`to build`, all of it. Order of work and final rules come after the Forest has been played.

| Biome | First room to build | Why first | What it needs that the Forest did not |
|---|---|---|---|
| Catacombs | The Note Too Soon | `ringWave` and the Cracked Bell exist | An order puzzle that works without sound: each bell also shows a light |
| Citadel | The Changing of the Guard | Reuses the timer of The Long Watch, with one place to hold instead of three | A push-back rule; its own room shapes |
| Ruins | The Catalogue | Reuses inscriptions and features | Carrying an object; its own room shapes |
| Void | The Unlanded Room | `Tile.Rift` exists and blocks walking only | A draw-cost study first: 28 draws left on Low |
| Prison Heart | Nothing | Two rooms before the last fight. Detours would weaken it | |
