# Auditoria visual e técnica: baús, espólios e coleta

Data: 26/12/2026. Feita lendo o código e filmando o jogo real (`e2e/loot-tour.mjs`, Floresta, qualidade Média, um quadro a cada 0,1 s). Imagem do estado inicial: `imagens/antes.jpg`.

## 1. Sistemas que já existem

| Sistema | Onde | Situação |
|---|---|---|
| Baú (abrir, sortear, pagar) | `src/sim/rooms.ts` (`openChest`), `src/data/balance.ts` (`CHEST_REWARDS`) | funciona; um modelo só |
| Salas de tesouro e secretas | `src/world/dungeon.ts`, `rooms.ts` | funcionam; o baú secreto é igual ao comum |
| Espólios no chão | `world.ts` (`dropGold`, `dropPickup`), `rooms.ts` (`updatePickups`) | quatro tipos: ouro, cura, mana e bênção |
| Desenho dos espólios | `src/render/fx.ts` (`updatePickups`) | formas básicas |
| Ímã | `updatePickups`: 2,8 m em luta, 14 m com a sala limpa | existe; arranca na velocidade máxima |
| Objetos quebráveis | `src/sim/props.ts`, `src/render/propView.ts` | 15 modelos próprios, três por bioma |
| Pedestais, loja, altar, Tear | `src/render/interactables.ts`, `entities.ts` (`animateProp`) | modelos esculpidos, com raridade por altura de luz |
| Sons | `src/audio/audio.ts` (`pickup`, `loot`, `prop`) | sintetizados no próprio código; nenhum arquivo externo |
| Interface | `src/ui/hud.ts` | ouro na tela; textos para cada prêmio |

**Categorias que o jogo tem de verdade.** Baús: sala de tesouro e sala secreta (inclusive a guardada por chefe secreto). **Não existe** baú de chefe comum nem "baú raro": o que é raro é o conteúdo. No chão:
ouro, cura, mana e bênção. Sigilos e relíquias ficam em pedestais ou saem do baú; catalisadores e Echoes só saem de baús e eventos. Nada disso foi inventado aqui.

## 2. Como cada prêmio nasce, aparece e é coletado

| Prêmio | Nasce | Como aparecia | Coleta |
|---|---|---|---|
| Ouro | sala limpa, elites, objetos, baú | cilindro amarelo girando em pé | ímã; +1 som e cinco pontos de luz |
| Cura | sala, inimigos, objetos | bola verde | só com vida faltando |
| Mana | objetos | losango azul | só com mana faltando |
| Bênção | objetos | argola lilás | sempre |
| Sigilo ou relíquia do baú | baú | **não aparecia** | entrava direto na mochila, com um texto |
| Catalisador, Echoes | baú, eventos | **não apareciam** | direto, com um texto |
| Sigilo ou relíquia em pedestal | recompensa de sala, loja | tablete ou joia flutuando | some do pedestal na hora |

## 3. Problemas, por prioridade

| Nº | Problema | Prioridade | Efeito no jogador |
|---|---|---|---|
| LT-01 | O prêmio do baú nunca é mostrado: só um texto diz o que veio | P0 | o melhor momento do baú não existe |
| LT-02 | As moedas são sugadas em cerca de 0,2 s: não há queda, quique nem espalhar | P0 | quebrar um objeto parece não dar nada |
| LT-03 | Os espólios nascem já flutuando, sem peso, gravidade ou origem | P0 | parecem ícones, não objetos |
| LT-04 | Cura, mana e bênção são bola, losango e argola lisos e estourados de luz | P1 | não se reconhece o que é; a bola de cura é diferente do frasco de cura da loja |
| LT-05 | A tampa abre em velocidade constante, em 0,33 s; a trava não se mexe | P1 | abrir não tem preparo nem impacto |
| LT-06 | A luz do baú é um cilindro creme atravessando a tampa | P1 | parece defeito |
| LT-07 | O ímã arranca na velocidade máxima e muda de direção de um quadro para o outro | P1 | coleta sem sensação de atração |
| LT-08 | O mesmo baú nos cinco biomas e na sala secreta | P1 | não desperta curiosidade |
| LT-09 | A mesma dança (subir, descer, girar) para os quatro espólios | P1 | nada se distingue por movimento |
| LT-10 | O baú é pequeno e quase preto na câmera do jogo | P1 | some na sala |
| LT-11 | Espólio sem sombra: não se sabe em que ponto do chão ele está | P2 | leitura ruim em luta |
| LT-12 | O ímã puxa através de paredes e fica raspando nelas | P2 | movimento estranho |
| LT-13 | Os cacos de todo objeto são o mesmo tetraedro, do mesmo peso | P2 | madeira, vidro e seda quebram igual |
| LT-14 | O ouro ganho não aparece como quantidade, só muda o número no canto | P2 | não se percebe quanto valeu |
| LT-15 | Nenhum som de queda, trava ou tampa | P2 | abrir e derrubar são mudos |
| LT-16 | Cura e mana que não podem ser usadas têm a mesma aparência das que podem | P3 | parece que a coleta falhou |
| LT-17 | Relíquias e sigilos em pedestal ainda mostram um cilindro de luz com anéis | P2 | mesmo defeito do LT-06; **resolvido na expansão** (`EXPANSAO.md`) |
| LT-18 | O baú secreto pede um sigilo raro, mas num perfil novo não há sigilo raro liberado e a regra cai para **qualquer** um, até comum | P2 | segredo paga pouco; é regra de sorteio, só muda com autorização |

## 4. Limites técnicos

- Desenhos por quadro: 180 no Baixo e 195 no Médio. Os espólios têm de continuar em lotes (um desenho por tipo).
- A simulação é plana: a altura do espólio só existe no desenho. A regra (lugar, ímã, coleta) continua na simulação, para a mesma semente dar a mesma partida.
- Luzes dinâmicas: há quatro reaproveitáveis. Nenhuma luz por item.
- Aqui não há placa de vídeo nem alto-falante: FPS real e som precisam do computador e do ouvido do dono.

## 5. O que se propõe

A especificação do piloto está em `PILOTO.md`. A expansão para os outros baús e biomas só começa depois da aprovação do dono, como pedido na Fase 6.
