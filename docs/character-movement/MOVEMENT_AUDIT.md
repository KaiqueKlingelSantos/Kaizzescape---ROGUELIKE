# Auditoria da movimentação

**Data:** 2026-12-25 · **Base:** código em `main` (commit `6f840ad`) · **Método:** leitura do código, medição dos ossos dos pés
quadro a quadro no jogo real e captura das cenas (`e2e/move-tour.mjs`). Nenhum código de movimento foi alterado antes desta auditoria.
**Imagens:** `antes/kaizz.jpg` e `antes/inimigos-e-chefe.jpg`.

## Resumo

O controle responde bem e deve ficar como está. O que parece mecânico é o corpo:

1. **O herói só tem uma animação de deslocamento: correr para a frente.** Como o corpo olha para a mira, andar de lado ou de
   costas mostra uma corrida para a frente enquanto o personagem vai para outro lado. De costas, o pé apoiado escorrega 13,5 m/s.
2. **Os inimigos não têm pernas que se mexem.** As pernas estão coladas no corpo do modelo. Eles deslizam em pose fixa.
3. **Todos os inimigos e chefes usam o mesmo balanço**, na mesma frequência, qualquer que seja a velocidade ou o peso.

## 1. Arquitetura atual

| Parte | Onde | Como funciona |
|---|---|---|
| Movimento do jogador | `src/sim/player.ts` | Passo fixo de 60 Hz. Velocidade sobe em 0,07 s e cai em 0,05 s (`FEEL`). 6,4 m/s (Brann 5,7; um herói 6,6). |
| Direção do jogador | `src/sim/player.ts:86` | O corpo aponta para a mira, no mesmo passo. |
| Esquiva | `src/sim/player.ts` | 5,2 m em 0,2 s. |
| Movimento dos inimigos | `src/sim/enemyAI.ts` | Velocidade aproxima o alvo com `min(1, dt*8)`; direção vira na hora, menos no Portador de escudo. |
| Desenho dos corpos | `src/render/entities.ts` (`animate`) | Lê posição e estado da simulação e posa o modelo. Não altera a simulação. |
| Animação dos heróis | `src/render/heroAnimator.ts`, `src/data/heroAssets.ts` | Escolhe o clipe: morte > esquiva > cena > corrida > parado. |
| Modelos dos heróis | `public/models/heroes/*.glb` | Esqueleto comum de 38 ossos, 12 clipes a 30 quadros por segundo. |
| Modelos de inimigos | `src/render/creatures/*.ts`, `models.ts` | Malhas rígidas fundidas, com poucas dobradiças. |
| Câmera | `src/render/isoCamera.ts` | Segue com suavização independente dos quadros por segundo. |

A simulação não conhece a animação. Isso é uma vantagem: dá para refazer o corpo sem tocar em velocidade, colisão, área de acerto ou tempo de ataque.

## 2. Sistemas de animação existentes

- **Heróis, clipes de base:** `idle` (3,2 s), `run` (0,6 s), `dash`, `death` e cinco de cena. **Por cima:** `cast`, `strike`, `hit`.
- **Inclinação** do corpo pela velocidade e aceleração, para todos (`procAnim.ts`).
- **Compressão** no impacto e nos ataques; **reação ao golpe** só nos inimigos.
- **Inimigos:** um balanço vertical comum, respiração, e dobradiças em alguns: braços, asas, cajado, escudo, capa, sinos, peças soltas do Vazio.
- **Chefes:** o mesmo caminho dos inimigos, mais peças próprias (gaiola, tentáculos, capa).
- **Não existem:** caminhada, partida, parada, giro, passo lateral, passo de costas, nem som de passos.

## 3. Problemas identificados

| # | Problema | Quem | Gravidade |
|---|---|---|---|
| M1 | Uma só animação de deslocamento, para a frente, em qualquer direção | heróis | crítica |
| M2 | Pernas coladas no corpo | todos os inimigos de solo | crítica |
| M3 | Pernas e tronco não se separam: não há como mirar para um lado e andar para outro | heróis | alta |
| M4 | Sem caminhada: abaixo de 3,6 m/s a corrida toca em câmera lenta | heróis, com controle | alta |
| M5 | Sem partida: o corpo já corre no ar antes de um pé empurrar o chão | heróis | alta |
| M6 | Sem parada: a corrida some por mistura, com as pernas onde estiverem | heróis | alta |
| M7 | Balanço igual para todos, sem relação com velocidade ou peso | inimigos e chefes | alta |
| M8 | Parado, o corpo quase não muda em 4 s | heróis | média |
| M9 | Golpe e lançamento mexem só os braços; quadril e pernas ignoram | heróis | média |
| M10 | Chefes viram e andam sem peso, como peças de tabuleiro | chefes | alta |
| M11 | Os cinco heróis que correm usam as mesmas pernas; só braços e tronco mudam | heróis | média |

## 4. Problemas de sincronização

Velocidade do pé em relação ao chão enquanto está apoiado (o certo é zero), medida no Kaizz:

| Cena | Velocidade do corpo | Escorregão médio | Pior quadro |
|---|---|---|---|
| Parado | 0 | 0,00 m/s | 0,01 |
| Caminhada (direcional a 35 %) | 2,2 m/s | 2,06 m/s | 2,22 |
| Corrida para a frente | 6,4 m/s | 2,87 m/s | 5,31 |
| De lado para a mira | 6,4 m/s | **9,55 m/s** | 9,74 |
| De costas para a mira | 6,4 m/s | **13,48 m/s** | 13,88 |
| Lançando em movimento | 6,4 m/s | **7,37 m/s** | 7,72 |
| Parada | 6,4 → 0 | 4,42 m/s | 7,47 |

Um pé conta como apoiado quando está a menos de 4 cm da altura mais baixa da cena. Na corrida para a frente, parte do valor é o instante de tocar e
soltar o chão; no meio do apoio o clipe anda a 6,65 m/s contra 5,93 m/s do corpo (na escala do modelo), 12 % de sobra.

- O clipe de corrida recomeça sempre do quadro zero, sem relação com o pé que está no chão.
- A simulação roda a 60 Hz e o desenho **não interpola** entre passos (já anotado como CMB-5): em telas de 144 Hz o corpo anda aos trancos.
- Os seguidores suaves do desenho usam `min(1, dt*k)`: o resultado muda um pouco com os quadros por segundo.

## 5. Problemas de naturalidade

- Giro de 180°: o modelo roda como um pião; os pés giram no ar junto.
- A inclinação é do corpo inteiro, em torno do chão. O quadril nunca se desloca sozinho, então os joelhos não reagem a nada.
- Nenhum movimento passa do ponto e volta: tudo chega e para.
- Barkhide (1,9 m/s, 125 de vida) e Thornling (3,4 m/s, 34 de vida) balançam igual.
- Thornveil, com 4,2 m, muda de pose menos que o herói.

## 6. Limitações técnicas

- Fusão das malhas dos inimigos: cada dobradiça nova pode custar uma chamada de desenho. Limites atuais: 180 (Low) e 195 (Medium). Com muitos
  inimigos, pernas precisam ser movidas dentro do shader ou dentro de uma única malha.
- O Blender não está instalado neste ambiente (há como instalar). Refazer clipes para seis heróis custaria caro e não resolveria direções
  intermediárias; resolver as pernas em tempo real resolve.
- O desempenho em placa de vídeo real não pode ser medido aqui.

## 7. O que pode ser reaproveitado

- A simulação inteira, sem mudança. A câmera, sem mudança.
- O esqueleto comum: uma solução de pernas serve aos seis heróis, com dados próprios.
- Os clipes: `idle` e `run` continuam dando braços, tronco e capuz; `dash`, `death`, cenas e ataques ficam como estão.
- Inclinação, compressão e reação ao golpe.
- `poseDrift` e as dobradiças dos inimigos.

## 8. Melhorias prioritárias

1. **Pernas que pisam de verdade** (M1, M3, M4, M5, M6): cada pé fica preso ao chão enquanto apoia e dá o passo na direção real do movimento.
   Protótipo no Kaizz: `PROTOTYPE_SPEC.md`.
2. **Quadril vivo** (M8, M9): peso que atrasa na partida, passa do ponto na parada, afunda no golpe.
3. **Dados por herói** (M11), com base nos traços que já existem no jogo.
4. **Passo dos inimigos por categoria** (M2, M7): leve, pesado, flutuante, ágil, com custo de desenho controlado.
5. **Presença dos chefes** (M10): passos lentos com peso, giro com atraso visível, antecipação e recuperação do corpo todo.
6. **Interpolação entre passos da simulação** (CMB-5), no polimento.

## Notas honestas

- As capturas são do jogo real, mas desenhadas por software, sem placa de vídeo. Elas mostram poses e sincronização, não fluidez a 60 quadros por segundo.
- A sensação do controle na mão só pode ser julgada jogando.
