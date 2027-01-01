# Auditoria visual do combate

**Data:** 25/12/2026 · **Versão:** `9d6ad26` · **Etapa:** Fase 1 do pedido "Complete Combat Visual Overhaul".

**Como foi feita.** Leitura do código que desenha, anima e toca o combate, e 14 cenas encenadas no jogo real, congeladas
passo a passo (`node e2e/combat-tour.mjs`), com 8 imagens por cena. As imagens estão em `antes/`.

**O que ela não prova.** Tudo foi desenhado por software, sem placa de vídeo. Portanto, não há medida de quadros por
segundo. Os sons foram lidos no código, não ouvidos. Nenhum jogador participou. A imagem de referência citada no pedido
não chegou até esta conversa; o caso que ela descreve foi reproduzido (`antes/01-explosoes.jpg`, primeira linha).

## 1. O que existe

Motor: three.js 0.187 em WebGL 2, com shaders próprios. A simulação roda a 60 passos por segundo e avisa a
apresentação por eventos; a parte visual não decide dano, colisão nem tempo.

| Sistema | Onde | Situação |
|---|---|---|
| Golpe básico (Golpe da Trama) | `sim/player.ts`, `render/worldView.ts` | 9 pontos de luz em arco |
| 17 formas de magia, 10 elementos, 10 reações, 19 sinergias | `data/sigils.ts`, `data/elements.ts` | visual composto por dados, sem arte por combinação |
| Projéteis | `render/fx.ts` | esfera ou losango, halo e cauda em cone; 1.024 de uma vez |
| Rastros, impactos e resíduos | `render/spellVfx.ts`, `data/spellVfx.ts` | um movimento de partícula por elemento |
| Explosões | `FxView.shockwave` | disco + anel; igual para todos os elementos |
| Áreas, minas, lanças, correntes | `render/fx.ts`, `render/fxMaterials.ts` | shaders próprios |
| Partículas | `render/particles.ts` | uma só chamada de desenho, sem alocação; 2.500 a 8.000 conforme a qualidade |
| Avisos de ataque inimigo | `render/telegraphs.ts` | desenhados por cima de tudo; seguem a forma exata do dano |
| Heróis | `render/heroAnimator.ts` | 12 animações autorais por herói (lançar, golpear, ser atingido) |
| Inimigos e chefes | `render/entities.ts`, `render/procAnim.ts` | animação por cálculo, sobre o corpo inteiro |
| Morte | `EntityView.onKill` | tranco na direção do golpe, dissolução, faíscas |
| Câmera | `render/isoCamera.ts` | tremor e tranco direcional, com ajuste nas opções |
| Pausa de impacto | `World.requestHitStop` | crítico, reação, elite, chefe; no máximo uma a cada 0,25 s |
| Brilho e cor | `render/renderer.ts`, `render/finalPass.ts` | só acima de 1,0; teto por cor em `hdrFor` |
| Som | `audio/audio.ts`, `app/audioBinder.ts` | gerado por código, com limite de vozes |

## 2. Como cada efeito é desenhado

- **Explosão.** Um círculo de 32 lados, cheio, de uma cor só, somado à imagem por 0,12 s. Por cima, um anel com
  ruído que cresce por 0,32 s. Depois, até 24 pontos redondos.
- **Projétil.** Uma esfera branca de tanto brilho, um halo do dobro do tamanho e uma cauda. Velocidade, escala e
  altura constantes do início ao fim.
- **Lança.** Dois cilindros retos somados, que afinam e somem em 0,16 s.
- **Corrente elétrica.** Uma linha quebrada de 1 pixel, igual por 0,16 s.
- **Área.** Um círculo com veios em movimento, somado à imagem enquanto dura. Duas áreas no mesmo lugar somam o brilho.
- **Partícula.** Sempre o mesmo ponto redondo e macio, sempre somado. Não gira, não estica e não escurece nada.

## 3. Problemas visuais

| Nº | Gravidade | Problema | Prova |
|---|---|---|---|
| CV-1 | Alta | ~~A explosão do jogador parece perigo inimigo. O disco laranja do fogo é quase igual ao círculo de aviso do chefe~~ **Resolvido:** forma própria por elemento, diferente do aviso inimigo (`blastView.ts`) | `antes/02`, linha 4, 2ª imagem |
| CV-2 | Alta | ~~A explosão é um disco liso e perfeito, sem altura, sem núcleo e sem diferença entre centro e borda~~ **Resolvido:** núcleo, frente rasgada e coroa com altura (`tests/blast-view.test.ts`) | `antes/01`, todas as linhas |
| CV-3 | Alta | ~~Fogo, gelo, arcano e magia pura explodem com a mesma forma. Só a cor muda~~ **Resolvido:** uma matéria por elemento, nenhuma repetida (`tests/blast-view.test.ts`) | `shockwave` não recebe o elemento |
| CV-4 | Alta | ~~A área cobre os inimigos. Duas sobrepostas viram uma bolha opaca~~ **Resolvido:** a área é chão, sem somar brilho (`fieldView.ts`) | `antes/03`, linha 1 |
| CV-5 | Alta | ~~O projétil pesado é uma bola branca que esconde o alvo; o elemento some no brilho~~ **Resolvido:** o projétil tem o corpo do elemento (`boltView.ts`, `tests/bolt-view.test.ts`) | `antes/02`, linha 1 |
| CV-6 | Média | ~~O efeito passa por cima do muro e cai no abismo, onde o dano não chega~~ **Resolvido:** o efeito para onde o dano para (`tests/blast-view.test.ts`) | `antes/01`, linha 3 |
| CV-7 | Média | ~~O Golpe da Trama é uma fila de pontos, sem lâmina nem peso~~ **Resolvido:** cada arma desenha o próprio corte (`strikeView.ts`, `tests/swing.test.ts`) | `antes/03`, linha 3 |
| CV-8 | Média | ~~A lança é um tubo reto e uniforme~~ **Resolvido:** feixe com a trama do elemento (`strandView.ts`) | `antes/02`, linha 2 |
| CV-9 | Média | ~~As partículas são bolinhas: brasa, lasca, gota e folha têm a mesma forma~~ **Resolvido:** ponto, agulha, lasca e fumaça (`particles.ts`) | `particles.ts`, shader único |
| CV-10 | Média | ~~Nada escurece: não há fumaça, poeira, queimado nem gelo no chão. Tudo é luz somada~~ **Resolvido:** fumaça, poeira e marcas no chão (`blastVfx.ts`) | mistura aditiva em tudo |
| CV-11 | Média | ~~O anel de aviso do chefe brilha tanto que invade o corpo dele~~ **Resolvido** com os inimigos comuns: anel dos pés a 45 % da luz, luz própria do corpo com teto, e opacidade do aviso limitada a 1 | `antes/02`, linha 4 |
| CV-12 | Baixa | ~~A mina e o glifo giram em velocidade constante~~ **Resolvido:** a mina virou folha de campo; o glifo acelera com o pavio | `updateGlyphs` |

## 4. Problemas de animação

| Nº | Gravidade | Problema |
|---|---|---|
| CA-1 | Alta | ~~O inimigo não reage na direção do golpe. Ele achata na vertical e pisca branco, venha de onde vier; leve e pesado reagem igual~~ **Resolvido:** tomba para longe do golpe, conforme o peso (`struck.ts`) |
| CA-2 | Alta | ~~O cambaleio é invisível. A regra existe (interrompe o ataque por 0,55 s; chefes, 1,6 s), mas não tem pose, efeito nem som~~ **Resolvido:** pose, brilho e som próprios (`entities.ts`, `moments.ts`) |
| CA-3 | Média | **Não há preparação visível.** A magia sai no mesmo instante do botão, e isso deve continuar; mas a recarga entre um lançamento e outro também não mostra nada. **Tratado:** com o botão apertado, a próxima magia se junta na mão durante a recarga do Tear, na matéria do elemento, e o nó cresce até ela sair (`src/render/gathering.ts`, `tests/gathering.test.ts`). O tempo não mudou. Sem apertar, a recarga aparece só no fio sob os espaços do Tear |
| CA-4 | Média | ~~O clarão branco no corpo inteiro apaga o desenho do inimigo a cada golpe~~ **Resolvido:** o brilho tem a cor da magia e é mais fraco (`struck.ts`) |
| CA-5 | Média | ~~A morte é a mesma para todos os elementos: só muda a cor da borda~~ **Resolvido:** onze jeitos de se desfazer, veja "Mortes por elemento" em COMBAT_ART_DIRECTION.md |
| CA-6 | Baixa | ~~O chefe quase não reage a golpes~~ **Resolvido:** a trama se abre no lugar do golpe |

## 5. Problemas de som

| Nº | Gravidade | Problema |
|---|---|---|
| CS-1 | Alta | ~~Toda explosão toca o mesmo som, seja qual for o elemento~~ **Resolvido:** três camadas próprias por elemento (`blastSounds.ts`) |
| CS-2 | Média | ~~Não há camadas no tempo: nem preparação, nem cauda. A lança e o projétil não soam no caminho~~ **Resolvido:** preparação com o botão apertado e cauda em cada som (`blastSounds.ts`) |
| CS-3 | Média | ~~Cambaleio e golpe que erra são mudos~~ **Resolvido** na etapa de som da auditoria (`moments.ts`: `stagger`; o corte da arma soa mesmo sem acertar) |

## 6. Desempenho

- **Bom, e deve ficar assim:** nenhuma alocação por quadro, partículas em uma chamada, efeitos reaproveitados, shaders
  preparados antes da luta, orçamento de chamadas verificado por teste (195 na qualidade média).
- **Risco 1:** sobreposição de transparências. O disco cobre a área inteira da explosão somado ao anel, ao halo e às partículas.
- **Risco 2:** `take()` procura efeito livre do início da lista a cada uso; com muitas explosões, a lista cresce sem teto.
- **Sem medida:** quadros por segundo em computador real. Só o dono pode fornecer.

## 7. O que aproveitar

Os eventos da simulação; o sistema de dados por elemento; o tanque de partículas (acrescentar formas, não trocar); o corte
por muros que os avisos já usam (`shelteredReach`); as animações dos heróis; o tranco de câmera; os limites de vozes; o teto
de brilho; "Reduzir clarões"; o preparo de shaders.

## 8. O que reformular

A explosão inteira; as formas das partículas; o corpo dos projéteis; as áreas; a lança e a corrente; o Golpe da Trama; a
reação dos inimigos; o cambaleio; o som das explosões. **Nada disso muda dano, alcance, colisão ou tempo de recarga.**

## 9. Prioridades

| Ordem | O quê | Resolve |
|---|---|---|
| 1 | **Peça piloto: Runa Explosiva**, em magia pura e fogo, da preparação à fumaça, com som, partículas com forma e reação dos inimigos | CV-1, 2, 3, 6, 9, 10; CA-1, 2, 3, 4; CS-1, 2 |
| 2 | Explosão dos outros oito elementos | CV-3, CS-1 |
| 3 | Projéteis (Orbe Pesado primeiro) e áreas | CV-4, CV-5 |
| 4 | Lança, corrente e Golpe da Trama | CV-7, CV-8 |
| 5 | Mortes por elemento, sinais de chefe, brilho dos avisos | CA-5, CA-6, CV-11 |
| 6 | Ajuste fino, som em conjunto, testes do jogo inteiro | CS-3, CV-12 |

A ordem 2 em diante só começa depois que a peça piloto for aprovada.
