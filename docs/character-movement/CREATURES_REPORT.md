# As criaturas da Floresta: relatório

**Data:** 2026-12-25 · **Estado:** implementado nos oito inimigos da Floresta, aguardando o dono ver em jogo. Especificação: `CREATURE_GAITS.md`.
**Imagem:** `depois/floresta-antes-e-depois.jpg`.

## O que mudou

- Quem tem patas **pisa**: Thornling, Sporecaster, Duskstalker, Barkhide e Lantern Stag. O pé apoiado fica no chão e o corpo passa por cima.
- Quem não tem anda do seu jeito: o Hollow Shaman desliza e planta o cajado, o Bramblebomb pula, o Gloomwing bate asas conforme a velocidade.
- O balanço vem da distância andada. Antes era o mesmo seno para todos, no mesmo ritmo.
- O Barkhide vira mais devagar, tomba de lado a lado e assenta a cada passo. O aviso do golpe no chão continua exato: ele vem da simulação.
- O chapéu do Sporecaster e a lanterna do cervo atrasam e voltam quando o corpo acelera ou para.
- Parados, mudam o peso de lado e olham em volta, cada um no seu tempo.

Nada em `src/sim` mudou: velocidade, ataques, avisos, acertos e colisões são os mesmos.

## Medidas

| O quê | Resultado |
|---|---|
| Pé apoiado (em frente, de lado, em curva), modelo real | abaixo de 0,3 m/s em todos (teste) |
| Chamadas de desenho, 10 inimigos em combate | 79 de 180 no Low, 97 de 195 no Medium |
| Custo por inimigo por quadro | 0,3 a 1,1 microssegundo |
| Criar as patas | até 16 ms na primeira vez de cada espécie, durante o carregamento do andar; até 1 ms depois |

## Encontrado ao filmar, e corrigido

- O pé do Duskstalker se soltava da canela no passo longo. O modelo já tinha um vão ali; o pé ganhou calcanhar.
- A passada do cervo era longa demais para as pernas finas.

## Critérios de aceite

| # | Critério | Resultado |
|---|---|---|
| 1 | Pé apoiado abaixo de 0,3 m/s | Cumprido (teste) |
| 2 | Parado, todos os pés no chão em 0,8 s; girar dá passos | Cumprido (teste) |
| 3 | Mesma fase a 30, 60 e 144 quadros | Cumprido (teste) |
| 4 | Em repouso a malha é idêntica | Cumprido (teste) |
| 5 | Nenhum desenho a mais, memória liberada | Cumprido (medição, teste e 18 visitas de andar sem crescer) |
| 6 | Cada um com os seus números, Barkhide o mais pesado | Cumprido (teste) |
| 7 | Congelado para no meio do passo | Cumprido (teste) |
| 8 | Filmado antes e depois | Cumprido. A aprovação é do dono. |

## O que falta

- Os inimigos dos outros cinco biomas ainda usam o balanço antigo.
- Os chefes também: ficam para a etapa seguinte.
- Dano, morte e salas cheias não foram filmados. O jogador automático passou por salas cheias sem erro.
- Placa de vídeo real, não medida.
