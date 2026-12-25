# Protótipo: o Kaizz anda de verdade

**Estado:** especificação escrita antes do código. Vale só para o Kaizz até a aprovação do dono.

## Ideia

Hoje o clipe manda nas pernas e o corpo desliza por cima. No protótipo, **o chão manda nas pernas**: um pé apoiado fica preso ao ponto do
chão onde pisou; quando a passada termina, ele se levanta e vai até onde o corpo estará. Quadril, joelho e calcanhar são calculados a partir
daí. O pé não escorrega em nenhuma direção, porque a posição dele não depende do clipe.

A parte de cima do corpo continua vindo dos clipes feitos à mão, no compasso das pernas.

## O que muda no corpo

| Estado | Como nasce |
|---|---|
| Parado | Os pés ficam presos; o peso passa de uma perna para a outra em intervalos irregulares; a cabeça olha em volta de vez em quando. |
| Caminhada | Passada curta, um pé sempre no chão, quadril sobre a perna de apoio. |
| Corrida | Passada longa, apoio curto, os dois pés no ar entre passos, calcanhar alto. |
| Partida | O pé de trás empurra primeiro; o quadril atrasa e alcança. |
| Parada | O pé que está no ar termina o passo, o outro se ajeita; o quadril passa um pouco do ponto e volta. |
| Giro parado | O tronco vira primeiro, com a mira; os pés dão um passo quando o corpo já torceu demais. |
| De lado e de costas | O quadril vira até 60° para o lado do movimento e o tronco continua na mira; de costas, os pés recuam. |
| Golpe e lançamento | O quadril entra no movimento e os joelhos acompanham. |
| Esquiva e morte | Clipes atuais, sem mudança; ao sair, os pés partem de onde estão. |

## O que não muda

Velocidade, aceleração, mira, tempo de ataque, esquiva, colisão, área de acerto, câmera. O desenho só lê a simulação. O tronco segue a mira tão
depressa quanto hoje.

## Peças

- `src/data/gait.ts`: números do passo por herói (só o Kaizz por enquanto). Herói sem dados usa o sistema atual.
- `src/render/gait.ts`: regras do passo, sem three.js no caminho das contas puras; testadas sozinhas.
- `src/render/heroLegs.ts`: aplica as regras ao esqueleto depois do clipe.
- `src/render/heroAnimator.ts`: mistura parado e corrida pela velocidade e entrega o corpo às pernas.

## Critérios de aceite

1. Escorregão do pé apoiado abaixo de 0,3 m/s em média, em caminhada, corrida, lado, costas, lançando e parada (hoje: 2 a 13 m/s).
2. O tronco aponta para a mira com o mesmo atraso de hoje; nenhum arquivo de `src/sim` muda.
3. Nenhum joelho dobra ao contrário e nenhuma perna estica além do tamanho.
4. O mesmo percurso a 30, 60 e 144 quadros por segundo dá as mesmas passadas (diferença menor que 3 cm).
5. Depois de parar, os dois pés estão no lugar de descanso em até 0,5 s.
6. Nenhuma alocação por quadro e nenhuma chamada de desenho a mais.
7. Antes e depois gravados com a mesma entrada. **A aprovação visual é do dono.**
