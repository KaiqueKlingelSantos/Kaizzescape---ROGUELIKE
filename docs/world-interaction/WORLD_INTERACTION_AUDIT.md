# Interação com o mundo: auditoria

**Fase:** 1 do pedido "World Interaction & Secret Discovery Overhaul". **Data:** 2026-12-26. Nenhum código de interação foi alterado antes deste documento.

**Como foi feita:** leitura do código; 400 andares gerados em cada um dos cinco mundos com sala secreta; imagens do jogo real, na câmera do jogo (`e2e/secret-tour.mjs`). **Não foi feito:** nenhuma pessoa jogou, ninguém ouviu os sons, nada foi medido em placa de vídeo real.

## 1. Resumo

1. **O segredo não é segredo.** Nos cinco mundos a parede secreta é um bloco liso, claro e colorido, visível do outro lado da sala (`imagens/antes-paredes.jpg`). Os documentos falam em "parede rachada", mas **não há rachadura nenhuma**: a peça é a parede comum com um material antigo, sem o musgo, a sujeira e a luz das vizinhas.
2. **A abertura é instantânea.** Num passo os três blocos somem, com um estouro de partículas igual em todos os mundos.
3. **Durante a luta a parede não responde.** Um golpe nela não faz nada e nada avisa. O jogador conclui que ela é comum.
4. **Toda sala secreta se joga igual:** baú no centro e duas relíquias amaldiçoadas ao lado. As exceções são as Gêmeas de Cera e Seu Eco. O cenário já varia: cada mundo tem um marco só dela (nascente, poço de ossos, masmorra, jaula do tecelão, duas cadeiras; `src/data/surfaces.ts`).
5. **O mundo quase não reage à magia.** Os objetos quebráveis e o portão de raízes respondem a elementos. Paredes, água, espinhos, cristais e velas, não.
6. **Não há mecanismos** (alavancas, placas, runas). Existem só como intenção nos documentos.
7. **Há uma boa base para reaproveitar:** eventos com preço e consequência em dados, portão com alternativa sem elemento, objetos com 15 tipos, Crônicas que já notam segredos.

## 2. Os vinte sistemas

Estados: **OK** implementado e funcionando · **MELHORAR** implementado, precisa melhorar · **PARCIAL** · **SÓ NO PAPEL** documentado, não implementado · **NÃO EXISTE** · **BLOQUEADO** · **VER** exige validação visual.

| # | Sistema | Estado | Prioridade |
|---|---|---|---|
| 1 | Paredes e passagens secretas | MELHORAR | **P0** |
| 2 | Geração da sala secreta | MELHORAR | **P1** |
| 3 | Portas (normais, trancadas, especiais) | OK; porta especial PARCIAL | P2 |
| 4 | Objetos destrutíveis | OK | P2 |
| 5 | Objetos ativáveis | PARCIAL | **P1** |
| 6 | Baús e recompensas | OK, aguardando o dono | – |
| 7 | Altares e santuários | MELHORAR | P2 |
| 8 | Eventos narrativos | PARCIAL (eventos com prêmio só na Floresta). **Descobertas narrativas nos cinco mundos na Fase 7, aguardam validação** (`NARRATIVE_DISCOVERIES.md`) | P2 |
| 9 | Lojas e mercadora | OK | P3 |
| 10 | Tear de Fusão | OK | – |
| 11 | Nós de caminho | OK | – |
| 12 | Estações do Lar | OK | – |
| 13 | Portais e transições | OK | – |
| 14 | Armadilhas do ambiente | OK; reação à magia NÃO EXISTE | **P1** |
| 15 | Mecanismos que abrem caminho | SÓ NO PAPEL (exceto o portão) | **P1** |
| 16 | Interação com magias e elementos | PARCIAL | **P1** |
| 17 | Colisão e física | OK | – |
| 18 | Animações e efeitos das interações | MELHORAR | **P0** (com o 1) |
| 19 | Sons das interações | MELHORAR; escuta humana pendente | P1 |
| 20 | Avisos e resposta da interface | OK; estados inválidos PARCIAL | P2 |

### 1. Paredes e passagens secretas — MELHORAR
- **Onde:** `Tile.SecretWall` (`src/world/tilemap.ts`), `carveCorridor` (`src/world/dungeon.ts`), `tryRevealSecret` e `revealAt` (`src/sim/rooms.ts`), `refreshDynamic` (`src/render/level.ts`), evento `secretRevealed`.
- **Como funciona:** o corredor até a sala secreta começa numa parede de três blocos. Qualquer magia, explosão, raio ou golpe do herói que a toque abre tudo de uma vez. Tiro de inimigo não abre. Uma sala lacrada recusa.
- **Bom:** uma regra só e fácil de entender; nenhuma magia específica é exigida; nunca abre fuga de uma luta; avisa os inimigos para recalcularem o caminho.
- **Ruim:** WI-01 a WI-05 e WI-13 (§3).
- **Melhorar:** a parede usa as mesmas peças e o mesmo material das vizinhas, com pistas próprias de cada mundo; abertura em etapas; resposta durante a luta.
- **Risco:** a passagem abrir na imagem e não na regra, ou o contrário. O bot e os testes contam com abertura no mesmo passo.

### 2. Geração da sala secreta — MELHORAR
- **Onde:** `buildGraph`, `roomSize`, `populate`, `validateFloor` (`src/world/dungeon.ts`); `placeSecretReward` (`src/sim/rooms.ts`).
- **Medido:** **78,8 % dos andares** têm uma sala secreta (315 de 400), sempre ligada a uma sala de luta do caminho principal. O corredor tem 17 blocos em média (11,5 nas Catacumbas). A parede fica ao norte em 26 %, oeste em 31 %, sul em 22 % e leste em 22 %.
- **Bom:** o validador garante que a sala está escondida, é alcançável e nunca fica no caminho obrigatório.
- **Ruim:** WI-06 e WI-07.
- **Melhorar:** temas de sala, um por vez, sem mudar o que o baú sorteia.
- **Risco:** mudar os sorteios da geração mudaria todos os andares. Todo tema novo usa um sorteio à parte.

### 3. Portas — OK
- **Onde:** `setDoors` (`src/sim/rooms.ts`), portas por mundo em `src/render/kits/`, `Tile.Gate` (`src/world/explore.ts`).
- **Bom:** fecham na luta e abrem ao limpar; o portão de raízes tem preço e queda animada.
- **Ruim:** porta normal troca de estado num quadro só (WI-08). O portão só existe na Floresta, com a exploração ligada (`VITE_EXPLORE`), que ainda espera o dono jogar.
- **Risco:** a porta fecha com inimigos na sala; a animação não pode sugerir que ainda há passagem.

### 4. Objetos destrutíveis — OK
- **Onde:** `src/data/props.ts` (15 objetos), `src/sim/props.ts`, `src/render/propView.ts`.
- **Bom:** um comum, um de cura e um perigoso por mundo; resistências por elemento; recompensa sorteada na geração e paga uma vez; nunca bloqueiam passagem; destroços próprios. Os perigosos já são interação de ambiente com luta: sino empurra, prisma divide a magia, nó puxa.
- **Ruim:** a resistência por elemento não tem resposta visível (WI-09).
- **Risco:** mais objetos custam desenhos por quadro (limites: Low 180, Medium 195).

### 5. Objetos ativáveis — PARCIAL
- **Onde:** `Interactable` (`src/sim/types.ts`) e `interact` (`src/sim/rooms.ts`), doze tipos.
- **Bom:** um só caminho de uso, com proteção contra uso duplo (`used`).
- **Ruim:** nenhum objeto se ativa por posição, golpe ou ordem; todos abrem uma tela ou entregam um item.
- **Melhorar:** mecanismos como dados, sobre o que já existe, sem um segundo sistema.

### 6. Baús e recompensas — OK, aguardando o dono
Ver `docs/loot-overhaul/EXPANSAO.md`. Seis baús, um por mundo mais o da sala secreta. LT-18 continua aberto e depende de autorização.

### 7. Altares e santuários — MELHORAR
- **Onde:** `event.shrine` (`src/data/events.ts`), `acceptShrine` (`src/sim/rooms.ts`).
- **Bom:** preço mostrado antes; fecha quando a vida não cobre o preço.
- **Ruim:** é o mesmo altar em cinco mundos e o herói paga sem que o lugar responda (WI-10).

### 8. Eventos narrativos — PARCIAL
- **Onde:** `src/data/events.ts`, `src/sim/explore.ts`, `src/render/eventPlaces.ts`.
- **Bom:** custos e efeitos numa lista só, lida pela regra, pela tela, pelo bot e pelos testes. É a melhor base para tudo o que vier.
- **Ruim:** três eventos próprios, só na Floresta e só com a exploração ligada. Quatro mundos têm só o altar.

### 9 a 13. Loja, Tear de Fusão, nós de caminho, estações do Lar, portais — OK
- **Onde:** `buy`, `fuse`, `choosePath`, `interact` (`src/sim/rooms.ts`); `src/world/hub.ts`; `src/render/hearthView.ts`.
- **Bom:** recusas com motivo e som; proteção contra uso duplo; o Lar já tem portais e estações próprios.
- **Ruim:** nada grave. Não mexer nesta frente.

### 14. Armadilhas do ambiente — OK, sem reação à magia
- **Onde:** `Tile.Hazard`, `src/sim/arena.ts`, visual por mundo.
- **Bom:** espinhos, Água Negra, sangue, glifo e fenda são diferentes entre si. Só o herói se fere neles; os inimigos passam por cima.
- **Ruim:** fogo sobre espinhos e gelo sobre água não fazem nada (WI-11).
- **Risco:** alto. Remover perigo muda a dificuldade; usar como trunfo pode virar obrigação. Precisa de medição antes.

### 15. Mecanismos que abrem caminho — SÓ NO PAPEL
`docs/biome-exploration/CONTENT_MATRIX.md` §1 prevê um por mundo (sinos na ordem ouvida, segurar o posto, glifos em ordem). Só o portão de raízes existe.

### 16. Interação com magias e elementos — PARCIAL
- **Onde:** `resist` dos objetos, opção `needsElement: 'fire'` do portão, rajadas que refletem em cristais (`src/sim/arena.ts`).
- **Bom:** o portão já segue a regra do pedido: fogo é um atalho, e o sangue é a alternativa.
- **Ruim:** só dois lugares do jogo.
- **Elementos reais:** fogo, gelo, raio, veneno, arcano, sombra, luz, gravidade, sangue, natureza.

### 17. Colisão e física — OK
`src/sim/motion.ts`, `flowField.ts`. Grade de blocos de 1 m, sem motor de física. Destroços são só imagem. Nada a mudar.

### 18 e 19. Animações, efeitos e sons — MELHORAR
- **Efeito do segredo:** 40 partículas ciano e um tremor de câmera, iguais em quatro mundos (`src/render/worldView.ts`).
- **Som do segredo:** cinco notas ascendentes, as mesmas do baú de outrora; **não há som de pedra, de rachadura ou de queda**.
- O portão de raízes é o modelo a seguir: animação, partículas e som próprios.

### 20. Avisos e resposta da interface — OK
- **Onde:** `updateInteraction` (`src/sim/rooms.ts`), aviso em `src/ui/hud.ts`.
- **Bom:** escolhe o mais próximo; mostra a tecla ou o botão certo para teclado e controle; mostra o preço; marca o que não se pode pagar.
- **Ruim:** com dois objetos muito próximos o aviso pode alternar a cada passo (WI-12).

## 3. Defeitos

Resolvidos na Fase 2, aguardando validação: WI-01 a WI-06 e WI-13. Resolvidos na Fase 3, aguardando validação: WI-09 e WI-11 (`MAGICAL_INTERACTIONS.md`). Resolvido na Fase 4, aguardando validação: WI-12 (`ENVIRONMENTAL_MECHANISMS.md`). Resolvidos na Fase 5, aguardando validação: WI-07 e WI-10 (`BIOME_INTERACTIONS.md`). A tabela descreve o jogo como estava na auditoria.

| Id | O quê | Evidência | Gravidade |
|---|---|---|---|
| WI-01 | Parede secreta lisa e clara, reconhecível de longe | Imagens dos cinco mundos | Alta |
| WI-02 | Não há rachadura nem pista, embora os documentos digam que há | `refreshDynamic` usa a parede comum | Alta |
| WI-03 | Ao sul e a leste as paredes vizinhas são baixas e a secreta é alta: parece um muro novo | Imagem da Floresta, sul; 43 % dos casos | Alta |
| WI-04 | Some num quadro, sem rachar nem cair | `revealAt` e `refreshDynamic` | Alta |
| WI-05 | Golpe durante a luta não tem resposta | `revealAt` devolve `false` | Média |
| WI-06 | Todas as salas secretas têm a mesma composição jogável, embora o marco mude por mundo | `placeSecretReward` | Média |
| WI-07 | O corredor secreto é um corredor comum | Geração | Baixa |
| WI-08 | Porta de luta troca de estado num quadro. **Resolvido na Fase 6, aguarda validação** (`REACTIVE_ENVIRONMENT.md`) | `setDoors` | Baixa |
| WI-09 | Resistência de objeto a elemento sem resposta visível | `damageProp` | Baixa |
| WI-10 | Altar igual em todos os mundos | `event.shrine` | Média |
| WI-11 | Perigos do chão ignoram a magia | `src/sim/arena.ts` | Média |
| WI-13 | O corredor e a sala escondidos **já aparecem desenhados** atrás da parede desde o começo, com o baú | Imagens da Floresta, leste e sul; `LevelView` desenha o andar inteiro | Alta |
| WI-12 | Aviso pode alternar entre dois objetos vizinhos | `updateInteraction`, sem margem | Baixa |

## 4. Dependências, eventos e gravação

- **Eventos já existentes:** `secretRevealed`, `doorsChanged`, `gateOpened`, `eventResolved`, `interact`, `interactPrompt`, `propHit/Fuse/Break/Toll`, `chestOpen`, `loot`.
- **Quem ouve `secretRevealed`:** imagem, som, aviso na tela, registro da partida (conquista "Hidden Seam" e Crônicas) e o bot. Mudar o momento dele afeta os cinco.
- **Gravação:** versão 5. `chronicles.secrets` guarda o **mundo** em que se achou uma sala secreta. Nada do andar é gravado no meio da partida, portanto uma parede aberta não precisa ser salva. A Fase 2 **não muda o formato**.
- **Sorteios:** cada etapa da geração tem o seu. Conteúdo novo usa sorteio novo, para que os andares atuais continuem iguais.

## 5. Conflitos e o que não duplicar

- `docs/biome-exploration/` já desenha salas exclusivas, mecanismos e segredos por mundo. As fases 4, 5 e 7 constroem **aquele** conteúdo.
- `docs/world/LEVEL_DESIGN.md` §"Secret-wall hint" já pede uma corrente de ar com partículas, um fio e um assobio a menos de 4 m. A Fase 2 cumpre isso.
- Pistas narrativas vão para as Crônicas, sem códice paralelo.
- A opção "Uma lâmpada para a estrada" marca a parede no mapa. Continua valendo.

## 6. Riscos

| Risco | Como evitar |
|---|---|
| Esconder tanto que ninguém ache | Três pistas somadas: forma, movimento e som de perto; medir com pessoas |
| Passagem aberta na imagem e fechada na regra | A regra abre no mesmo passo de hoje; a imagem só mostra a queda |
| Pedra caindo parecer perigo | Sem marca no chão e sem dano; queda curta, para os lados |
| Passar do limite de desenhos | Peças em lote; o limite do Medium é conferido a cada fase |
| Mudar a economia sem querer | O que o baú sorteia e as relíquias amaldiçoadas não mudam |

> **Atualização de 29/12/2026:** as oito fases foram implementadas. Resultado, notas e o que falta em `IMPLEMENTATION_REPORT.md`.

## 7. Ordem de trabalho

1. **Fase 2, agora:** WI-01 a WI-05 e WI-13 nos cinco mundos, com a Floresta como primeira peça (`SECRET_DISCOVERY_DESIGN.md`). Depois, temas de sala secreta (WI-06).
2. **Fase 3:** poucas respostas a elementos, sempre com alternativa. WI-11 só com medição.
3. **Fase 4:** mecanismos como dados, primeiro um que abre um segredo sem exigir elemento.
4. **Fases 5 a 8:** na ordem do pedido, sobre o conteúdo já desenhado em `docs/biome-exploration/`.
