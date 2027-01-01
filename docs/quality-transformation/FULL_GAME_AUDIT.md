# KAIZZESCAPE — Auditoria completa do jogo (Fase 1)

Data: 25/12/2026. Versão auditada: `512a797`. **Nenhum arquivo do jogo foi alterado nesta fase.** Só roteiros de verificação mudaram: um novo (`e2e/quality-tour.mjs`) e um consertado (`e2e/uimatrix.mjs`).

## 1. A pergunta

> Se um jogador comprasse o Kaizzescape hoje, sentiria que é um produto profissional, completo e que valeu o dinheiro?

**Ainda não.** A base é forte: mundos bonitos, chefes com ideias próprias, um sistema de magias profundo, textos muito bons e um código confiável. O que falta está entre essas partes. O jogo não se apresenta a quem chega, as lutas esvaziam depois do primeiro mundo, a trilha é um laço curto, o melhor da exploração está desligado, e há pouco a buscar depois de vencer. Além disso, ninguém de fora jogou e nenhum aparelho real foi medido.

Problemas: **1 crítico, 27 altos, 30 médios, 4 baixos.** Notas em `QUALITY_SCORECARD.md`; ordem de trabalho em `MASTER_ROADMAP.md`.

## 2. Como foi feita

| Método | O que cobriu |
|---|---|
| Jogo real no navegador, build de produção | 6 biomas, salas de todo tipo não secreto em Alto (uma semente), lutas com o HUD, os 6 chefes principais nas 3 fases: `visual-review/antes/` |
| Telas | 17 telas em 4 configurações (1280×800, 1920×1080 em português, 2560×1080, 1280×800 em português com interface a 150 %): 68 verificações de texto cortado, sobreposição e tamanho, nenhuma falha |
| Código | Três revisões separadas (combate; mundo, progressão e história; engenharia, som e desempenho) e releitura, por mim, das provas dos achados mais graves |
| Medições | 400 andares gerados por bioma; carreira completa de um robô; dano, ondas e Tears simulados; memória; montagem de andar; duas abas |

As revisões foram feitas por três subagentes reais, em paralelo, cada um com um papel do estúdio (direção de jogo; níveis, história e interface; engenharia, som e desempenho). Direção de arte e a consolidação foram feitas em seguência por mim.

**Robô não é jogador.** Tempos e vitórias de robô servem para comparar partes do jogo, não para dizer se é difícil ou divertido.

**Não verificado, e por isso sem afirmação:** quadros por segundo, placa de vídeo real, Windows, Steam Deck, controle físico, celular, som ouvido por pessoa, diversão, clareza para iniciantes, leitor de tela. As duas lutas secretas foram verificadas por código e simulação, não capturadas de novo.

**Escala:** CRÍTICO impede uma experiência profissional; ALTO prejudica muito a qualidade; MÉDIO é melhoria importante; BAIXO é acabamento.

## 3. O que está implementado, incompleto e fraco

| Estado | Itens |
|---|---|
| Implementado e verificado | 6 mundos e o Lar, 6 heróis, 24 inimigos, 8 chefes, 64 sigilos, 42 relíquias, 19 sinergias, 10 reações, 18 caminhos, forja, mercadora, códice de 12 capítulos, save com cópia, português e inglês, programa de computador (testado em Linux) |
| Pronto e desligado | Bifurcações, portões e três eventos da Floresta: esperam você jogar |
| Incompleto | Ensino dos controles, continuar partida, som do Lar, ambiente sonoro, formas de sala de três mundos, eventos fora da Floresta, objetivos após a vitória, conquistas de metade dos chefes |
| Visualmente abaixo do resto | Telas do Lar, Garrow e Sel, centro das salas, projéteis inimigos |
| Mecanicamente fraco | Ondas de um inimigo, elites, relíquias, evento único |
| Redundante | Três pares de sigilos, código antigo em `level.ts` |
| Atrapalha o jogador | Loja às cegas, mapa sem sinais, chefe atrás da barra, magias no controle, avanço para dentro da fenda, apagar progresso levando as proteções |
| Precisa ser refeito | Só a trilha (o sistema de camadas fica) e a tabela de encontros dos biomas 2 a 5. Nenhum outro sistema precisa ser reescrito |

## 4. Os dez que mais mudam a experiência

1. **UX-1** ensinar a jogar. 2. **ENM-1** lutas com grupos de verdade. 3. **AUD-1/3** trilha e ambiente por mundo. 4. **EXP-1/2** caminhos e mapas próprios. 5. **UX-2** continuar a partida. 6. **PRG-2** objetivos depois da vitória. 7. **BOS-1/2** ver o chefe e os ataques dele. 8. **NAR-2** personagens que falam durante o jogo. 9. **BLD-1** relíquias que mudam ações. 10. **PRF-1** medir em aparelho real.

## 5. Todos os problemas

| Nº | Gravidade | Problema |
|---|---|---|
| UX-1 | CRÍTICO | O jogo nunca ensina a jogar |
| UX-2 | ALTO | Partida interrompida não continua |
| UX-3 | ALTO | A loja vende às cegas |
| UX-4 | ALTO | "Apagar progresso" apaga também as proteções |
| CMB-1 | ALTO | O avanço pode prender o herói dentro da fenda |
| CMB-2 | ALTO | No controle, magias de chão caem sempre a 8 m |
| ENM-1 | ALTO | Depois da Floresta, metade das ondas tem um inimigo só |
| ENM-2 | ALTO | A pressão não sobe ao longo do jogo |
| BOS-1 | ALTO | O chefe some atrás da própria barra de vida |
| BOS-2 | ALTO | Todo projétil inimigo é uma bola rosa chapada |
| BLD-1 | ALTO | As 42 relíquias só mudam números |
| EXP-1 | ALTO | O andar é um corredor de lutas com becos sem saída |
| EXP-2 | ALTO | Três mundos têm o mesmo mapa |
| EXP-3 | ALTO | O mapa esconde o que há nas portas |
| NAR-1 | ALTO | Duas páginas do códice nunca abrem |
| NAR-2 | ALTO | A história mora no livro, não no jogo |
| PRG-1 | ALTO | O progresso acaba cedo |
| PRG-2 | ALTO | Nada a buscar depois da última vitória |
| AUD-1 | ALTO | A trilha inteira é um laço de 8 compassos |
| AUD-2 | ALTO | Ninguém nunca ouviu e aprovou o som |
| AUD-3 | ALTO | Nenhum mundo tem som de ambiente |
| PRF-1 | ALTO | Nunca medido em aparelho real |
| PRF-2 | ALTO | Congelamento ao montar o andar |
| PRF-3 | ALTO | Qualidade nunca é escolhida para o jogador |
| STB-1 | ALTO | Erro repetido congela a tela sem mensagem |
| STB-2 | ALTO | Perda da placa de vídeo não é tratada |
| STB-3 | ALTO | Duas abas abertas apagam o progresso |
| ENG-1 | ALTO | Nada roda os testes sozinho |
| UX-5 | MÉDIO | Cartões de recompensa não conversam com o Tear do jogador |
| UX-6 | MÉDIO | A derrota não ensina |
| UX-7 | MÉDIO | A pausa é um beco |
| UX-8 | MÉDIO | Acessibilidade em aberto |
| UX-10 | MÉDIO | Telas do Lar parecem um formulário |
| CMB-3 | MÉDIO | Golpes e mortes comuns têm pouco peso |
| CMB-4 | MÉDIO | Toque rápido de lançar se perde |
| CMB-5 | MÉDIO | Movimento desenhado a 60 passos em telas mais rápidas |
| ENM-3 | MÉDIO | Elites são só números maiores |
| ENM-4 | MÉDIO | Pouca variedade por bioma |
| BOS-3 | MÉDIO | Chefes mudos e com tratamento igual |
| BOS-4 | MÉDIO | O chefe é quase o andar inteiro |
| BLD-2 | MÉDIO | Sigilos parecidos demais |
| BLD-3 | MÉDIO | Tears iniciais muito diferentes em força |
| EXP-4 | MÉDIO | Um único evento no jogo inteiro |
| EXP-5 | MÉDIO | O altar é de graça com 1 de vida |
| EXP-6 | MÉDIO | Segredos comuns, mas nunca apresentados |
| NAR-3 | MÉDIO | Seis páginas antes da primeira luta |
| PRG-3 | MÉDIO | Conquistas param na metade |
| PRG-4 | MÉDIO | Metade das melhorias são números pequenos |
| ART-1 | MÉDIO | Personagens pequenos na tela |
| ART-2 | MÉDIO | O meio das salas é vazio |
| ART-3 | MÉDIO | Mundos de uma cor só |
| ART-4 | MÉDIO | Ferreiro e Mercadora abaixo do resto |
| AUD-4 | MÉDIO | Momentos importantes são mudos |
| AUD-5 | MÉDIO | Mistura plana |
| PRF-4 | MÉDIO | O combate ainda cria lixo de memória |
| PRF-5 | MÉDIO | Celular abre, mas não joga |
| STB-4 | MÉDIO | Música continua com o jogo escondido |
| STB-5 | MÉDIO | Primeiro "Jogar" pode esperar 4 s sem sinal |
| UX-9 | BAIXO | Palavras de desenvolvimento e termos misturados |
| CMB-6 | BAIXO | Detalhes de resposta |
| ART-5 | BAIXO | Acabamento visual pendente |
| ENG-2 | BAIXO | Sobras e documentos velhos |

## 6. Primeira experiência, interface e menus

O que preservar: navegação completa por teclado e controle, remapeamento total, "Decidir depois" nas escolhas, pausa automática, explicações do Tear, avisos de regra na hora certa ("Uma gárgula grudou…").

### UX-1 · CRÍTICO · O jogo nunca ensina a jogar

- **Descrição:** Mover, lançar, golpear, avançar e as reações entre elementos não são apresentados em lugar nenhum.
- **Evidência:** As dicas do HUD citam só Tear, Mapa e Pausa (`src/ui/hud.ts:198-203`; visível em `08-telas-ptbr-1080p.jpg`). Os nomes das outras teclas só existem em Configurações → Controles. Não há código de tutorial; `IMPLEMENTATION_STATUS.md` marca a introdução como NÃO INICIADA.
- **Arquivos:** `src/ui/hud.ts`, `src/ui/i18n.ts`, `src/app/main.ts`
- **Impacto no jogador:** Quem chega não descobre que o golpe devolve mana, que o avanço dá imunidade, nem que elementos reagem, a ideia central do jogo.
- **Solução recomendada:** Ensinar jogando no primeiro andar da Floresta: uma tecla por vez, com o ícone do aparelho em uso, some depois de usada. Boneco de treino no Lar. Opção "mostrar dicas de novo".
- **Critério de aceitação:** Com 5 pessoas que nunca viram o jogo, pelo menos 4 lançam, golpeiam, avançam e colocam um sigilo em 5 minutos sem ajuda. As dicas seguem remapeamento e controle.

### UX-2 · ALTO · Partida interrompida não continua

- **Descrição:** Fechar o jogo encerra a jornada; uma queda perde a jornada e os Ecos.
- **Evidência:** `leaving` chama `finishRun(…, "closed")` (`src/app/main.ts:258-264`); o save não guarda a jornada. Fechar depois de matar o chefe, mas antes do portal, conta como derrota (`src/sim/rooms.ts:414-420`).
- **Arquivos:** `src/app/main.ts`, `src/save/save.ts`, `src/sim/run.ts`
- **Impacto no jogador:** A Travessia tem seis andares e não pode ser pausada para outro dia. No Steam Deck isso é esperado.
- **Solução recomendada:** Passo 1: registro da jornada a cada sala limpa, pago na próxima abertura. Passo 2: "Continuar" no menu, voltando ao começo do andar. Exige migração do save.
- **Critério de aceitação:** Encerrar o processo no meio de um andar: o menu oferece Continuar e andar, Tear e vida conferem. Fechar após a morte do chefe abre a próxima Costura.

### UX-3 · ALTO · A loja vende às cegas

- **Descrição:** O aviso é só "Comprar {nome} — {preço}" e um toque já compra.
- **Evidência:** `src/ui/i18n.ts:94-95`, `src/sim/rooms.ts:545-566`.
- **Arquivos:** `src/ui/hud.ts`, `src/sim/rooms.ts`
- **Impacto no jogador:** A sala feita para decidir não deixa decidir.
- **Solução recomendada:** Ao chegar perto, mostrar o mesmo cartão das recompensas (efeito, raridade, mana, dano).
- **Critério de aceitação:** Todo item da loja mostra o efeito antes da compra, nos dois idiomas e no controle.

### UX-4 · ALTO · "Apagar progresso" apaga também as proteções

- **Descrição:** Zera "Reduzir clarões", modo daltônico, teclas, volumes e tamanho da interface, sem avisar.
- **Evidência:** `resetProgress` cria um perfil padrão e guarda só o idioma (`src/app/main.ts:513-521`). O aviso de luz só aparece ao abrir o jogo com save novo.
- **Arquivos:** `src/app/main.ts`, `src/ui/menus.ts`
- **Impacto no jogador:** Quem é sensível à luz perde a proteção sem saber. É questão de segurança.
- **Solução recomendada:** Manter todas as configurações. Tirar o botão da aba Controles.
- **Critério de aceitação:** Teste: mudar todas as opções, apagar o progresso e encontrar todas iguais.

### UX-5 · MÉDIO · Cartões de recompensa não conversam com o Tear do jogador

- **Descrição:** Não dizem se você já tem o sigilo nem que sinergia ele completa.
- **Evidência:** `ChoiceScreen`, `src/ui/menus.ts:506-545`.
- **Arquivos:** `src/ui/menus.ts`, `src/ui/loom.ts`
- **Impacto no jogador:** A melhor decisão do jogo é tomada de memória.
- **Solução recomendada:** "Já no seu Tear", "completa {sinergia}" e uma faixa com o Tear atual.
- **Critério de aceitação:** Todo sigilo oferecido que completa uma sinergia diz isso no cartão.
- **Situação:** implementado, aguardando validação. A carta diz quantos você já tem e que sinergia o sigilo tece, também quando ele precisa entrar **antes** de outro (antes disso ela se calava: em 6 000 Teares sorteados os avisos passaram de 10,8 % para 13,0 % das ofertas). Embaixo, o seu Tear mostra o espaço exato. Peças de conjunto mostram a contagem e o bônus que ativam. No Tear, cada dica de "Ao seu alcance" virou um botão que faz a mudança. Em 844 × 390 e 740 × 360 o título e o "Decidir depois" voltaram a caber.

![A carta com o Tear embaixo; o Tear depois de um toque na dica](img/ux5-carta-e-tear.jpg)


### UX-6 · MÉDIO · A derrota não ensina

- **Descrição:** A tela de resultado não diz o que matou o herói nem mostra o Tear, as relíquias ou a semente.
- **Evidência:** `ResultScreen`, `src/ui/menus.ts:447-500`; `RunFacts` não tem a causa.
- **Arquivos:** `src/ui/menus.ts`, `src/meta/progression.ts`
- **Impacto no jogador:** A pessoa não sabe o que fazer diferente.
- **Solução recomendada:** "Derrotado por {inimigo}: {ataque}", Tear final, relíquias e semente.
- **Critério de aceitação:** Toda derrota mostra a causa.

### UX-7 · MÉDIO · A pausa é um beco

- **Descrição:** Só Continuar, Configurações e Abandonar.
- **Evidência:** `PauseScreen`, `src/ui/menus.ts:238-262`; imagem 08.
- **Arquivos:** `src/ui/menus.ts`
- **Impacto no jogador:** Não dá para ler as relíquias nem os controles, ou sair do jogo no computador.
- **Solução recomendada:** Relíquias com efeitos, resumo de controles, sair.
- **Critério de aceitação:** Da pausa, qualquer efeito e qualquer tecla em até dois passos.
- **Situação:** feito. A pausa mostra relíquias com efeitos, controles, configurações, salvar e sair.

### UX-8 · MÉDIO · Acessibilidade em aberto

- **Descrição:** ACC-02 a ACC-08 de `docs/compliance/ACCESSIBILITY_AUDIT.md`.
- **Evidência:** "Reduzir clarões" não segue o sistema na primeira vez; não há lançar alternando, tamanho de texto à parte, alto contraste ou ajuda de dificuldade.
- **Arquivos:** `src/save/save.ts`, `src/ui/menus.ts`, `src/input/input.ts`
- **Impacto no jogador:** Parte das pessoas não consegue jogar com conforto.
- **Solução recomendada:** ACC-02 e ACC-03 primeiro. ACC-06 (dificuldade) é decisão sua.
- **Critério de aceitação:** ACC-02 a ACC-05 fechados com testes.
- **Situação:** ACC-02 a ACC-05 e ACC-07 feitos, com testes (`docs/specs/ACCESSIBILITY_OPTIONS.md`, `tests/accessibility.test.ts`, `e2e/access.mjs`). ACC-06 é decisão sua; ACC-08 não foi feito. Nenhuma pessoa com deficiência testou.

### UX-9 · BAIXO · Palavras de desenvolvimento e termos misturados

- **Descrição:** "Vertical slice · build 0.1.0" aparece no menu. No português, o avanço tem quatro nomes, "run" ficou em inglês e "Santuário" é duas coisas.
- **Evidência:** `src/ui/i18n.ts:21,515,753,912`, `src/data/contentText.ts:85,97,238,294`; imagem 08.
- **Arquivos:** `src/ui/i18n.ts`, `src/data/contentText.ts`
- **Impacto no jogador:** "Só um avanço atravessa o abismo" não leva ninguém à tecla chamada "Esquiva".
- **Solução recomendada:** Um glossário, uma palavra por regra, e um teste que proíbe as aposentadas.
- **Critério de aceitação:** Um nome só para cada regra e lugar.
- **Situação:** feito. Glossário em `docs/quality-audit/GLOSSARIO.md` e `tests/wording.test.ts`.

### UX-10 · MÉDIO · Telas do Lar parecem um formulário

- **Descrição:** Ferreiro, Mercadora e Santuário são caixas escuras de texto. A Costura e a vitória, com pintura, estão muito acima.
- **Evidência:** Imagem 08. A Constelação mostra 19 cadeados iguais: só se sabe o que é cada um ao focar.
- **Arquivos:** `src/ui/hearthScreens.ts`, `src/ui/sanctum.ts`, `src/ui/styles.css`
- **Impacto no jogador:** A melhoria permanente, que deveria empolgar, é a parte mais sem graça.
- **Solução recomendada:** Retrato de cada personagem, ícone próprio por melhoria, nomes na Constelação.
- **Critério de aceitação:** Comparação antes/depois aprovada por você; matriz de telas sem falhas.

## 7. Combate

O que preservar: velocidade plena em 0,07 s; lançar nunca trava o movimento; imunidade de 0,24 s cobre o avanço; todo ataque é avisado (chefes ≥ 0,6 s); muros protegem; ameaças fora da tela são marcadas.

### CMB-1 · ALTO · O avanço pode prender o herói dentro da fenda

- **Descrição:** Fugindo do Desfiador na direção oposta, o herói volta para o ponto de partida, que acabou de virar fenda.
- **Evidência:** Reproduzido: 4 de 4 momentos testados; depois disso, andar moveu 0,00 m. `src/sim/arena.ts:438-454` devolve ao ponto sem conferir.
- **Arquivos:** `src/sim/arena.ts`
- **Impacto no jogador:** Dano injusto no penúltimo chefe, sem saída até a próxima carga de avanço.
- **Solução recomendada:** Conferir o ponto de retorno; se não servir, procurar o chão livre mais próximo.
- **Critério de aceitação:** 16 direções × 0 a 30 passos após cada corte: o herói sempre termina em chão firme.

### CMB-2 · ALTO · No controle, magias de chão caem sempre a 8 m

- **Descrição:** A mira do controle tem distância fixa.
- **Evidência:** `src/app/main.ts:905-906`. Medido: as seis magias posicionadas causam 0 de dano a 2 e a 4 m; Explosão Rúnica causa 65 com mouse.
- **Arquivos:** `src/app/main.ts`
- **Impacto no jogador:** No Steam Deck, seis das 17 entregas não funcionam de perto. Sefa começa com uma delas.
- **Solução recomendada:** Usar a distância do alvo assistido; sem alvo, a força do direcional. Mostrar onde vai cair.
- **Critério de aceitação:** No controle, as seis acertam a 2, 4, 6 e 8 m com pelo menos 90 % do resultado do mouse.

### CMB-3 · MÉDIO · Golpes e mortes comuns têm pouco peso

- **Descrição:** Só crítico, reação, elite e chefe têm a micropausa de impacto.
- **Evidência:** Robô na Floresta: 329 pausas em 5.909 acertos. Se parece fraco, só jogadores dizem.
- **Arquivos:** `src/combat/damage.ts:302`, `src/sim/world.ts:386`
- **Impacto no jogador:** O botão de golpe pode parecer sem força.
- **Solução recomendada:** Testar 0,02–0,03 s em golpe que acerta e em morte, dentro do limite atual.
- **Critério de aceitação:** Teste cego com 5 pessoas prefere a versão nova; pausas < 3 % da luta.
- **Situação:** parcial. Morte comum tem micropausa de 0,02 s; golpe comum continua sem, de propósito. Medido em 01/01/2027, 72 expedições do robô: as pausas somavam 3,15 % da luta. Uma pausa de 0,035 s durava 0,050 por arredondamento; corrigido, são **2,10 %**, e um teste falha acima de 3 %. Ilunë passa do limite sozinha (3,5 a 4,5 %), porque acerta muitos críticos. Falta o teste cego com 5 pessoas.

### CMB-4 · MÉDIO · Toque rápido de lançar se perde

- **Descrição:** Avanço e golpe guardam o comando por 0,15 s; lançar não.
- **Evidência:** `src/sim/player.ts:107`. De 60 toques curtos, 30 lançaram.
- **Arquivos:** `src/sim/player.ts`
- **Impacto no jogador:** Quem toca em vez de segurar perde magias.
- **Solução recomendada:** Guardar o toque por 0,15 s.
- **Critério de aceitação:** Um toque até 0,15 s antes de o Tear ficar pronto sempre lança, uma vez.

### CMB-5 · MÉDIO · Movimento desenhado a 60 passos em telas mais rápidas

**Implementado em `10eeb7d`** (`docs/character-movement/POLISH.md`); falta ver numa tela rápida de verdade.

- **Descrição:** Não há interpolação entre passos da simulação.
- **Evidência:** `src/app/main.ts:1015-1052`: a sobra de tempo não chega à tela. Lido no código; não vi em tela de 144 Hz.
- **Arquivos:** `src/app/main.ts`, `src/render/entities.ts`
- **Impacto no jogador:** Provável tremor em monitores de 90 a 144 Hz.
- **Solução recomendada:** Interpolar só a posição desenhada.
- **Critério de aceitação:** A 144 Hz e velocidade constante, o deslocamento por quadro varia < 10 %.

### CMB-6 · BAIXO · Detalhes de resposta

- **Descrição:** Comando dado no começo do avanço se perde; o atordoamento de inimigo não tem som nem brilho; reações inimigas podem atordoar o herói por 0,7 s; armadilhas e áreas não têm limite (até 81 armadilhas).
- **Evidência:** `src/sim/player.ts:86-100`, `src/sim/world.ts:346`, `src/combat/reactions.ts:86-101`, `src/sim/deliveries.ts:163-197`.
- **Arquivos:** os mesmos
- **Impacto no jogador:** Pequenas perdas de clareza.
- **Solução recomendada:** Guardar o comando durante o avanço; som e brilho próprios; decidir a regra das reações; limites de cerca de 40 e 16.
- **Critério de aceitação:** Um teste por regra.
- **Situação:** feito. Uma regra, um teste: `tests/game-details.test.ts` (comando durante a esquiva, vapor que não atordoa o herói, 40 áreas, 16 armadilhas) e som e brilho do cambaleio.

## 8. Inimigos

O que preservar: quase todo inimigo depois da Floresta tem uma regra própria que muda a prioridade de alvo.

### ENM-1 · ALTO · Depois da Floresta, metade das ondas tem um inimigo só

- **Descrição:** As regras de apoio (escudo, cura, elo, bandeira) não têm a quem apoiar.
- **Evidência:** Dois levantamentos independentes: 400 andares por bioma dão 48–62 % de ondas com um inimigo (Floresta 13 %); 60 andares dão 49–64 % (Floresta 14 %). Média de 1,5 a 1,8 inimigo por onda. Visível em `06-lutas.jpg`. O orçamento é igual em todo bioma e os inimigos custam mais (`src/world/dungeon.ts:379-383`); a onda 2 espera a sala vazia (`src/sim/rooms.ts:121-129`).
- **Arquivos:** `src/world/dungeon.ts`, `src/data/biomes.ts`, `src/sim/rooms.ts`
- **Impacto no jogador:** Salas grandes e vazias; "mais difícil" vira "mais vida". É a maior distância para a referência de qualidade.
- **Solução recomendada:** Orçamento que cresce por bioma, composições autorais, inimigos baratos, onda 2 quando resta um. Exige nova medição de dificuldade.
- **Critério de aceitação:** Média ≥ 3 inimigos por onda e < 15 % de ondas de um só nos biomas 2 a 5.
- **Situação:** critério atingido. Em 60 andares por mundo, 7 % das ondas têm um inimigo só nos mundos 2 a 5, e a média é de 3,3 a 4,8 inimigos por onda.

### ENM-2 · ALTO · A pressão não sobe ao longo do jogo

- **Descrição:** Com o mesmo robô, os chefes 4 a 6 machucam muito menos que os 2 e 3.
- **Evidência:** Dano do chefe ÷ vida máxima, por andar: 1,36 · 3,81 · 1,94 · 0,25 · 0,06 · 0,63. O robô não entende ondas em anel: o pico em Morvane pode ser dele.
- **Arquivos:** `src/data/balance.ts`, `src/data/enemies.ts`
- **Impacto no jogador:** Possível parede no segundo mundo e final fácil. Precisa de jogadores.
- **Solução recomendada:** Resolver ENM-1, medir com pessoas, e só então ajustar chefes por combinação de ataques, não por dano.
- **Critério de aceitação:** Com 12 partidas e 5 pessoas por bioma, nenhum bioma posterior tem derrota claramente menor que um anterior.

### ENM-3 · MÉDIO · Elites são só números maiores

- **Descrição:** Vida ×2,6, dano ×1,3, tamanho.
- **Evidência:** `src/data/enemies.ts:591`.
- **Arquivos:** `src/data/enemies.ts`, `src/sim/enemyAI.ts`
- **Impacto no jogador:** A sala de elite não surpreende.
- **Solução recomendada:** 6 a 8 traços visíveis que mudam o comportamento.
- **Critério de aceitação:** Cada traço tem uma regra avisada; quem testa sabe nomeá-lo após dois encontros.

### ENM-4 · MÉDIO · Pouca variedade por bioma

- **Descrição:** 16 de 24 inimigos têm um ataque; tiros miram onde você está, nunca onde vai estar; quatro inimigos por bioma posterior contra oito na Floresta.
- **Evidência:** `src/sim/enemyAI.ts:255,383`; em 60 andares, 119 ondas diferentes na Floresta e 17 a 27 nos outros.
- **Arquivos:** `src/data/enemies.ts`, `src/data/biomes.ts`
- **Impacto no jogador:** As mesmas lutas voltam no mesmo andar.
- **Solução recomendada:** Dois ou três inimigos novos por bioma e um segundo ataque para os mais comuns.
- **Critério de aceitação:** ≥ 50 ondas diferentes na mesma amostra.
- **Situação:** critério atingido, com os inimigos que já existem. Em 60 andares, cada mundo do 2 ao 5 tem 50 ondas diferentes ou mais (eram 22 a 38; agora 50 a 58) e nenhuma passa de uma em seis (uma única era 39 % das ondas do Vazio e 29 % das das Ruínas). São 28 grupos novos, e o cão de sangue da Cidadela agora anda também sem a Lady Hemora. Medido com o mesmo robô nos mesmos andares, antes e depois (`docs/specs/GROUP_FIGHTS.md`): três mundos ficam como estavam e o Vazio, que era o mais leve, pesa mais (de 6,5 % para 10,7 % da vida por luta). Não feito: inimigos novos e um segundo ataque para os comuns; se a luta ainda cansa, só jogando se sabe.

## 9. Chefes

O que preservar: os oito têm regras próprias que obrigam a mudar de plano (cruzar a fenda, perder um sigilo, Coroa e Manto, rasgar a página, lutar contra o próprio Tear) e arenas com identidade.

### BOS-1 · ALTO · O chefe some atrás da própria barra de vida

- **Descrição:** A câmera segue só o herói; quando o chefe fica acima, a barra, a fase e o aviso cobrem o corpo e os ataques.
- **Evidência:** Visto em `07-chefes.jpg`: Desfiador fases 2 e 3, Soberano fases 1 a 3, Arquivista. A câmera não conhece o chefe (`src/render/isoCamera.ts:139-145`).
- **Arquivos:** `src/render/isoCamera.ts`, `src/render/worldView.ts`, `src/ui/styles.css`
- **Impacto no jogador:** A leitura do ataque, que é o combate justo, se perde no momento mais importante.
- **Solução recomendada:** Na luta de chefe, a câmera divide o enquadramento entre herói e chefe, com limite; barra mais fina ou translúcida quando cobre o chefe.
- **Critério de aceitação:** Em toda posição da arena com os dois a até 9 m, a cabeça do chefe fica fora da barra.

### BOS-2 · ALTO · Todo projétil inimigo é uma bola rosa chapada

- **Descrição:** A regra de arte pede núcleo escuro com borda magenta. O núcleo escuro nunca aparece, e a forma é igual para todo inimigo e chefe.
- **Evidência:** Ampliação das capturas de Arquivista e Desfiador (imagem 07). Causa no código: a esfera de brilho, maior, é somada por cima do núcleo (`src/render/fx.ts:139-140, 356-359`). As magias do herói usam um brilho com queda suave; as inimigas, uma cor chapada.
- **Arquivos:** `src/render/fx.ts`, `src/render/fxMaterials.ts`
- **Impacto no jogador:** O objeto mais visto do combate parece provisório e contrasta pouco no Vazio. Chefes perdem identidade no próprio ataque.
- **Solução recomendada:** Primeiro o conserto: brilho só ao redor, com queda suave, e núcleo escuro por cima. Depois, uma forma por chefe (página, agulha, gota, sino), com a mesma cor de ameaça.
- **Critério de aceitação:** O centro do projétil é mais escuro que o chão em todos os mundos; em cinza, a borda se destaca igual ou mais que hoje; orçamento de desenho mantido.

### BOS-3 · MÉDIO · Chefes mudos e com tratamento igual

- **Descrição:** Nenhuma fala; toda troca de fase usa a mesma frase; a música é a do bioma acelerada em 18 %.
- **Evidência:** `src/ui/i18n.ts:83`, `src/ui/hud.ts:284-290`, `src/audio/audio.ts:1010`.
- **Arquivos:** os mesmos e `src/data/enemies.ts`
- **Impacto no jogador:** A apresentação fica abaixo do desenho da luta.
- **Solução recomendada:** Duas ou três falas por chefe, tema próprio, entrada e morte próprias.
- **Critério de aceitação:** Ver NAR-2 e AUD-1.

### BOS-4 · MÉDIO · O chefe é quase o andar inteiro

- **Descrição:** Tempo de luta nas salas: 27 a 52 s por andar; no chefe: 42 a 147 s (robô).
- **Evidência:** Tabela em ENM-2; causa em ENM-1.
- **Arquivos:** `src/world/dungeon.ts`
- **Impacto no jogador:** O caminho até o chefe pesa pouco.
- **Solução recomendada:** ENM-1 primeiro.
- **Critério de aceitação:** Com pessoas, as salas somam pelo menos metade do tempo de combate.

## 10. Construções, sigilos e relíquias

O que preservar: o Tear é profundo e medido; sinergias, caminhos e traços dos heróis mudam comportamento; montagens ao acaso ficam equilibradas (percentil 99: 129 de dano por segundo; mediana: 47).

### BLD-1 · ALTO · As 42 relíquias só mudam números

- **Descrição:** Nenhuma muda uma ação.
- **Evidência:** `RelicDef` é uma lista de modificadores (`src/data/relics.ts:47-59`).
- **Arquivos:** `src/data/relics.ts`, `src/sim/run.ts`
- **Impacto no jogador:** O prêmio da sala mais difícil não muda como se joga.
- **Solução recomendada:** Eventos simples (ao avançar, ao matar, ao recarregar) e 10 a 12 relíquias que os usam, começando pelas dos chefes.
- **Critério de aceitação:** ≥ 25 % das relíquias mudam uma ação, com teste cada, e o portão de balanceamento do Tear continua passando.
- **Situação:** implementado, aguardando validação. 12 de 42 (29 %), `docs/balance/RELIQUIAS_QUE_AGEM.md`.

### BLD-2 · MÉDIO · Sigilos parecidos demais

- **Descrição:** Três pares têm a mesma mecânica: Runa Meteoro e Explosão Rúnica, Coroa de Faíscas e Estilhaços em Órbita, Chicote da Trama e Corrente de Arco. 9 de 19 modificadores só mudam um número.
- **Evidência:** Leitura do código e medição em `probe:loom`.
- **Arquivos:** `src/data/sigils.ts`, `src/magic/compiler.ts`
- **Impacto no jogador:** Parte das ofertas parece repetida.
- **Solução recomendada:** Uma regra própria para um de cada par.
- **Critério de aceitação:** Cada entrega tem uma frase que não vale para nenhuma outra.
- **Situação:** implementado, aguardando você jogar. Runa Meteoro cai um instante depois e castiga mais quem está bem no meio; as faíscas da Coroa esperam em volta de você e saltam uma vez cada; o Chicote junta quem amarrou, lado a lado. A força de cada uma ficou na faixa que tinha (`docs/specs/LOOM_2.md` §7). Os modificadores que só mudam um número continuam assim.

### BLD-3 · MÉDIO · Tears iniciais muito diferentes em força

- **Descrição:** Contra um grupo que anda, Sefa causa cerca de 10 vezes o dano de Ilunë.
- **Evidência:** Bonecos que não revidam: 37 (Ilunë) a 367 (Sefa). Não é ranking de poder.
- **Arquivos:** `src/data/characters.ts`
- **Impacto no jogador:** Alguns heróis podem parecer quebrados no começo.
- **Solução recomendada:** Olhar Ilunë contra grupos; decidir com jogadores.
- **Critério de aceitação:** Intervalos de vitória entre heróis se sobrepõem (10 partidas e 4 pessoas cada).

## 11. Exploração e biomas

O que preservar: gerador com semente, validado em 2.400 andares; a Floresta (8 inimigos, 4 formas de sala, 466 ondas diferentes) é o padrão a seguir; pontos de interesse próprios em cada sala.

### EXP-1 · ALTO · O andar é um corredor de lutas com becos sem saída

- **Descrição:** Nenhum caminho alternativo nos andares como o jogador recebe hoje.
- **Evidência:** 0 bifurcações em 2.000 andares; 6,2 becos por andar (`src/world/dungeon.ts:142-174`). A Floresta com bifurcações está pronta e desligada (`src/data/exploration.ts:29`).
- **Arquivos:** `src/world/dungeon.ts`, `src/data/exploration.ts`
- **Impacto no jogador:** As jornadas mudam nos números, não no caminho.
- **Solução recomendada:** Você joga a Floresta nova; aprovada, liga-se. Depois, bifurcação e eventos próprios para cada bioma.
- **Critério de aceitação:** ≥ 1 bifurcação que se reencontra em todo andar; 7 de 10 pessoas sabem dizer por que escolheram o caminho.

### EXP-2 · ALTO · Três mundos têm o mesmo mapa

- **Descrição:** Cidadela, Ruínas e Vazio são idênticos, sala por sala, na mesma semente, e só têm retângulos.
- **Evidência:** 400 de 400 sementes iguais; e visível comparando as imagens 03, 04 e 05. `src/data/roomShapes.ts` só cobre Floresta e Catacumbas.
- **Arquivos:** `src/data/roomShapes.ts`, `src/world/roomShapes.ts`
- **Impacto no jogador:** A diferença entre três dos cinco mundos é só a decoração.
- **Solução recomendada:** 2 a 4 formas próprias por bioma: muralhas na Cidadela, chão quebrado nas Ruínas, ilhas no Vazio.
- **Critério de aceitação:** Nenhum par de biomas divide um mapa em 400 sementes; ≥ 95 % das salas de luta com forma própria.
- **Situação:** nenhum par de mundos divide um mapa em 60 andares por mundo; cada mundo tem formas próprias (pedido dos mapas, `docs/world-map-overhaul/`). Aguardando você jogar.

### EXP-3 · ALTO · O mapa esconde o que há nas portas

- **Descrição:** A sala vizinha aparece vazia até ser visitada.
- **Evidência:** `src/ui/map.ts:129`; tela do mapa na imagem 08.
- **Arquivos:** `src/ui/map.ts`
- **Impacto no jogador:** Quem está quase morto não pode procurar a loja. Escolher vira adivinhar.
- **Solução recomendada:** Mostrar o tipo das salas vizinhas; o segredo continua escondido.
- **Critério de aceitação:** De qualquer sala, o mapa nomeia todas as vizinhas não secretas.

### EXP-4 · MÉDIO · Um único evento no jogo inteiro

- **Descrição:** O mesmo altar, com o mesmo texto, em 2.000 de 2.000 andares.
- **Evidência:** `src/ui/i18n.ts:102-105`. No Vazio ele ainda fala de "raízes".
- **Arquivos:** `src/data/events.ts`, `src/data/eventText.ts`
- **Impacto no jogador:** Na terceira jornada, o evento já é uma máquina de venda.
- **Solução recomendada:** Três eventos por bioma no sistema que já existe.
- **Critério de aceitação:** ≥ 4 eventos por bioma, sem repetição numa Travessia.

### EXP-5 · MÉDIO · O altar é de graça com 1 de vida

- **Descrição:** O preço nunca mata, então com pouca vida quase não custa.
- **Evidência:** `src/sim/rooms.ts:436`.
- **Arquivos:** `src/sim/rooms.ts`
- **Impacto no jogador:** O preço mente no momento em que mais importa.
- **Solução recomendada:** Fechar a oferta quando a vida não cobre o preço (regra que você já aceitou na Floresta nova).
- **Critério de aceitação:** Teste com 1, preço e preço + 1 de vida.

### EXP-6 · MÉDIO · Segredos comuns, mas nunca apresentados

- **Descrição:** 80 % dos andares têm um; a parede muda só um leve brilho.
- **Evidência:** `src/render/level.ts:296`; nenhum som ou dica diz que paredes quebram.
- **Arquivos:** `src/render/level.ts`, `src/audio/audio.ts`
- **Impacto no jogador:** As Gêmeas, Seu Eco e 5 páginas dependem de sorte.
- **Solução recomendada:** Uma parede rachada óbvia no começo da carreira; som perto dela.
- **Critério de aceitação:** Metade das pessoas abre um segredo até a quinta expedição.

## 12. Narrativa

O que preservar: o texto é o melhor trabalho desta área: original, concreto, com português reescrito e não traduzido.

### NAR-1 · ALTO · Duas páginas do códice nunca abrem

- **Descrição:** Vencer Seu Eco, o chefe mais escondido, não é registrado.
- **Evidência:** `src/sim/rooms.ts:724` retorna antes de registrar. Reproduzido: chefe morto, sala limpa, páginas ainda lacradas pedindo para derrotá-lo. As Gêmeas de Cera também não contam.
- **Arquivos:** `src/sim/rooms.ts`, `src/narrative/progress.ts`
- **Impacto no jogador:** O maior segredo do jogo não dá história e parece quebrado.
- **Solução recomendada:** Registrar chefes secretos numa lista à parte (a lista atual também decide conquistas e tempos).
- **Critério de aceitação:** Teste: derrotar Seu Eco numa jornada real abre as duas páginas; outro teste prova que toda página pode ser aberta.

### NAR-2 · ALTO · A história mora no livro, não no jogo

- **Descrição:** Durante a partida só há nomes e regras. Garrow e Sel têm uma frase fixa cada e não reagem a nada.
- **Evidência:** `src/ui/i18n.ts:366,368`; não existe campo de fala nos chefes.
- **Arquivos:** `src/data/enemies.ts`, `src/ui/hearthScreens.ts`
- **Impacto no jogador:** Quem pula o livro não conhece ninguém.
- **Solução recomendada:** Falas curtas de chefes, Garrow, Sel e heróis, que reagem a derrota, vitória e reencontro.
- **Critério de aceitação:** ≥ 6 falas por chefe e ≥ 20 por personagem, com condições; nada interrompe a jogada.

### NAR-3 · MÉDIO · Seis páginas antes da primeira luta

- **Descrição:** Cerca de 440 palavras na primeira Costura (pode pular).
- **Evidência:** `opensBook`, `src/narrative/progress.ts:46`.
- **Arquivos:** `src/narrative/progress.ts`
- **Impacto no jogador:** Atraso logo no começo. Se as pessoas leem ou pulam, só o teste diz.
- **Solução recomendada:** Uma página antes, o resto na volta.
- **Critério de aceitação:** Lançar uma magia em combate até 90 s depois de Jogar, sem pular nada.

## 13. Progressão e rejogabilidade

O que preservar: sem monetização nem sorte no progresso permanente, efeito exato antes da compra, perder também paga.

### PRG-1 · ALTO · O progresso acaba cedo

- **Descrição:** Tudo o que se compra custa 1.960 Ecos.
- **Evidência:** Robô que não morre: 17 expedições e 46 minutos. A meta do projeto é 15 a 25 horas (`docs/playtest/SPEC.md:67`). Horas reais precisam de jogadores.
- **Arquivos:** `src/meta/progression.ts`, `src/data/hearth.ts`
- **Impacto no jogador:** Um jogador bom pode esgotar o jogo em poucas noites.
- **Solução recomendada:** Não subir preços (seria repetição forçada). Criar objetivos novos (PRG-2).
- **Critério de aceitação:** Mediana medida com ≥ 10 pessoas dentro da meta que você confirmar.

### PRG-2 · ALTO · Nada a buscar depois da última vitória

- **Descrição:** Sem níveis de dificuldade, desafio diário ou semente para compartilhar.
- **Evidência:** Nenhuma opção em `src/ui/menus.ts` nem na Costura; nenhuma tela mostra a semente. A Travessia não paga prêmio de primeira vitória (`src/meta/runSetup.ts:43-55`).
- **Arquivos:** `src/meta/`, `src/data/balance.ts`, `src/ui/`
- **Impacto no jogador:** O jogo termina onde os de referência começam.
- **Solução recomendada:** Níveis opcionais que mudam regras, não só vida; semente visível e digitável.
- **Critério de aceitação:** ≥ 8 níveis com recorde por herói; uma semente digitada recria o andar.
- **Situação:** metade feita. A semente aparece no resultado e agora também se digita, cola ou aperta em botões (controle e dedo), nas Costuras já concluídas e na Travessia já vencida; ela refaz o andar inimigo por inimigo (`tests/seeds.test.ts`, `e2e/seeds.mjs`). Uma jornada assim não rende nada, para um andar conhecido não virar fonte sem fim de Ecos. Os níveis (Votos) esperam a sua decisão: `docs/balance/PROPOSTA_VOTOS.md`.

### PRG-3 · MÉDIO · Conquistas param na metade

- **Descrição:** 17 conquistas; faltam Morvane, Hemora, Desfiador, as Gêmeas, Seu Eco e a Travessia.
- **Evidência:** `src/meta/progression.ts:110-128`.
- **Arquivos:** `src/meta/progression.ts`
- **Impacto no jogador:** Feitos grandes passam em branco.
- **Solução recomendada:** Uma por chefe, por herói e pela Travessia.
- **Critério de aceitação:** Todo chefe e herói aparece em pelo menos uma.

### PRG-4 · MÉDIO · Metade das melhorias são números pequenos

- **Descrição:** +4 % de crítico, −3 % de dano, +10 de mana.
- **Evidência:** `src/meta/progression.ts`, `src/data/hearth.ts`.
- **Arquivos:** os mesmos
- **Impacto no jogador:** Compra que não se sente não é prêmio.
- **Solução recomendada:** Juntar passos pequenos em menos melhorias visíveis.
- **Critério de aceitação:** Em teste, a maioria sabe dizer o que a última compra mudou.
- **Situação:** implementada, aguardando pessoas. A Forja tinha oito níveis de 3 % a 9 %; agora tem quatro, nenhum abaixo de 9 %, com o mesmo preço total e a mesma força no fim. A primeira jornada depois de uma compra diz, numa linha para cada, o valor de antes e o de agora. Quem já tinha níveis antigos recebe de volta todo Eco que não virou nível novo. As estrelas da Constelação não mudaram de valor. Um robô que compra sempre o mais barato chega ao Coração um pouco mais fraco do que antes (Brann vence de primeira 79 % das vezes, eram 94 %; Kaizz 90 %, eram 92 %). O critério pede jogadores e não foi medido.

## 14. Direção artística

O que preservar: cada mundo tem material, luz, muros e pontos de interesse próprios; arenas desenhadas; pinturas das Costuras e dos sigilos; hierarquia de leitura (herói e ameaças acima do cenário).

### ART-1 · MÉDIO · Personagens pequenos na tela

- **Descrição:** A câmera mostra 18 m de altura: um herói de 1,8 m ocupa perto de 6 % da tela (cerca de 65 px em 1080p).
- **Evidência:** `src/render/isoCamera.ts:13`; visível em todas as imagens de sala. O trabalho dos modelos quase não aparece.
- **Arquivos:** `src/render/isoCamera.ts`
- **Impacto no jogador:** O jogador não admira heróis nem inimigos, e sala grande com um inimigo parece vazia.
- **Solução recomendada:** Testar 14 a 15 m em salas comuns, abrindo em chefes. Conferir avisos fora da tela e desempenho.
- **Critério de aceitação:** Comparação lado a lado aprovada por você; todo aviso de ataque continua visível a tempo.

### ART-2 · MÉDIO · O meio das salas é vazio

- **Descrição:** O ponto de interesse fica encostado no muro; o centro é piso liso com dois ou três obstáculos.
- **Evidência:** Imagens 01 a 05.
- **Arquivos:** `src/world/`, `src/render/kits/`
- **Impacto no jogador:** Sala de passagem, não lugar.
- **Solução recomendada:** Peças centrais por bioma, desenhadas junto com as formas de EXP-2.
- **Critério de aceitação:** Cada sala de luta tem foco reconhecível em miniatura; colisão e avisos intactos.
- **Situação:** implementado, aguardando você ver. Cada mundo tem uma figura própria no piso das salas de luta: folhas na Floresta, sino nas Catacumbas, escudo na Cidadela, sol e fases da lua nas Ruínas, prato partido no Vazio. A da elite é acesa. É só desenho no piso: nenhuma colisão, nenhum desenho a mais, mesmos mapas (regras em `docs/visual-overhaul/BIOME_REDESIGN.md` §12). Em placa de vídeo real, não medido.

![O centro das salas de luta nos cinco mundos](img/art2-centro-das-salas.jpg)

### ART-3 · MÉDIO · Mundos de uma cor só

- **Descrição:** Ruínas quase só azul, Vazio quase só violeta: chão, muro e fundo têm valores próximos.
- **Evidência:** Imagens 04 e 05.
- **Arquivos:** `src/data/artDirection.ts`
- **Impacto no jogador:** Cansa a vista e enfraquece a chegada em cada mundo.
- **Solução recomendada:** Uma cor de contraste por mundo (o dourado das Ruínas já aponta o caminho) e mais diferença de valor entre chão e fundo.
- **Critério de aceitação:** Em cinza, chão jogável, muro e fundo são três valores distintos.
- **Situação:** implementado, aguardando você ver (`img/art3-antes-depois.jpg`: antes à esquerda, depois à direita). Medido em claridade (0 preto, 100 branco) em salas de cada mundo, com `node e2e/values.mjs --check`. "Muro" é o topo dele, que é o que se vê de cima. A menor distância entre os três valores passou de 1 para 7 na Floresta, 5 para 5 na Cidadela, 4 para 11 nas Ruínas, 9 para 12 no Vazio, 2 para 8 no Coração; nas Catacumbas já era 8 e não mudou. O que mudou: muros das Ruínas com cobertura de bronze antigo; noite azul fora da Cidadela, que era do mesmo vinho de dentro; rochas de fora do Vazio mais escuras que o chão; musgo dos muros da Floresta mais escuro; vigas do Coração mais claras. Nenhuma peça nova, nenhuma colisão.

### ART-4 · MÉDIO · Ferreiro e Mercadora abaixo do resto

- **Descrição:** Garrow e Sel ainda são modelos simples, ao lado de heróis feitos no Blender.
- **Evidência:** `src/render/hearthView.ts`.
- **Arquivos:** `src/render/hearthView.ts`
- **Impacto no jogador:** Quebra a ilusão no lugar mais visitado.
- **Solução recomendada:** Dois modelos pelo mesmo caminho dos heróis.
- **Critério de aceitação:** Mesmo padrão de arte dos heróis, dentro do orçamento.

### ART-5 · BAIXO · Acabamento visual pendente

- **Descrição:** Clarão de dano deixa o corpo inteiro branco; nomes de reação cobrem o herói; texto do chefe aparece atrás do Tear e do Nó; o "Q" inicial das Crônicas encosta na linha seguinte; baú é o objeto mais simples; corredores sem peça de foco.
- **Evidência:** Imagens 06 e 08 e lista de falhas em `docs/visual-overhaul/`.
- **Arquivos:** `src/render/actorShader.ts`, `src/ui/`
- **Impacto no jogador:** Perda de refinamento.
- **Solução recomendada:** Tratar em lote na fase de polimento.
- **Critério de aceitação:** Lista zerada com antes e depois.
- **Situação:** lista zerada, aguardando você ver (`img/art5-antes-depois.jpg`: antes à esquerda, depois à direita). Consertados agora: o nome da reação que cairia sobre o herói fica logo acima da cabeça (`tests/damage-numbers.test.ts`); o nome e a vida do chefe somem quando o Tear ou o Nó abre; o "Q" das Crônicas ficou menor e mais afastado do texto. Já estavam resolvidos por trabalhos anteriores e foram conferidos: o corpo atingido clareia pela própria pintura e mantém a forma (`actorShader.ts`); os baús foram refeitos (`docs/loot-overhaul/`); cada mundo tem o seu corredor (`docs/world-map-overhaul/`), sem uma peça de foco exclusiva para ele.

## 15. Áudio

O que preservar: efeitos variados por elemento e material, limite de vozes por som, camadas de música que respondem ao combate.

### AUD-1 · ALTO · A trilha inteira é um laço de 8 compassos

- **Descrição:** 18 a 27 s que se repetem. Cada mundo só muda o tom e a velocidade; menu e Floresta tocam as mesmas notas.
- **Evidência:** Uma progressão só, `[0, 8, 3, 10]` (`src/audio/audio.ts:958`). Chefe = mesma música 18 % mais rápida.
- **Arquivos:** `src/audio/audio.ts`, `src/data/biomes.ts`
- **Impacto no jogador:** É o ponto mais distante de um produto profissional.
- **Solução recomendada:** Manter as camadas e dar um tema por mundo e por chefe. Compor em código ou contratar é decisão sua (contratar tem custo e licença).
- **Critério de aceitação:** Ouvintes distinguem os seis mundos sem ver a tela; nada se repete igual em 90 s.

### AUD-2 · ALTO · Ninguém nunca ouviu e aprovou o som

- **Descrição:** Todo som é síntese em código, verificado só por teste automático.
- **Evidência:** `RELEASE_READINESS.md`: "revisão de ouvido: não iniciada".
- **Arquivos:** —
- **Impacto no jogador:** Pode estar ótimo ou cansativo: não sabemos.
- **Solução recomendada:** Uma sessão de escuta sua, com página para tocar cada som.
- **Critério de aceitação:** Lista assinada com uma decisão por som.

### AUD-3 · ALTO · Nenhum mundo tem som de ambiente

- **Descrição:** Sala calma tem só o laço musical.
- **Evidência:** Nenhuma fonte de ambiente em `src/audio/audio.ts`.
- **Arquivos:** `src/audio/audio.ts`, `src/app/audioBinder.ts`
- **Impacto no jogador:** Mundos parecem vazios.
- **Solução recomendada:** Uma base e três ou quatro sons ocasionais por mundo, com volume próprio.
- **Critério de aceitação:** Com a música em zero, cada mundo é reconhecível.

### AUD-4 · MÉDIO · Momentos importantes são mudos

- **Descrição:** 31 de 92 eventos não têm som: morte e renascimento, chegada de inimigos, atordoamento, portal de saída, perder vida em veneno ou chão perigoso.
- **Evidência:** Comparação dos eventos com `src/app/audioBinder.ts`.
- **Arquivos:** `src/app/audioBinder.ts`
- **Impacto no jogador:** O jogador perde vida sem perceber.
- **Solução recomendada:** Som para cada um e uma lista "mudo de propósito".
- **Critério de aceitação:** Teste falha quando um evento não tem som nem está na lista.

### AUD-5 · MÉDIO · Mistura plana

- **Descrição:** Sem direção esquerda/direita, sem eco de espaço, sem abaixar a música em avisos, sem limitador.
- **Evidência:** Nenhum desses nós em `src/audio`.
- **Arquivos:** `src/audio/audio.ts`
- **Impacto no jogador:** Ameaça fora da tela não diz de que lado vem.
- **Solução recomendada:** Direção leve, um eco curto, música que cede aos avisos, limitador, e opção mono.
- **Critério de aceitação:** Picos ≤ −1 dBFS na cena de estresse.
- **Situação:** implementado, aguardando ouvido humano. Direção, limitador, mono e a música que recua 3 dB quando um chefe avisa o golpe; teto abaixo de −1 dBFS com teste (`tests/audio.test.ts`). O eco de espaço não foi feito: só vale decidir ouvindo.

## 16. Desempenho

O que preservar: simulação muito abaixo do limite (p99 0,51 ms com 60 inimigos); orçamento de desenho com verificação; sombreadores aquecidos antes.

### PRF-1 · ALTO · Nunca medido em aparelho real

- **Descrição:** Nenhum número de quadros por segundo existe. O programa do Windows nunca foi aberto num Windows. Thornveil em Alto está a 98,9 % do limite de triângulos.
- **Evidência:** `docs/PERFORMANCE_REPORT.md` §5, `docs/desktop/TEST_REPORT.md`. **Trava o lançamento, não o desenvolvimento.**
- **Arquivos:** —
- **Impacto no jogador:** Ninguém sabe se roda a 60 quadros no Steam Deck ou num notebook.
- **Solução recomendada:** Você abre `?debug=1&perf=1` no seu computador e anota; depois um Steam Deck.
- **Critério de aceitação:** Médio: p95 ≤ 16,6 ms na máquina mínima declarada, com registro.

### PRF-2 · ALTO · Congelamento ao montar o andar

- **Descrição:** 413 a 484 ms em cinco biomas, até 1,19 s, quatro vezes o documentado.
- **Evidência:** Medido em Node, só a montagem. Os documentos dizem 71 a 117 ms.
- **Arquivos:** `src/render/level.ts`
- **Impacto no jogador:** Travada a cada andar; a música também pode falhar (é agendada só 0,15 s à frente).
- **Solução recomendada:** Medir por partes, guardar peças por bioma, montar em fatias atrás da transição.
- **Critério de aceitação:** < 120 ms de mediana no mesmo teste, com limite na bateria.

### PRF-3 · ALTO · Qualidade nunca é escolhida para o jogador

- **Descrição:** Todos começam em Médio.
- **Evidência:** `src/save/save.ts:111`.
- **Arquivos:** `src/save/save.ts`, `src/data/quality.ts`
- **Impacto no jogador:** Máquina fraca começa lenta; máquina forte começa feia.
- **Solução recomendada:** Medir os quadros no menu e escolher uma vez, avisando.
- **Critério de aceitação:** Máquina que não segura Médio faz a primeira luta num nível que segura.

### PRF-4 · MÉDIO · O combate ainda cria lixo de memória

- **Descrição:** 46 MB em 30 s de estresse (documento diz 26 a 31).
- **Evidência:** `npm run probe:alloc`; `src/sim/enemyAI.ts:975`, `src/sim/projectiles.ts:169`.
- **Arquivos:** os mesmos
- **Impacto no jogador:** Possíveis engasgos em máquinas fracas.
- **Solução recomendada:** Reaproveitar listas nesses pontos.
- **Critério de aceitação:** < 10 MB em 30 s.
- **Situação:** parcial. 32 a 35 MB em 30 s na cena de estresse com 60 inimigos ou mais, cerca de 1 MB por segundo; o critério não foi atingido. O resto são dezenas de pontos pequenos, e recomendo não persegui-los sem um engasgo visto em máquina real. `npm run bench` falha acima de 40 MB (`docs/quality-audit/TECNICA.md`).

### PRF-5 · MÉDIO · Celular abre, mas não joga

- **Descrição:** Não existe controle por toque, e o jogo não avisa.
- **Evidência:** `src/input/input.ts:93-102`.
- **Arquivos:** `src/input/input.ts`
- **Impacto no jogador:** Visitante no celular vê um jogo quebrado.
- **Solução recomendada:** Aviso claro já; toque só se você decidir incluir celular.
- **Critério de aceitação:** Celular recebe aviso ou controles que funcionam.
- **Situação:** feito. O celular recebe um aviso claro (`e2e/notices.mjs --only touch`). Controle por toque só se você decidir.

## 17. Estabilidade e engenharia

O que preservar: simulação separada da apresentação, tipos estritos, 1.421 testes de unidade e 12 de desempenho passando, save com verificação, cópia e migrações, programa de computador bem isolado, zero vulnerabilidades conhecidas nas dependências.

### STB-1 · ALTO · Erro repetido congela a tela sem mensagem

- **Descrição:** O quadro não tem proteção.
- **Evidência:** `src/app/main.ts:991`; medido: um erro num ouvinte interrompe a simulação no meio do passo.
- **Arquivos:** `src/app/main.ts`, `src/core/events.ts`
- **Impacto no jogador:** Jogo parado, música tocando, nenhuma explicação.
- **Solução recomendada:** Depois de alguns erros seguidos: salvar, pagar os Ecos e mostrar uma tela com "voltar ao Lar".
- **Critério de aceitação:** Ouvinte que sempre falha: a tela aparece em 1 s e os Ecos ficam salvos.

### STB-2 · ALTO · Perda da placa de vídeo não é tratada

- **Descrição:** Se o navegador ou o driver reinicia o vídeo, os inimigos continuam atacando sem imagem.
- **Evidência:** Nenhum tratamento em `src/` (só o do próprio three.js).
- **Arquivos:** `src/app/main.ts`, `src/render/renderer.ts`
- **Impacto no jogador:** Morte atrás de uma tela preta.
- **Solução recomendada:** Pausar, avisar, reconstruir e retomar.
- **Critério de aceitação:** Teste de navegador que perde e devolve o vídeo no meio da luta sem perda de vida.

### STB-3 · ALTO · Duas abas abertas apagam o progresso

- **Descrição:** A aba antiga grava por cima da nova e, na segunda vez, da cópia também.
- **Evidência:** Medido: 500 Ecos viraram 0. Só na web; o programa de computador abre uma vez só.
- **Arquivos:** `src/save/save.ts`
- **Impacto no jogador:** Horas perdidas por uma aba esquecida.
- **Solução recomendada:** A segunda aba avisa que o jogo já está aberto; não gravar por cima de save mais novo.
- **Critério de aceitação:** O mesmo teste mantém os 500 Ecos.

### ENG-1 · ALTO · Nada roda os testes sozinho

- **Descrição:** Sem integração contínua. `main.ts`, som, renderizador e a maior parte das telas não têm teste de unidade.
- **Evidência:** Não existe `.github/`. Prova nesta auditoria: a verificação de telas em várias resoluções estava quebrada desde as Crônicas e ninguém sabia (roteiro consertado agora).
- **Arquivos:** —
- **Impacto no jogador:** Uma versão quebrada pode sair.
- **Solução recomendada:** Bateria automática no GitHub a cada envio (gratuita dentro dos limites; preciso do seu sim).
- **Critério de aceitação:** Envio com teste falhando fica marcado como reprovado.

### STB-4 · MÉDIO · Música continua com o jogo escondido

- **Descrição:** Trocar de aba só pausa a luta.
- **Evidência:** `src/app/main.ts:251`; nenhum `suspend`.
- **Arquivos:** `src/audio/audio.ts`
- **Impacto no jogador:** Som por cima de outros programas.
- **Solução recomendada:** Silenciar ao esconder, com opção.
- **Critério de aceitação:** Som suspenso em 1 s e de volta sem falha.
- **Situação:** feito: o som para quando a aba ou a janela some e volta junto com ela (`src/audio/audio.ts`). A opção de manter ligado não existe.

### STB-5 · MÉDIO · Primeiro "Jogar" pode esperar 4 s sem sinal

- **Descrição:** Em conexão lenta, o modelo do herói é pedido só nessa hora.
- **Evidência:** `whenHeroReady` em `src/app/main.ts`.
- **Arquivos:** `src/app/main.ts`
- **Impacto no jogador:** Parece que o botão não funciona.
- **Solução recomendada:** Buscar o herói com o menu já aberto; mostrar progresso.
- **Critério de aceitação:** Resposta visível em 200 ms a 5 Mbit/s.
- **Situação:** feito. O herói é buscado com o menu aberto e, se ainda faltar, a espera é dita em até 200 ms (`e2e/first-minute.mjs`, linha lenta).

### ENG-2 · BAIXO · Sobras e documentos velhos

- **Descrição:** Cerca de 400 das 1.608 linhas de `level.ts` não são mais usadas; documentos com números antigos; `?debug` e falta de política de segurança na versão web.
- **Evidência:** `src/render/level.ts:515-1128`; `docs/PERFORMANCE_REPORT.md` §6 diz 3,5 MB, são 34,5 MB.
- **Arquivos:** os mesmos
- **Impacto no jogador:** Nenhum direto.
- **Solução recomendada:** Limpar quando o arquivo for tocado.
- **Critério de aceitação:** Nenhum código inalcançável; todo número com comando e data.
- **Situação:** feito. Nenhum código sem uso: o compilador acusa zero variáveis soltas e 13 sobras que ninguém chamava saíram em 01/01/2027. Os números velhos do tamanho do jogo foram corrigidos. A versão web ganhou política de segurança dentro da página e um build público sem ferramentas de teste (`npm run build:public`).

## Falhas já conhecidas e registradas antes

Continuam abertas em `docs/BUG_TRACKER.md` (KZS-016, 017, 018, 019, 020, 021, 027, 048) e em `docs/compliance/` (recomendações REC). Não foram repetidas aqui, a não ser quando a auditoria trouxe prova nova.
