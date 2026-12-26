# Piloto de recompensas: baú da Floresta, espólios, coleta e destruição

**Status:** APROVADO PELO DONO em 2026-12-26; a expansão está em `EXPANSAO.md` · Fases 2 a 5 do pedido. Base: `LOOT_VISUAL_AUDIT.md`.

## 1. A ideia

Tudo em Kaizzescape é tecido, e o que se perdeu foi guardado por alguém. O baú da Floresta não é uma arca: é um **tronco oco que a floresta fechou de novo**, com raízes passadas por cima da tampa e uma
**gota de resina** no lugar da fechadura. Abrir é convencer a floresta a soltar.

## 2. O baú

Tempo entre apertar e o prêmio sair: **0,45 s**. Nada prende o jogador: ele pode andar enquanto o baú abre.

| Quando | O que acontece |
|---|---|
| antes | com o herói perto, a resina pulsa devagar e escapa uma fresta de luz da tampa |
| 0,00 s | o tronco leva um tranco; a resina acende |
| 0,14 s | a resina racha e salta; as raízes soltam a tampa |
| 0,20 s | a tampa afunda um pouco (preparo) |
| 0,24–0,50 s | abre com peso, passa do ponto e assenta |
| 0,45 s | a luz sai **na cor da raridade do que veio**, e o prêmio sobe |
| depois | fica aberto, vazio de luz, com a brasa se apagando |

O prêmio é dado na hora em que se aperta (nada se perde se o jogador sair); o que espera 0,45 s é a apresentação e as moedas.

## 3. O prêmio que sai

Sigilo, relíquia, catalisador e Echoes **aparecem**: sobem de dentro do baú, param um instante no alto e voam até o herói. A raridade muda quatro coisas, não só a cor: o tempo parado no alto, as lascas que giram
em volta, os raios atrás do objeto e o acorde. O mesmo voo vale para o que se pega em pedestal ou loja, sem a parada.

## 4. Os espólios no chão

| Tipo | Forma | Queda | No chão | Coleta |
|---|---|---|---|---|
| Ouro | moeda grossa com furo de agulha; quantia grande vira pilha | salta girando, quica duas vezes, tilinta | deitada, com um reflexo de vez em quando | sobe girando; faíscas douradas |
| Cura | o mesmo frasco de seiva da loja | cai de pé, um quique macio | paira baixo e balança | pétalas verdes sobem pelo herói |
| Mana | fuso de cristal com um fio em volta | leve: sobe e desce devagar | paira mais alto; o fio gira | o fio se enrola para dentro |
| Bênção | trança em anel com uma estrela | sobe e se abre | gira devagar | um anel fecha no herói |

Todos têm sombra no chão. Quando o herói chega perto e pode usar o item, ele se inclina na direção dele; quando não pode (vida ou mana cheia), fica mais apagado.

## 5. O ímã

Melhora o que existe, em `src/sim/pickups.ts`, com números em `PICKUPS` (`src/data/balance.ts`): o item assenta primeiro (meio segundo; o ouro 0,65 s, para se ver o quique), parte devagar, acelera e faz uma curva até o herói. Alcances iguais aos
de antes (2,8 m em luta, 14 m com a sala limpa). Só parte se não houver parede no caminho; se o herói se afastar em luta, solta o item. **Quantias, chances e regras de quem pode coletar não mudam.**

## 6. A destruição

Cada material quebra do seu jeito: madeira em lascas compridas, barro e metal em placas pesadas que mal quicam, cristal e estrela em estilhaços acesos, seda, papel e fio em tiras que caem devagar, seiva, tinta, cera e
esporos em gotas. O prêmio nasce na altura do objeto e cai entre os cacos.

## 7. Critérios de aceite

1. Mesmos prêmios, mesmas chances e mesmas quantias de antes para a mesma semente de espólio.
2. O prêmio entra na mochila no instante do toque; a apresentação sai 0,45 s depois; as moedas do baú também.
3. Todo prêmio de baú aparece na tela.
4. Um espólio não é puxado antes de assentar, acelera de forma contínua, não parte através de parede e sempre chega ao herói, mesmo correndo.
5. Item que não pode ser usado fica no chão.
6. A tampa passa do ponto e assenta aberta; a resina some; tudo termina em menos de 1 s.
7. No máximo um desenho a mais por tipo presente; dentro dos limites do Baixo e do Médio; nenhuma memória crescendo entre andares.
8. "Reduzir flashes" desliga o clarão da abertura; nenhum brilho pulsa acima de 3 vezes por segundo.

## 8. Resultado

Antes: `imagens/antes.jpg`. Depois: `imagens/depois.jpg` (baú e coleta), `imagens/depois-casos.jpg` (muitos itens, luta, baú secreto, catalisador) e `imagens/depois-objetos.jpg` (objetos das Catacumbas, Cidadela,
Ruínas e Vazio). Tudo filmado no jogo real com `e2e/loot-tour.mjs`, na câmera do jogo aproximada 1,8 vez.

| Problema | Situação |
|---|---|
| LT-01 a LT-07, LT-09 a LT-16 | resolvidos; o tamanho do baú (LT-10) só no da Floresta |
| LT-08 | resolvido só na Floresta; os outros biomas têm a nova abertura e a nova luz, com o modelo antigo |
| LT-17, LT-18 | abertos |

### O que o filme fez mudar

- O tronco, visto de frente, parecia uma caixa verde: foi girado para mostrar o corte e ganhou mais casca e menos musgo.
- A luz no chão de muitas moedas somava num borrão amarelo: ficou três vezes mais fraca.
- Mana e bênção estouravam de branco: ficaram com cor própria; a trança da bênção agora sempre se mostra de frente.
- O clarão da abertura lavava a tampa: ficou bem menor.
- O teste de memória achou sete formas presas a cada troca de andar; corrigido, e o teste passou.

### Os quinze casos do teste visual

| Caso | Visto no jogo |
|---|---|
| Baú comum, baú com prêmio raro, baú secreto, baú aberto | sim |
| Ouro, cura, mana, bênção no chão | sim |
| Relíquia, sigilo e catalisador saindo do baú | sim |
| Coleta de um item e de muitos (cerca de 50) | sim |
| Ímã com muitos itens | sim |
| Destruição nos cinco biomas com objetos | sim, um objeto de cada |
| Espólios durante uma luta | sim |
| Espólios em sala cheia de efeitos | **não**: só com dois inimigos |

### Verificações

Tipos; testes de unidade; bancada de desempenho 12/12; desenhos dentro do limite (102 de 195 no Médio e 84 de 180 no Baixo na cena mais pesada medida); as cenas de recompensa ficam entre 47 e 66 desenhos; memória estável em
18 andares; ver o registro em `docs/DEVELOPMENT_LOG.md`. **Não verificado:** FPS em placa de vídeo real, som ouvido por alguém, pessoas jogando, "Reduzir flashes" em filme (só em teste).

### Notas (0 a 10), sem pessoas jogando

| Área | Nota | Por quê |
|---|---|---|
| Baú: identidade | 7 | o da Floresta tem forma e trava próprias; os outros quatro ainda não |
| Baú: abertura | 8 | preparo, trava, peso e assentamento, em menos de 1 s |
| Baú: revelação | 7,5 | o prêmio aparece e a raridade muda luz, raios, lascas e tempo; falta ver a lendária num baú real |
| Espólios: formas | 7,5 | quatro silhuetas próprias; a mana ainda é pequena |
| Espólios: raridade | 7 | clara no baú; os pedestais ainda usam o cilindro |
| Queda | 8 | origem, quiques e assentamento diferentes por tipo |
| Coleta | 7,5 | aceleração contínua e efeito próprio; o som ninguém ouviu |
| Biomas | 6 | cacos por material nos cinco; baú só na Floresta |
| Desempenho | 7 | orçamento e memória medidos; FPS real não |

### Arquivos

Novos: `src/sim/pickups.ts`, `src/render/chest.ts`, `src/render/lootView.ts`, `tests/pickups.test.ts`, `tests/loot-view.test.ts`, `e2e/loot-tour.mjs`. Alterados: `src/sim/{rooms,world,types}.ts`, `src/data/{balance,artDirection}.ts`,
`src/render/{entities,fx,interactables,propView,worldView}.ts`, `src/audio/audio.ts`, `src/app/audioBinder.ts`, `src/ui/{hud.ts,styles.css}`. Todas as formas e todos os sons são gerados por código do projeto: nenhum arquivo externo.

## 9. Proposta para a Fase 6 (só depois da aprovação)

| Baú | O que é | Como abre |
|---|---|---|
| Catacumbas | ossuário de pedra molhada com fecho de bronze e cera | a laje **desliza** para o lado e cai |
| Cidadela | cofre blindado sobre patas, com brasão | quatro travas recuam em sequência e as portas da frente se abrem |
| Ruínas | cubo de anéis de runa, sem tampa | os anéis **giram**, alinham e as faces se afastam flutuando |
| Vazio | caixa dobrada em si mesma | **desdobra** para fora, por dentro dos próprios cantos |
| Sala secreta | versão remendada, amarrada pelo guardião, em cada bioma | a costura é cortada antes de abrir |

Depois: trocar o cilindro de luz dos pedestais (LT-17) pela mesma linguagem de raios e lascas.
