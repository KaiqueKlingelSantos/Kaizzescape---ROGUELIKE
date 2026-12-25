# Fase 2 — Relatório

Data: 25/12/2026 · parte de `d556bb6` · estado: **implementada, aguardando você jogar**. Nada foi publicado.

## 1. O que melhorou

| Item | Antes | Agora |
|---|---|---|
| **UX-1** ensinar (era o único crítico) | Nada dizia como jogar | Uma dica por vez, com a tecla do aparelho na mão, que some depois de feita: andar, sair do Lar, lançar, avançar, golpear, reações, Tear e mapa. Volta em Configurações → Jogabilidade |
| **NAR-3** primeira página | Seis páginas antes da primeira luta | Uma. O capítulo inteiro abre na visita seguinte |
| **UX-2** continuar | Fechar o jogo encerrava a partida | "Continuar jornada" no menu, no começo do andar em que você parou; a pausa também salva e sai |
| **UX-3** loja | Preço sem dizer o que o item faz | Cartão com efeito, "você já tem" e a sinergia que ele completa |
| **EXP-3** mapa | Salas vizinhas em branco | Ícone do que há em cada porta, com legenda |
| **BOS-1** câmera | Chefe atrás da própria barra | A câmera se inclina para o chefe; a cabeça fica abaixo da barra |
| **BOS-2** projéteis | Disco rosa chapado | Núcleo escuro com aro; agulhas e páginas próprias nos chefes |
| **CMB-1, 2, 4** | Fenda prendia o herói; no controle a magia caía longe; toque curto se perdia | Corrigidos |
| **NAR-1, UX-4, EXP-5** | Páginas que nunca abriam; "apagar progresso" levava as proteções; altar grátis com 1 de vida | Corrigidos |
| **STB-1, 2, 3** | Erro repetido e perda de imagem congelavam o jogo; duas abas apagavam progresso | Aviso com saída, e uma só janela dona do save |
| **ENM-1** lutas em grupo | 52 a 67 % das ondas com um inimigo só, nas regiões 2 a 5 | Nenhuma. 3,5 a 5,2 por onda, em grupos escritos à mão |
| **KZS-090** (novo) | Magia de chão caía 0,6 m além da mira | Cai na mira |
| **KZS-091** (novo) | O aviso do Fragmento Inverso clareava a sala inteira | Faixa fina; a sala continua visível |

## 2. Reconstruído
Só a montagem das ondas das regiões 2 a 5 (`docs/specs/GROUP_FIGHTS.md`).

## 3. Preservado
A Floresta gera os mesmos andares, semente por semente. Nas outras regiões, salas, portas, obstáculos e recompensas são idênticos: só muda quem está na onda. Vida e dano de cada inimigo não mudaram. Saves antigos abrem sem conversão.

## 4. Mudança de balanceamento: antes e depois

Mesmo robô, mesmas sementes (`npm run probe:encounters`).

| Região | Inimigos por onda | Segundos por luta | Vida perdida por luta | Ouro até o chefe |
|---|---|---|---|---|
| Catacumbas | 1,6 → 5,1 | 9,6 → 12,1 | 6 → 13 % | 209 → 230 |
| Cidadela | 1,4 → 3,5 | 9,8 → 12,3 | 2 → 2 % | 281 → 302 |
| Ruínas | 1,5 → 5,2 | 9,5 → 13,0 | 5 → 7 % | 357 → 350 |
| Vazio | 1,5 → 3,5 | 11,2 → 13,7 | 6 → 6 % | 399 → 404 |

O robô compara versões do jogo. Ele não diz se ficou divertido nem quão difícil é para uma pessoa. **ENM-2 continua aberto e ganhou evidência:** numa das sementes ele venceu o Vazio inteiro sem ser atingido.

## 5. Arquivos principais
Dicas: `src/data/lessons.ts`, `src/app/coach.ts`. Continuar: `src/save/openRun.ts`, `src/sim/run.ts`. Falhas: `src/app/faults.ts`, `src/ui/notice.ts`. Loja e mapa: `src/ui/offers.ts`, `src/ui/map.ts`. Câmera: `src/render/bossFraming.ts`. Projéteis: `src/render/bossShots.ts`. Controle: `src/input/padAim.ts`. Grupos: `src/data/biomes.ts`, `src/world/dungeon.ts`.

## 6. Testes e resultados
| Verificação | Resultado |
|---|---|
| Tipos | sem erros |
| Testes de regra | 1.467 passam; 9 são medições opcionais, puladas por padrão |
| Testes de desempenho | 12 de 12 |
| Sete roteiros do jogo no navegador, com o piloto automático em dois andares | 80 de 80 |
| Dicas · recuperação de falhas · avisos e créditos | 17 · 18 · 45, sem falhas |
| Crônicas · exploração da Floresta · versão de playtest | 32 · 23 · 24, sem falhas |
| Telas em duas configurações | 34, nenhuma com corte |
| Orçamento de desenho | dentro do limite em 6 cenas (Baixo e Médio) |
| Uso prolongado | 3 partidas, 21 andares, sem crescimento de memória |

Depois dessa bateria só mudou a largura do anel de aviso (KZS-091). Com a versão final repeti tipos, testes de regra, desempenho, orçamento de desenho e o roteiro de falhas.

## 7. O que falta
- **Limites do Continuar:** recomeça o andar, não a sala. Na versão de playtest, uma partida continuada entra como um segundo registro.
- **Boneco de treino no Lar (UX-1):** não fiz. No Lar não se lança magia, por decisão do projeto (D8).
- **Montagem de andar lenta (KZS-087):** fica para a Fase 3.
- **Testes automáticos no GitHub (2E):** não liguei, porque usam a cota do seu plano. Depende do seu sim.

## 8. Depende de pessoas ou de fora
Cinco iniciantes para saber se as dicas ensinam · um controle físico · placa de vídeo real · Windows · ouvido humano.

## 9. O que você pode fazer agora
Jogar do zero, sem ajuda: a Floresta e depois as Catacumbas. Dizer se as dicas atrapalham ou ajudam, e se as lutas em grupo ficaram boas, fáceis ou injustas.

## 10. Avaliação honesta
Notas revistas, provisórias, no `QUALITY_SCORECARD.md`. O item crítico está implementado, mas pelo critério da auditoria só fecha com cinco iniciantes. O maior ganho da fase são as lutas em grupo; o maior risco também, porque nenhuma pessoa as jogou.
