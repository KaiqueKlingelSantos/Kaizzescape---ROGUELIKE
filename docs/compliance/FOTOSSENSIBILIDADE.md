# Clarões no combate: o que foi medido

Versão 0.1 · 01/01/2027 · Medição feita por programa. **Não é laudo médico, não substitui a ferramenta de análise nem o profissional que a lê, e não prova que o jogo é seguro para quem tem epilepsia fotossensível.**

## 1. A regra usada

WCAG 2.3.1: no máximo **três clarões em qualquer segundo**. Um clarão é um par de mudanças opostas de 10 % ou mais da luz máxima, com o lado escuro abaixo de 0,8, ou um par que entra ou sai do vermelho saturado. Só conta quando cobre um quarto de uma janela de 10° da visão, que numa tela de 1024 × 768 mede 341 × 256.

O medidor (`src/dev/flashMeter.ts`, testes em `tests/flash-meter.test.ts`) conta célula por célula numa grade de 96 × 54, a 30 imagens por segundo do tempo do jogo. Células que piscam fora de compasso somam a mesma área: é a leitura mais severa.

## 2. O que foi filmado

`node e2e/flashes.mjs`: 14 cenas, cada uma como o jogo vem e com "Reduzir clarões". Kaizz imortal, parado, com o botão apertado e mana sempre cheia: mais luz do que uma partida comum mostra.

| Cena | Como vem | Com "Reduzir clarões" |
|---|---|---|
| Magias em grupo de dez inimigos (fogo, raio, luz, sangue, reações, meteoro) | 0 ou 1 | 0 ou 1 |
| Vida baixa na Cidadela | 1 | 1 |
| Chefes dos cinco primeiros mundos, fase 3 | 1 ou 2 | 0 a 2 |
| Soberano Oco, fase 3 | **3** (antes, 4) | 2 (antes, 4) |
| Borda vermelha de quem apanha, no ritmo mais rápido permitido | 0 de luz, **3 de vermelho** | 0 |
| Filme da abertura (10 imagens por segundo, menos preciso) | 2 | não medido |

## 3. O que foi corrigido

1. **A borda vermelha da tela** acendia a cada tique de veneno ou fogo, sem limite. Agora descansa 0,4 s entre uma vez e outra (`src/core/flashGate.ts`). Todo golpe ainda acende, porque o herói fica 0,5 s sem poder ser atingido de novo.
2. **O tremor da câmera** fazia os avisos listrados do Soberano tremerem na tela, e isso conta como clarão: sem tremor a mesma cena caía de 4 para 2. O tremor que se acumula agora para em 0,85; nenhum golpe sozinho chega lá, então nenhum mudou.
3. **"Reduzir clarões"** agora também deixa o tremor em 40 %. A direção de arte já prometia isso, e o código não fazia.

## 4. O que esta medição não diz

- O Soberano e a borda vermelha estão **no limite**, não longe dele.
- A interface por cima do jogo (barras, números, cartões) só foi medida na cena da borda.
- Não foram filmados: sub-chefes, Seu Eco, elites, baús, telas de vitória e derrota, portais, outros heróis.
- Foi medida a qualidade média, num computador sem placa de vídeo. O brilho real depende da tela.
- Padrões listrados parados, que também podem incomodar, não entram nesta regra.
- Nenhuma pessoa com fotossensibilidade e nenhum profissional de saúde viu o jogo.

**Falta:** análise com ferramenta reconhecida e revisão profissional do resultado e do texto do aviso.
