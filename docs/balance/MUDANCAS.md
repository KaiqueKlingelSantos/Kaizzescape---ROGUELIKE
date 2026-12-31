# Registro de mudanças (etapas C, D e E)

Uma mudança por vez, com medida antes e depois. Regras de regressão em `tests/balance.test.ts`. "Jornada" é a medida de
[BASELINE.md](BASELINE.md): perfil novo, portal por portal, com equipamento guardado. Todos os resultados são de simulação.

## 1. Um só teto para roubo de vida (C1)
| Sistema | Valor anterior | Valor novo | Motivo | Resultado esperado |
|---|---|---|---|---|
| Cura por dano: magia, sangue, relíquias, herói | sem limite | 12 por segundo, somando tudo com o golpe da arma (`VIRTUE_RULES.stealPerSecond`) | Curava até 366 por segundo; ninguém precisava desviar | Sustento que ajuda, sem apagar golpes |

**Medido:** oito relíquias de cura: de 74–366 para 11–12,5 por segundo. A build de roubo de vida ainda vence o chefe do
meio do jogo em 95 % das lutas. A ficha do herói agora diz o teto (inglês e português).

## 2. Bônus somam, reduções multiplicam (A1)
| Sistema | Valor anterior | Valor novo | Motivo | Resultado esperado |
|---|---|---|---|---|
| Dano, potência de efeitos, ouro e regeneração de mana, de todas as fontes | multiplicam entre si | somam sobre a base do herói (`POOLED` em `relics.ts`) | Relíquias fracas viravam fortes só por empilhar | Cada relíquia vale o que o texto diz |

**Medido:** oito relíquias de dano: de 3,4–4,3× para 3,0–3,4×. Uma relíquia sozinha vale o mesmo de antes.

## 3. Chefes acompanham o andar (C2, A2)
| Sistema | Valor anterior | Valor novo | Motivo | Resultado esperado |
|---|---|---|---|---|
| Dano de chefe por andar | fixo | +12 %, igual aos servos | O herói cresce; o chefe não crescia | Curva que sobe |
| Vida de chefe por andar | fixa | +15 % (servos: +45 %) | Idem; crescimento menor para a luta não virar espera | Lutas de cerca de 1 a 2,5 min |
| Início da Travessia | nível do 1º portal | nível do 3º (`FLOORS.traversalTier` 2), com ouro e achados desse nível | Só abre depois de vencer os seis mundos | Final de jogo que ainda desafia |
| Arquivista: dano de 13 ataques; 4 pausas | 9–20; 0,8–1,3 s | 12–24; 0,7–1,05 s | Era o chefe que menos feria, no 4º mundo | Ameaça de 4º mundo |
| Desfiador: dano de 7 ataques; 4 pausas | 10–20; 0,7–1,3 s | 14–24; 0,6–1,1 s | O mesmo, no 5º mundo | Ameaça de 5º mundo |

Nenhum aviso de ataque foi encurtado. Um teste garante que nenhum golpe tira mais de dois terços da vida do herói mais
frágil, no pior andar e vindo de elite.

## 4. Chegada ao Coração da Prisão
| Sistema | Valor anterior | Valor novo | Motivo | Resultado esperado |
|---|---|---|---|---|
| Escolhas na antessala | 3 sigilos, 2 relíquias | 4 sigilos, 3 relíquias (`kit.noRooms`) | Esse mundo não tem salas onde achar nada | Chegar armado ao chefe final |
| Vida-base da Coroa Oca | 4 200 | 3 400 (5 950 no 6º nível) | Com o crescimento por andar passaria de 7 300 | Luta final longa, não interminável |

**Medido (jornada, 3 e 4 juntas):** de primeira, Kaizz no Coração: 100 % → 75 %; vida perdida 0,27 → 0,63. A Travessia
de Kaizz: 100 % → 96 %; de Brann: 100 % → 92 %.

## 5. Preços (A4, M2)
| Sistema | Valor anterior | Valor novo | Motivo | Resultado esperado |
|---|---|---|---|---|
| Tudo na loja e no Tear de Fusão, por andar | fixo | +20 % (`FLOORS.pricePerFloor`) | O ouro cresce 25 % por andar e sobrava | Comprar uma coisa é deixar outra |
| Relíquia na loja | 140 | 110 comum, 140 incomum, 190 rara | A raridade não valia nada | Pechincha ou luxo, à escolha |

**Medido (Travessia, Kaizz, compras usuais):** ouro que sobra: 72 % → 55 %. O robô não funde nem procura sigilos; uma
pessoa deve gastar mais (hipótese). As chances de sorteio **não** mudaram; só a Travessia, que agora começa no 3º nível, acha o que esse nível dá.

## 6. Relíquias (M1, M3)
| Relíquia | Valor anterior | Valor novo | Dano médio medido |
|---|---|---|---|
| Trama Veloz | espera −15 %, recarga −20 % | e custo −10 % | 0,98 → 1,04 |
| Selo do Guardião do Tear | recarga −25 %, espera −20 % | e custo −15 % | 1,01 → 1,06 |
| Pena Sangrenta | espera −30 %, cura pela metade | e regeneração de mana +30 % | 0,97 → 1,14 |
| Espelho Partido | eco 20 %, custo +15 % | eco 45 %, custo +15 % | 0,96 → 1,04 |
| Fuso do Tecelão | espera −10 % | e custo −6 % | 1,00 → 1,04 |
| Bateria do Vazio | mana +40 | e regeneração +15 % | 0,99 → 1,07 |
| Lançadeira do Tecelão | mana +20 | e regeneração +10 % | 0,99 → 1,05 |
| Tesouro Dourado, 3 peças | dano +20 % | dano +12 % | 1,33 → 1,28 |

**Motivo comum:** a mana, não a mão, limita os lançamentos. Acelerar sem alimentar só esvaziava a barra mais cedo. O
Tesouro, um conjunto de ouro, empatava com a lendária Bigorna Estelar. **Resultado esperado:** nenhuma escolha morta.

## Depois do relatório: equilíbrio dos três últimos chefes
| Item | Antes | Depois | Por quê | Medido |
|---|---|---|---|---|
| Equilíbrio: Arquivista, Desfiador, Seu Eco | 420, 400, 380 | 600, 640, 610 | Passavam 44 a 46 % da luta caídos; os outros, 23 a 30 % | Travessia 68 → 65 % (costume) e 90 → 90 % (tudo comprado); portais das Ruínas e do Vazio de 90 a 98 % de primeira |

Medidas em `medicoes/equilibrio-chefes/`; explicação em [POLIMENTO.md](../enemy-boss-overhaul/POLIMENTO.md) §3.

## Relíquias que mudam a jogada (BLD-1)
Doze relíquias ganharam um feito; nenhum número antigo mudou. **Motivo:** o maior prêmio de um andar pedia a mesma jogada de antes.
**Medido:** no máximo cerca de 6 % no tempo por inimigo. Regras, números e limites em [RELIQUIAS_QUE_AGEM.md](RELIQUIAS_QUE_AGEM.md).

## O que foi avaliado e ficou como estava
| Item | Por quê |
|---|---|
| Segunda vida a 50 % (A3) | Com os chefes novos, comprar tudo já não apaga o risco: 67 a 92 % no Coração, na jornada. O número saiu do código e virou `FLOORS.secondLife`. |
| Brann e Orin (M5) | Na jornada terminam como os outros: Travessia de 92 % para ambos. Lutam mais devagar, o que é a identidade de Brann. |
| Coração de Espinhos (M4) | Peça de nicho para Natureza; não é inútil para quem usa. |
| Sigilos, fusões, reações, armas | Medidos no Tear 2.0 e na Maestria; nenhum passou dos limites de lá. |
