# Os chefes: relatório

**Data:** 2026-12-26 · **Estado:** implementado, aguarda o dono ver em jogo. Especificação: `BOSS_PRESENCE.md`.
**Imagem:** `depois/chefes-antes-e-depois.jpg`.

## O que mudou

- **Cada golpe tem corpo.** Tronco, altura e os dois braços vão para uma pose de preparo, seguram, e atravessam o golpe. São 40 pares de poses, mais cinco do Seu Eco, em dados
  (`src/data/bossPresence.ts`), nenhum repetido no mesmo chefe.
- **Cintura.** Quem arrasta manto, cera ou raízes se curva e torce por cima da barra, que fica no chão. Antes o corpo tombava inteiro, como uma peça.
- **Postura por fase**, mais agressiva a cada uma. O Thornveil se ergue 42 cm na fase 3 e anda sobre as oito raízes, que agora pisam.
- **Reações.** Ao mudar de fase, o chefe dobra com o golpe, se ergue e treme no rugido. Ao morrer, desaba enquanto se desfaz.
- **O Seu Eco é o herói da partida:** o modelo novo, em sombra, com contorno claro. Anda, esquiva e morre com os clipes do herói. No aviso, ergue a mão e recua; no golpe, lança.
- A roda de mãos do Archivist anda em tiques. As lâminas do Unraveler abrem no preparo e fecham no corte.

Nada em `src/sim` mudou: avisos, acertos, dano, velocidade e fases são os mesmos.

## Encontrado no caminho, e corrigido

- Montar as raízes do Thornveil levava 74 ms. Agora leva 16, com pesos idênticos. O Barkhide caiu de 40 para 18.
- O Seu Eco saiu quase preto na primeira versão. As cores do herói voltaram a aparecer, no escuro.

## Medidas

| O quê | Resultado |
|---|---|
| Preparo pronto no fim do aviso; impacto em 0,1 s | todos os golpes, a 30 e 60 quadros por segundo (teste) |
| Barra no chão com o corpo curvado | menos de 6 cm de diferença (teste) |
| Raízes do Thornveil apoiadas | abaixo de 0,3 m/s (teste) |
| Custo por chefe por quadro | 0,8 a 2,2 microssegundos, sem contar o Seu Eco |
| Desenhos por quadro, chefe na fase 3 | 54 de 180 no Low, 72 de 195 no Medium |
| Desenhos por quadro, Seu Eco | 38 de 180 no Low, 53 de 195 no Medium |
| Memória | 18 visitas de andar, pelos seis mundos, sem crescer |

## Critérios de aceite

| # | Critério | Resultado |
|---|---|---|
| 1 | Pose própria por golpe | Cumprido (teste) |
| 2 | 85 % do preparo no fim do aviso, 70 % do impacto em 0,1 s | Cumprido (teste) |
| 3 | Olha para onde o golpe vai | Cumprido (teste, pela conta da velocidade de giro) |
| 4 | Barra no chão | Cumprido (teste) |
| 5 | Regras das criaturas: pés, congelamento, quadros por segundo, memória | Cumprido (teste) |
| 6 | Desenhos por quadro | Cumprido: cada malha virou uma malha com ossos, uma por uma; o Seu Eco dentro do limite (medição) |
| 7 | Filmado antes e depois, cada um na própria sala | Cumprido. A aprovação é do dono. |

## O que não foi verificado

- Placa de vídeo real, não medida. Nenhuma pessoa jogou esta versão.
- As quedas foram filmadas só no "depois". A queda das Gêmeas de Cera e o Manto aberto não foram filmados.
- Os golpes foram filmados nos primeiros 2,7 segundos de cada luta, e não todos os 40. As poses que faltaram só têm teste automático.
