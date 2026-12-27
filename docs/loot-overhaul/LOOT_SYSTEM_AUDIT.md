# Auditoria do sistema de espólios (segunda rodada)

**Data:** 27/12/2026. Feita antes de qualquer mudança desta rodada, lendo o código, medindo com o robô e filmando o jogo (`imagens/v2-antes.jpg`).
A primeira rodada (`LOOT_VISUAL_AUDIT.md`, `PILOTO.md`, `EXPANSAO.md`) já trocou formas, queda, ímã e baús. Esta parte do que ela deixou.

O estado abaixo é o de **antes**; o que foi resolvido está em `IMPLEMENTATION_REPORT.md`.

## 1. Estado de cada sistema

| Nº | Sistema | Onde | Estado |
|---|---|---|---|
| 1 | Inimigos comuns | `world.ts` `killActor`, `dropGold` | IMPLEMENTED BUT NEEDS IMPROVEMENT: conta errada (LS-01, LS-02) |
| 2 | Elites | mesmo lugar, ouro × 3, 60 % de cura | IMPLEMENTED BUT NEEDS IMPROVEMENT: parece um inimigo comum (LS-06) |
| 3 | Chefes | `rooms.ts` `onBossKilled` | IMPLEMENTED BUT NEEDS IMPROVEMENT: ouro escondido pelo corpo (LS-07) |
| 4 | Objetos quebráveis | `props.ts` | IMPLEMENTED AND WORKING |
| 5 | Baús normais | `rooms.ts`, `chest.ts`, `chestForms.ts` | IMPLEMENTED AND WORKING, aprovado pelo dono no piloto |
| 6 | Baús secretos | os mesmos, com os fios da Trama | IMPLEMENTED AND WORKING; o das Catacumbas REQUIRES VISUAL VALIDATION |
| 7 | Ouro | `pickups.ts`, `lootView.ts` | IMPLEMENTED BUT NEEDS IMPROVEMENT: 30 e 120 quase iguais (LS-05) |
| 8 | Cura | idem; número verde e pulso na barra | IMPLEMENTED AND WORKING |
| 9 | Mana | idem | PARTIALLY IMPLEMENTED: a interface não reage (LS-08) |
| 10 | Bônus temporários | idem; aviso com nome e efeito | IMPLEMENTED AND WORKING |
| 11, 12 | Sigilos e relíquias | pedestal, baú, loja | IMPLEMENTED BUT NEEDS IMPROVEMENT: o aviso não mostra a raridade (LS-09) |
| 13, 14 | Catalisadores e Echoes | baú e eventos | IMPLEMENTED AND WORKING |
| 15 | Ímã | `pickups.ts` | IMPLEMENTED BUT NEEDS IMPROVEMENT: o grupo voa em linha, todo junto (LS-10) |
| 16 | Contabilização | `pickups.ts` `take` | IMPLEMENTED BUT NEEDS IMPROVEMENT (LS-01 a LS-03) |
| 17 | Animações, partículas, sons | `lootView.ts`, `audio.ts` | funcionam; som REQUIRES HUMAN LISTENING |
| 18 | Interface | `hud.ts` | funciona; ouro agrupado em uma soma |
| – | Tema por bioma nos itens do chão | – | NOT IMPLEMENTED (LS-11); só baús e cacos têm tema |

## 2. Problemas encontrados

| Id | Problema | Evidência | Prioridade |
|---|---|---|---|
| LS-01 | O total de ouro muda ao ser dividido: cada moeda é arredondada sozinha | 10 viram 9; 18 viram 20; 70 viram 72 | **P0** |
| LS-02 | Inimigo com `gold: 0` paga 1. São os invocados (pássaros de papel), feitos para não pagar | `take`: `Math.max(1, …)` por moeda | **P0**: ouro sem limite enquanto quem invoca vive |
| LS-03 | Ouro ainda no chão se perde ao atravessar o portal, inclusive o de baú que ainda está abrindo | robô, por andar: 39,2 no Vazio, 13,6 na Floresta, menos de 1 nos outros | **P0** |
| LS-04 | Passando da capacidade do lote (64 moedas, 24 curas…), o item existe e não aparece | `push` desiste em silêncio. O robô chegou a 29 itens juntos, então é raro | P1 |
| LS-05 | Quantias bem diferentes têm quase a mesma imagem | filme | P1 |
| LS-06 | O elite não tem momento próprio de recompensa | filme | P1 |
| LS-07 | O ouro do chefe sai atrás do corpo e é puxado antes de ele se desfazer | filme | P1 |
| LS-08 | Pegar mana não mexe na barra nem mostra quanto | `hud.ts` só ouve bênçãos | P2 |
| LS-09 | O aviso de sigilo ou relíquia é igual do comum ao lendário | `hud.ts` | P2 |
| LS-10 | Moedas do mesmo monte partem juntas e se sobrepõem no voo | filme | P2 |
| LS-11 | O que cai no chão é igual nos cinco mundos | código | P2 |
| LS-12 | `life: 40` é gravado em cada item e **nunca é lido**. Nada expira | busca no código | P3: campo morto, engana quem lê |
| LS-13 | Um item que nasce dentro de um bloco sólido não consegue sair | teste com 38.462 moedas: as do chão livre chegam **todas**; das nascidas dentro de pedra, 979 ficam (salas recortadas da Floresta e das Catacumbas) | P3: não vi nenhum caso real |

### Quanto o arredondamento mudava

10 andares por mundo, robô com Kaizz. Ouro por andar:

| Mundo | Devido | Pago + esquecido | Diferença |
|---|---|---|---|
| Floresta | 280,0 | 281,9 | +1 % |
| Catacumbas | 329,3 | 369,3 | **+12 %** |
| Cidadela | 441,2 | 448,8 | +2 % |
| Ruínas | 481,9 | 511,1 | **+6 %** |
| Vazio | 593,8 | 598,8 | +1 % |

A maior parte do excesso nas Catacumbas vem de inimigos que valem menos de 1 e pagam 1. "Todo inimigo que vale algo paga ao menos uma moeda" é o que o jogador vê hoje, e os números do jogo foram medidos assim. **Essa regra fica.** Tirá-la mudaria a economia, o que depende de autorização.

## 3. Dependências

- `pickup`, `pickupLand`, `loot`, `chestOpen` e `kill` são ouvidos por imagem, som, interface e registro da partida.
- O sorteio de onde cada moeda cai usa o mesmo sorteio do combate. O **número** de moedas não pode mudar, ou toda a luta seguinte muda para a mesma semente.
- Nada do que está no chão é gravado. A versão da gravação continua 5.
- Limites de desenho: 180 no Baixo, 195 no Médio.

## 4. Ordem

1. Conta exata, nada perdido no portal, capacidade (LS-01 a LS-04, LS-12, LS-13).
2. Ouro em três tamanhos, elite, chefe (LS-05 a LS-07).
3. Ímã em grupo, tema por bioma, interface e som (LS-08 a LS-11).

LT-18 (o baú secreto pode dar sigilo comum num perfil novo) continua aberto: muda sorteio e espera autorização.
