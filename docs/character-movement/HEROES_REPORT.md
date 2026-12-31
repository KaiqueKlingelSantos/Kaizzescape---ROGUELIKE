# Os cinco heróis: relatório

**Data:** 2026-12-25 · **Estado:** implementado, aguardando o dono jogar. Especificação: `HERO_GAITS.md`.
**Imagem:** `depois/herois-antes-e-depois.jpg`.

## O que mudou

| Herói | Como anda agora |
|---|---|
| Brann | passo pesado, pés afastados, mais tempo no chão; o casaco abre com o joelho |
| Vessa | passada longa quase numa linha; o vestido se abre para a perna e o fio continua preso à agulha, ao quadril e à mão |
| Orin | muitos passos curtos e apressados, curvado como antes |
| Sefa | não pisa: a inclinação segue a direção real, as pernas ficam para trás na partida e balançam na parada; a âncora não gira com ela |
| Ilunë | desliza com passos baixos sob o vestido; a cauda fica para trás do movimento, e não para trás da mira |

Velocidade, atributos, mira, tempo de ataque, esquiva, colisão e área de acerto não mudaram. Nenhum arquivo da simulação foi tocado.

## Pé com peso, no esqueleto real

Metros por segundo em relação ao chão (o certo é zero; o limite é 0,3):

| | Corrida | De lado | De costas | Caminhada | Parada | Meia-volta | Girar parado |
|---|---|---|---|---|---|---|---|
| Kaizz | 0,00 | 0,02 | 0,03 | 0,06 | 0,00 | 0,12 | 0,01 |
| Brann | 0,15 | 0,22 | 0,07 | 0,09 | 0,02 | 0,25 | 0,01 |
| Vessa | 0,00 | 0,05 | 0,02 | 0,07 | 0,01 | 0,07 | 0,00 |
| Orin | 0,00 | 0,01 | 0,02 | 0,04 | 0,00 | 0,06 | 0,00 |
| Ilunë | 0,03 | 0,06 | 0,01 | 0,10 | 0,00 | 0,18 | 0,00 |

## Filmado no jogo, antes e depois

Todo pé a menos de 4 cm do ponto mais baixo entra nesta conta, mesmo o que está passando no ar:

| | Corrida | De lado | De costas | Caminhada | Parada |
|---|---|---|---|---|---|
| Brann | 2,08 → 0,08 | 8,58 → 0,08 | 12,21 → 0,65 | 2,34 → 0,06 | 0,63 → 0,29 |
| Vessa | 3,04 → 0,27 | 9,66 → 0,29 | 13,39 → 0,60 | 2,13 → 0,08 | 4,30 → 0,20 |
| Orin | 2,96 → 0,44 | 8,56 → 0,44 | 12,92 → 0,78 | 1,56 → 0,01 | 1,23 → 0,20 |
| Ilunë | 5,20 → 1,01 | 6,82 → 0,82 | 7,07 → 0,93 | 1,85 → 0,48 | 1,07 → 1,14 |

A Ilunë fica com os números maiores porque dá passos baixos de propósito: o pé que passa rente ao chão conta como apoiado. Na parada o valor
nem melhora por essa conta; pela tabela de cima, o pé com peso está parado. A Sefa não aparece porque não pisa.

## Encontrado ao filmar, e corrigido

- O vestido abria pelo joelho, mas de lado a canela e o pé atravessavam o pano. Agora ele abre pela parte da perna que estiver mais longe, na
  frente, atrás e dos lados. O teste compara cada lado do vestido com o que o clipe antigo já deixava aparecer.
- A passada da Ilunë era longa demais para o alcance da perna quando ela ia de lado. Ficou mais curta.
- A Sefa trocava a pose de voo pela de parada de uma vez. Agora entra rápido e solta devagar.

## Critérios de aceite

| # | Critério | Resultado |
|---|---|---|
| 1 | Pé com peso abaixo de 0,3 m/s | Cumprido (tabela acima; também na parada, na meia-volta e no giro) |
| 2 | Joelhos, chão e mira | Cumprido (teste) |
| 3 | Cada um com o seu passo | Cumprido (teste) |
| 4 | Vestido, fio e âncora | Cumprido (teste; sem o código do tecido, três testes falham) |
| 5 | Pernas da Sefa | Cumprido (teste) |
| 6 | Esquiva, morte e cenas iguais | Cumprido (teste) para esquiva e morte; as cenas usam o mesmo caminho |
| 7 | Filmado antes e depois | Cumprido. A aprovação é do dono. |

## Custo

Por quadro, por herói na tela: de 6–13 para 10–31 microssegundos (a Vessa é a mais cara, por causa do vestido e do fio). Só há um herói em
jogo, então isso é menos de 0,2 % de um quadro a 60. Nenhum desenho a mais.

## O que falta ver

- Dano e morte foram filmados depois, em `QA.md`. Placa de vídeo real, controle físico e a sensação de quem joga também não.
- O chão das capturas é plano; o jogo não tem rampas.
- De lado, a perna da Vessa aparece pela fenda do vestido. No clipe antigo ela já aparecia; continua assim por escolha.
