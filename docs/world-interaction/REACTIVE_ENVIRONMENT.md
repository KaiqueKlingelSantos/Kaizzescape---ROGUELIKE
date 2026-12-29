# Ambiente reativo

**Status:** IMPLEMENTADA, AGUARDANDO VALIDAÇÃO (Fase 6 do pedido "World Interaction & Secret Discovery Overhaul"). Base: §8 e §9 do pedido e WI-08 da auditoria.

## 1. O que o pedido sugere e o que já existe

| Sugestão (§8 e §9) | No jogo hoje | Decisão |
|---|---|---|
| Uma explosão derruba uma estrutura | 15 objetos quebráveis, com destroços | Já existe |
| Um objeto fere inimigos próximos | Cápsula, sino, barril, prisma e nó (um por mundo) | Já existe |
| Um raio energiza um dispositivo | O prisma guarda o elemento do golpe e o solta em raios | Já existe |
| Inimigos destroem obstáculos | Todo golpe que acerta, dos dois lados, quebra objetos (`src/sim/props.ts`) | Já existe |
| Chefes alteram a arena | Raízes, água, cera, labirinto de sangue, estantes, fendas, mantos | Já existe |
| **A sala reage à luta** | Antes desta fase, a porta aparecia e sumia num quadro (WI-08), e o capim, os ossos e as folhas do chão não se mexiam nem com uma explosão | **Feito nesta fase** |
| Objetos que bloqueiam projéteis, blocos empurrados, plataformas móveis, estruturas que mudam a rota | Não existe | **Não fazer.** Criam colisão nova na sala de luta. O pedido proíbe colisões excessivas e passagem bloqueada, e o flow field dos inimigos teria de ser refeito a cada empurrão |
| Armadilha usada contra inimigos | O chão perigoso só fere o herói | **Não fazer sem autorização.** Muda o balanceamento |
| Inimigos que ativam mecanismos ou protegem altares | Mecanismos dormem durante a luta (Fase 4) | Não fazer: contraria a regra já validada em teste de que a sala nunca pede duas coisas ao mesmo tempo |

## 2. As portas de luta (WI-08)

A passagem fecha no mesmo instante de antes: a regra não muda. O desenho agora leva 0,24 s para fechar e 0,56 s para abrir.

| Mundo | Como fecha | Como abre |
|---|---|---|
| Floresta | O espinheiro cresce do chão e passa um pouco do ponto | Murcha de volta |
| Catacumbas | As costelas sobem, tortas, e se endireitam | Afundam |
| Cidadela | A grade cai e treme | Desce para dentro do piso |
| Ruínas | O mostrador se desdobra a partir da parede | Dobra de volta |
| Vazio | Os dentes se fecham a partir do nada, no meio | Abrem e somem |
| Prisão | Os juncos de ferro sobem um depois do outro | Afundam |

**Por que fechar é tão rápido:** a colisão já está lá. Um desenho lento sugeriria uma passagem que não existe. Na abertura é o contrário: a passagem já está livre, e a porta sai do caminho sem segurar ninguém.

## 3. O que está solto no chão

| Mundo | O que é | Como reage |
|---|---|---|
| Floresta | Capim | Deita para longe da explosão e volta; abre passagem para o herói |
| Catacumbas | Ossos | Chacoalham e quicam baixo |
| Cidadela | Virotes | Saltam pouco, pesados |
| Ruínas | Folhas de livro | Sobem, viram no ar e descem devagar |
| Vazio | Lascas | Sobem, ficam um instante no ar e caem |
| Prisão | Restos de linha | Saltam leves |

- **Quem provoca:** explosões dos dois lados com 1 m ou mais, a esquiva do herói, objeto que quebra e a pancada de uma investida.
- **Parede:** uma explosão que alcança uma parede solta pó e lascas da cor daquele mundo, em no máximo seis pontos.
- **A onda viaja:** o que está perto reage antes.
- **Tudo volta ao lugar.** Nada disso tem colisão, dano ou sorteio da jornada.
- **Leitura:** são as mesmas peças pequenas que já estavam no chão, sem brilho novo. Os avisos de ataque continuam por cima.

## 4. Critérios de aceite

1. Porta fechada por inteiro idêntica à de antes; no começo e no fim do movimento nada fica à vista na passagem.
2. A colisão muda no mesmo passo de antes. Nenhum teste de sala muda.
3. Abrir a parede secreta ou acalmar o chão não mexe nas portas.
4. Cada mundo tem movimento e som de porta próprios.
5. Sem explosão por perto, a decoração fica parada como antes (o capim segue o vento).
6. No máximo oito ondas ao mesmo tempo; sem alocar memória por quadro; nenhum desenho a mais.
7. Filmado nos cinco mundos.

## 5. Como foi feito

- **Portas:** dados em `src/data/doors.ts`, movimento em `src/render/doors.ts`, desenho em `level.ts` (`standDoors`, `moveDoors`), som em `audio.doors(fechando, voz)`. O pó sai de `worldView.ts` (`crumble`).
- **Chão solto e paredes:** `src/render/gusts.ts`. O movimento é calculado na placa de vídeo, no mesmo desenho que já existia.
- **Filme:** `e2e/reactive-tour.mjs` (`--only door,gust,fight`, `--wall`, `--bare`).

## 6. O que vi nas imagens

![Portas fechando e abrindo](imagens/portas.jpg)

![O chão e as paredes respondem](imagens/chao-solto.jpg)

- As seis portas fecham e abrem de seis jeitos diferentes, contando a da Prisão. Fechadas, são as mesmas de antes.
- O capim deita e volta, as folhas viram no ar e as lascas do Vazio sobem.
- **A resposta do chão é discreta.** Quase tudo que está solto fica no pé das paredes, porque o centro da sala é mantido limpo para a luta. Durante a explosão, o desenho da magia cobre parte do movimento.
- Ossos e virotes quase não chamam atenção: são poucos e pequenos.

## 7. Não verificado

- **Som:** ninguém ouviu as seis portas.
- **Pessoas:** ninguém jogou. Falta saber se 0,24 s para fechar parece rápido e claro.
- **Placa de vídeo real e taxa de quadros:** não medidas.

Filmados na Fase 8: a luta cheia (`VISUAL_AUDIO_DIRECTION.md`, §2) e os restos de linha da Prisão, que se mexem, mas tão pouco que quase não se notam.
