# Armas e equipamentos: relatório técnico inicial

Lido no código de `bcca88f`, antes de qualquer mudança.

## 1. O que existe
| # | Sistema | Situação | Onde |
|---|---|---|---|
| 1 | Atributos | **Existe.** 22 valores em `PlayerStats`, somados numa lista só: herói → Constelação e Forja → relíquias e conjuntos → bênçãos | `src/data/relics.ts`, `RunState.recomputeStats` |
| 2 | Vida e mana | Existe | `src/sim/player.ts`, `world.ts` |
| 3 | Regeneração | **Parcial.** Só de mana. Vida não volta sozinha | `player.ts` |
| 4 | Cálculo de dano | Existe: crítico → resistência do alvo → "leva mais dano" → reações → estados → vida. **Não há defesa do herói**, só `damageTakenMul` | `src/combat/damage.ts` |
| 5 | Ataque básico | **Existe e é igual para os seis heróis**: arco de 120°, 2,3 m, a cada 0,36 s, devolve 5 de mana por inimigo. Só o dano muda (12, 16 ou 18). Um toque por golpe | `weaveStrike` em `player.ts` |
| 6 | Magias | Existe: 64 sigilos no Tear, compilados em lançamentos | `src/magic`, `src/sim/spells.ts` |
| 7 | Relíquias | Existe: 42, sem limite de quantidade, valem até o fim da jornada | `src/data/relics.ts` |
| 8 | Sigilos | Existe, com fusões e caminhos | `src/data/sigils.ts` |
| 9 | Raridades | Existe: cinco, com moldura, letra e nome (não só cor) | `sigils.ts`, `ui/widgets.ts` |
| 10 | Inventário | **Parcial.** Bolsa de sigilos e lista de relíquias, dentro da jornada | `src/ui/loom.ts` |
| 11 | Forja | **Parcial.** Melhorias permanentes compradas com Ecos; não trabalha itens | `src/data/hearth.ts`, `ui/hearthScreens.ts` |
| 12 | Mercador | Existe: loja na jornada (3 sigilos, 1 relíquia, cura) e a Mercadora do Lar (suprimentos) | `rooms.ts`, `hearth.ts` |
| 13 | Baús | Existe: um prêmio sorteado em cada um | `RunState.rollChestReward`, `rooms.ts` |
| 14 | Loot | Existe: ouro, cura, mana, bênçãos, prêmios de sala, elite e chefe | `rooms.ts`, `sim/pickups.ts` |
| 15 | Persistência | Existe: perfil versionado (v5), cópia de segurança, migrações e jornada aberta | `src/save` |
| 16 | Tela do personagem | **Parcial.** Só na escolha do herói; durante a jornada não há tela com os atributos finais | `ui/heroStats.ts` |
| 17 | Progressão | Existe: Ecos, Constelação, portais em ordem (+45 % de vida e +12 % de dano dos inimigos por portal) | `src/meta` |

**Não existe:** armas, os seis espaços de equipamento, defesa, resistência elemental do herói, velocidade de ataque,
regeneração de vida, dano físico separado do mágico, origem de cada bônus na tela, comparação de itens, desmontar e aprimorar.

## 2. Onde o sistema novo se encaixa
- **Atributos:** a mesma lista de modificadores ganha uma camada (arma e equipamento) entre a Forja e as relíquias. Nada de um segundo cálculo.
- **Golpe:** `weaveStrike` lê a forma do golpe da arma em vez de números fixos. Sem arma, os números de hoje.
- **Efeitos especiais:** um módulo com ganchos nos mesmos lugares dos traços dos heróis (`src/sim/traits.ts`).
- **Loot:** baú, elite, chefe e loja, com um fluxo de acaso **próprio**. As chances e a ordem dos sorteios atuais não mudam.
- **Save:** itens no perfil (v6) e na jornada aberta.
- **Tela:** aba nova no Tear (na jornada) e na Forja (no Lar).

## 3. Riscos
| Risco | O que fazer |
|---|---|
| Uma expedição tem um andar só: sete espaços nunca se encheriam | Os itens voltam para casa e formam um arsenal permanente |
| Arsenal permanente deixa os primeiros portais fáceis | Orçamento de poder por item, limites globais, desvantagem fixa em cada peça; medir |
| Repetir relíquias com outro nome | Relíquia: regra passiva que se acumula. Arma: muda o golpe. Equipamento: um por espaço, sempre com troca |
| Já existe a relíquia "Coração de Titã" | O conceito do pedido vira uma armadura com outro nome e outra regra |
| Regenerar vida parado fora de combate | Vida só volta durante uma luta |
| Limites novos enfraquecerem montagens atuais | Teste: nenhuma combinação sem equipamento encosta nos limites |
| Troca de vida máxima curar o herói | A proporção de vida já é mantida; testar trocar e destrocar |
| Item duplicado por queda do jogo | O item só entra no arsenal na mesma gravação que paga a jornada |
| "Dano físico" confundir o jogador num jogo de magia | Na tela: **golpe** (arma) e **magia** (Tear) |
