# Movimento: bateria final (etapa 8)

**Estado:** feita em 2026-12-31. Falta gente jogando.

Os seis heróis foram filmados no jogo, passo a passo, com `e2e/move-tour.mjs`, nos modelos atuais (os refeitos no pedido V). Os filmes foram
olhados; os números vêm dos ossos durante o filme.

## Os 16 casos

| # | Caso | Resultado | Como foi visto |
|---|---|---|---|
| 1 | Parado | Bom | seis heróis |
| 2 | Andar | Bom | seis heróis |
| 3 | Correr | Bom | seis heróis |
| 4 | Acelerar | Bom | seis heróis |
| 5 | Parar | Bom | seis heróis |
| 6 | Mudar de direção | Bom | meia-volta e curva, seis heróis |
| 7 | Girar parado | Bom | seis heróis |
| 8 | Atacar parado | Bom, com ressalva | seis heróis; ver abaixo |
| 9 | Atacar correndo | Bom | seis heróis |
| 10 | Esquiva | Bom | seis heróis |
| 11 | Dano | Bom | parado e correndo: recuam, clareiam e voltam |
| 12 | Morte | **Defeito achado e corrigido** | seis heróis |
| 13 | Inimigos perseguindo | Bom | 22 dos 27 comuns, sozinhos |
| 14 | Inimigos atacando | Bom | a maioria dos 22 chega a preparar ou dar o golpe no trecho filmado |
| 15 | Chefes | Bom | todos, Thornveil também na terceira fase |
| 16 | Muitos ao mesmo tempo | Bom | dez inimigos da Floresta em volta do Kaizz por 4 s |

## O defeito: o herói caía branco (KZS-108)

O golpe acende o herói por um instante. Esse relógio só andava com ele vivo; no golpe fatal parava no máximo, e o corpo caía e ficava no chão
desbotado até a tela de derrota. Agora o relógio continua. O teste falha sem o conserto.

![Brann caindo, antes em cima e depois embaixo](depois/queda-brann-antes-depois.jpg)

## Os pés

Metros por segundo que o pé desliza enquanto está a menos de 4 cm do ponto mais baixo. É a conta dura: inclui o pé que passa rente ao chão.

| | Corrida | De lado | De costas | Caminhada | Parada | Meia-volta | Curva | Girar parado |
|---|---|---|---|---|---|---|---|---|
| Kaizz | 0,01 | 0,56 | 0,40 | 0,08 | 0,14 | 0,21 | 0,13 | 0,09 |
| Brann | 0,08 | 0,08 | 0,60 | 0,06 | 0,28 | 0,04 | 0,02 | 0,16 |
| Vessa | 0,27 | 0,29 | 0,61 | 0,07 | 0,20 | 0,40 | 0,67 | 0,19 |
| Orin | 0,44 | 0,44 | 0,78 | 0,01 | 0,20 | 0,17 | 0,12 | 0,14 |
| Ilunë | 1,01 | 0,82 | 0,93 | 0,48 | 1,14 | 0,51 | 0,64 | 0,50 |

São os números dos relatórios anteriores, com diferença de até 0,05: trocar os modelos não estragou o andar. O pé que carrega peso continua
abaixo de 0,3 m/s nos testes (`tests/hero-gaits.test.ts`). A Sefa voa, então a conta não vale para ela.

## O que se viu e ficou como está

- Na queda, a saia da Ilunë se abre muito quando os joelhos dobram, e por um terço de segundo parece uma placa. Depois assenta.
- No golpe parado, o corpo de Orin e de Ilunë quase não se mexe na distância normal da câmera: quem conta o golpe é o arco de luz.

## O que não foi verificado

- Ninguém jogou. Ritmo, peso e resposta são opinião de quem joga.
- Placa de vídeo real, tela de 144 Hz e controle físico.
- Cinco inimigos comuns não foram filmados sozinhos nesta bateria: Carrilhão, metade do Rastejante, Porta-estandarte, Glifo Errante e
  Bramblebomb (este aparece no grupo). O Carrasco só foi visto na investida.
