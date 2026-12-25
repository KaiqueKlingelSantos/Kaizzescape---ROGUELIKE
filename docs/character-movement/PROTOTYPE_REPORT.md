# Relatório do protótipo: o Kaizz anda de verdade

**Estado:** implementado, aguardando a aprovação visual do dono. Só o Kaizz mudou; os outros cinco heróis, os inimigos e os chefes continuam
como antes. Quadros lado a lado: `depois/kaizz-antes-e-depois.jpg`. Especificação e critérios: `PROTOTYPE_SPEC.md`.

## O que mudou

- **O pé apoiado fica no chão.** O passo seguinte vai para onde o corpo está indo, em qualquer direção.
- **Quadril vivo.** Vira até 60° para o lado do movimento enquanto o tronco segue a mira; atrasa na partida, passa um pouco do ponto na parada
  e recebe o impulso dos golpes.
- **Caminhada e corrida diferentes.** Na caminhada há sempre um pé no chão; na corrida os dois saem do chão entre os passos.
- **Parada e giro.** O pé que está no ar termina o passo. Girando parado, o tronco vai primeiro e os pés dão passos curtos.
- **Repouso.** O peso muda de perna e a cabeça olha em volta em intervalos que não se repetem.
- **O tronco vira igual em qualquer taxa de quadros**, com o mesmo atraso de antes a 60 quadros por segundo.

Velocidade, mira, tempos de ataque, esquiva, colisão e áreas de acerto não mudaram: nenhum arquivo de `src/sim` ou `src/combat` foi tocado.

## Medições no jogo

Velocidade média do pé perto do chão (m/s), com a mesma entrada antes e depois. Quanto menor, menos ele escorrega.

| Movimento | Antes | Depois |
|---|---|---|
| Partida | 2,14 | 0,05 |
| Caminhada | 2,06 | 0,09 |
| Corrida | 2,87 | 0,01 |
| De lado | 9,55 | 0,55 |
| De costas | 13,48 | 0,40 |
| Parada | 4,42 | 0,14 |
| Meia-volta | 2,28 | 0,21 |
| Curva | 2,99 | 0,13 |
| Girar parado | 0,82 | 0,04 |
| Lançar em movimento | 7,37 | 0,11 |

A conta considera "perto do chão" todo pé até 4 cm acima do ponto mais baixo. Por isso, de lado e de costas entram um ou dois quadros em que o
pé ainda está no ar, pousando ou passando baixo. Contando só o pé que carrega peso, o teste no esqueleto real fica abaixo de 0,3 m/s em todas
as direções testadas.

## Critérios de aceite

| # | Critério | Resultado |
|---|---|---|
| 1 | Pé apoiado abaixo de 0,3 m/s | Cumprido para o pé com peso (teste). Pela conta mais dura da tabela, de lado e de costas passam do limite. |
| 2 | Mira com o mesmo atraso, simulação intocada | Cumprido |
| 3 | Joelho não inverte, perna não estica demais | Cumprido (teste em cinco direções) |
| 4 | Mesmas passadas a 30, 60 e 144 quadros | Cumprido (teste das regras do passo) |
| 5 | Pés em repouso em até 0,5 s | Cumprido: 0,25 s na cena filmada. O teste, que cobre várias velocidades, aceita até 0,56 s. |
| 6 | Nenhuma alocação por quadro, nenhum desenho a mais | **Parcial.** Nenhum objeto e nenhum desenho novo, mas sobra cerca de 0,6 KB por quadro em números temporários do motor de JavaScript (o misturador do three.js já gasta cerca de 2,8 KB). O tempo por quadro foi de 6 para 12 microssegundos. |
| 7 | Antes e depois com a mesma entrada | Cumprido. A aprovação é do dono. |

## O que falta ver

- Dano, morte e muitos personagens ao mesmo tempo não foram filmados neste protótipo. A morte usa o clipe antigo; a passagem está testada.
- Taxa de quadros em placa de vídeo real, controle físico e a sensação nas mãos de quem joga.
- A esquiva continua com o clipe atual; os pés só retomam o chão quando ela termina.
- Na câmera do jogo o herói é pequeno: a diferença aparece mais de lado, de costas e na parada do que na corrida reta.
