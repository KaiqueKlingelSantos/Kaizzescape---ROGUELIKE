# Linha de base (etapa B)

Medida no commit `f221bbd`, antes de qualquer mudança de número. Saídas brutas em [`medicoes/antes`](medicoes/antes).

## O que estes números são, e o que não são
| Tipo | Usado aqui? | O que prova |
|---|---|---|
| Simulação | sim | O jogo real (mesma simulação da versão jogável), jogado por um robô |
| Teste automatizado | sim | Uma regra vale sempre |
| Playtest com pessoas | **não houve nenhum** | Nada neste documento descreve pessoas |
| Hipótese de projeto | sim, sempre marcada | Uma aposta a confirmar jogando |

**O robô.** Lê os avisos de ataque e deixa de responder a um quarto deles. Pega a primeira opção oferecida, visita salas
laterais, veste a melhor peça que acha e gasta ouro na loja. Não monta estratégia, não funde sigilos e não muda de plano
depois de perder. Serve para **comparar** antes e depois; as porcentagens não são previsão de vitórias de jogadores.

**Reproduzir.** `npm run probe:balance -- journey-kaizz builds stack relics progress worlds-kaizz traversal-kaizz`.
As sementes são fixas: o mesmo código dá o mesmo resultado.

## Portais sem equipamento guardado (30 partidas por célula, % de vitórias)
| Herói | Compras | Floresta | Catacumbas | Cidadela | Ruínas | Vazio | Coração |
|---|---|---|---|---|---|---|---|
| Kaizz | nenhuma | 87 | 63 | 43 | 100 | 100 | 20 |
| Brann | nenhuma | 70 | 43 | 53 | 47 | 100 | 3 |
| Vessa | nenhuma | 70 | 43 | 57 | 40 | 93 | 23 |
| Orin | nenhuma | 53 | 37 | 20 | 40 | 80 | 7 |
| Sefa | nenhuma | 60 | 30 | 33 | 80 | 93 | 13 |
| Ilunë | nenhuma | 67 | 13 | 50 | 63 | 83 | 3 |
| Kaizz | todas | 100 | 100 | 97 | 100 | 100 | 97 |
| Brann | todas | 100 | 100 | 93 | 97 | 100 | 27 |
| Vessa | todas | 100 | 100 | 90 | 83 | 100 | 53 |
| Orin | todas | 100 | 90 | 83 | 90 | 100 | 40 |
| Sefa | todas | 100 | 97 | 93 | 100 | 100 | 67 |
| Ilunë | todas | 100 | 70 | 93 | 97 | 97 | 50 |

O quarto e o quinto mundos são mais fáceis que o segundo e o terceiro.

## Jornada de um perfil novo (10 perfis)
Cada portal até cair, comprando no Lar e guardando equipamento entre partidas; depois duas Travessias. É a medida mais
próxima de um jogador de verdade. Medida depois das outras, no mesmo commit.

| Herói | De primeira: F / C / Ci / R / V / Co | Vida perdida: F / C / Ci / R / V / Co | Travessia |
|---|---|---|---|
| Kaizz | 100 / 100 / 90 / 100 / 100 / 100 % | 0,47 / 0,62 / 0,58 / 0,24 / 0,15 / 0,27 | 100 % |
| Brann | 60 / 80 / 90 / 100 / 100 / 100 % | 0,79 / 0,63 / 0,47 / 0,19 / 0,28 / 0,23 | 100 % |

O chefe final custa metade da vida que custa o primeiro.

## Travessia (Kaizz, 30 partidas)
| | Sem compras | Compras usuais |
|---|---|---|
| Vitórias | 67 % | 100 % |
| Vida perdida para o chefe, por andar | 0,52 · 0,61 · 0,44 · 0,13 · 0,11 · 0,28 | 0,22 · 0,33 · 0,20 · 0,05 · 0,04 · 0,14 |
| Duração da luta de chefe | 53 s → 34 s (4º andar) | 39 s → 31 s (4º andar) |
| Ouro ganho / no bolso ao fim | 2 262 / 1 457 | 3 558 / 2 576 |

## Builds e empilhamento
- As onze builds com o equipamento final vencem o chefe do Vazio em todas as lutas, perdendo de 0 a 0,10 barra de vida.
- Oito relíquias escolhidas para dano multiplicam o dano por 3,4 a 4,3.
- As mesmas builds curam de 74 a 366 de vida por segundo.
- Relíquias que não mudam o dano: Trama Veloz 0,98; Selo do Guardião do Tear 1,01; Pena Sangrenta 0,97; Espelho Partido
  0,96; Fuso 1,00; Bateria do Vazio 0,99; Lançadeira 0,99.

## Economia permanente
996 Ecos com as seis primeiras vitórias (15 min de robô). Tudo que se compra (1 960) fica pago após 17 vitórias (48 min).
