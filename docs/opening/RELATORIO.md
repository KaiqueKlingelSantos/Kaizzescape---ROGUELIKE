# Abertura: relatório de entrega

Os treze itens pedidos. **Situação: implementada, aguardando a avaliação do proprietário.** Ninguém assistiu, ouviu ou jogou ainda além das
verificações descritas aqui.

| # | Item | Onde está |
|---|---|---|
| 1 | Auditoria inicial | `AUDITORIA.md` |
| 2 a 5 | Conceito, storyboard, identidade visual e sonora | `PROPOSTA.md` |
| 6 | Implementação | seção "O que o jogador vê" |
| 7 | Arquivos | seção "Arquivos" |
| 8, 9, 10 | Testes, problemas, pendências | seções com esses nomes |
| 11 | Gravação e capturas | `imagens/` |
| 12, 13 | Avaliações | últimas seções |

## O que o jogador vê

1. **Aviso de fotossensibilidade** (já existia). A resposta também libera o som no navegador.
2. **O nome.** Sobre um pano escuro com luz atrás, uma agulha costura KAIZZESCAPE letra por letra. Cada letra tem um som.
3. **Três mundos, com o jogo rodando de verdade:** Kaizz entra na Floresta; luta cercado na Cidadela; fica diante do Manto Oco no Coração da
   Prisão. Uma frase curta em cada um. Entre eles o pano fecha e abre.
4. **A chegada.** O pano se recolhe para a esquerda e vira o próprio pano do menu, com o Lar aceso atrás.

São cerca de 20 s de cena, mais o preparo de cada mundo atrás do pano. **Avançar** (Enter, Espaço, A) vai ao próximo ato; **Pular** (Esc, B) vai ao
menu de qualquer ponto. A sequência aparece uma vez por perfil; depois o jogo vai direto ao menu. Em Configurações, Acessibilidade, "Rever" passa de novo.

Mudou também no menu: letras próprias no lugar da fonte Cinzel, "Novo Jogo" para quem nunca jogou, e um som de ambiente para o Lar e para cada
um dos seis mundos, com volume separado.

![Quadros da abertura](imagens/quadros.webp)

Gravação sem som, com o relógio controlado: `imagens/abertura.webm`.

## Ato I: decisão pendente

Não existe nome nem marca de estúdio no projeto, e nada foi inventado. A sequência já tem o lugar: basta preencher `studio` em `src/data/opening.ts`
(nome e duração). Enquanto estiver vazio, esse ato não aparece.

## Testes

Feitos no jogo compilado, em navegador, sem placa de vídeo, com `e2e/opening.mjs`, e no pacote de computador em Linux com `e2e/desktop.mjs`.

| Cenário | Resultado |
|---|---|
| 1 Primeira inicialização | Passou: aviso, nome, três mundos, menu, sem intervenção. O perfil sai sem partidas, vitórias ou ganhos |
| 2 Segunda inicialização | Passou: direto ao menu |
| 3 Introdução pulada | Passou no nome, sobre um mundo e com o pano em movimento; apertar duas vezes não atrapalha |
| 4 Reproduzida manualmente | Passou; o save fica idêntico, byte por byte. Não é oferecida no meio de uma partida |
| 5 Novo jogo | Passou |
| 6 Continuar | Passou, com jornada aberta criada pelo jogo |
| 7 Sem save | Passou: "Novo Jogo" e nenhum "Continuar" |
| 8 Save existente | Passou: vê a abertura uma vez e mantém tudo |
| 9 Save corrompido, e save de versão mais nova | Passou: a mensagem espera o menu e o arquivo é guardado |
| 10 Configurações, 11 Créditos | Passaram |
| 12 Sair | Passou no pacote de computador (no navegador o botão não existe) |
| 13 Mouse, 14 Teclado | Passaram |
| 15 Controle | Passou com um controle **simulado**; nenhum controle físico foi usado |
| 16 Resoluções | Passou em 1280 × 800, 1920 × 1080, 2560 × 1080, 1024 × 576, 844 × 390, 390 × 844, e mudando no meio. Movimento reduzido também |
| 17 Tela cheia, 18 Janela | Passaram no pacote de computador em Linux. **Windows não foi testado** |
| 19 Carregamento lento | Passou com o herói atrasado 5 s e com o herói que nunca chega |
| 20 Desempenho | Trabalho por quadro medido (abaixo). **Quadros por segundo não foram medidos**: não há placa de vídeo aqui |

| Desenhos por quadro (pior momento) | Baixa (teto 180) | Média (195) | Alta (280) |
|---|---|---|---|
| Floresta | 30 | 68 | 100 |
| Cidadela | 114 | 127 | 176 |
| Coração | 52 | 69 | 114 |

Três exibições seguidas terminam com a mesma memória de vídeo (39 geometrias, 11 texturas).

**Resto do jogo.** Tipos sem erro; 2 182 testes unitários passaram (22 desligados), 0 falharam; 17 medições de desempenho; versões web e playtest
compiladas; bateria de navegador com 27 passos: 26 passaram de primeira e o de playtest, que não conhecia a abertura, passou depois de adaptado
(24 de 24). Pacote de computador em Linux: 24 de 24 na parte da janela. Depois desses testes houve um último ajuste, no momento em que as frases
aparecem; os cenários 1 a 11, 13 a 16 e 19 foram repetidos com ele; 12, 17, 18 e 20 não.

## Arquivos

**Novos:** `src/data/opening.ts`, `openingScore.ts`, `ambience.ts`; `src/app/openingFlow.ts`, `openingShots.ts`, `openingDirector.ts`;
`src/audio/openingMusic.ts`, `ambience.ts`; `src/ui/opening.ts`, `opening.css`, `letters.ts` (gerado por `tools/wordmark.mjs`);
`tests/opening.test.ts`; `e2e/opening.mjs`, `opening-film.mjs`.

**Mudados:** `src/app/main.ts` (liga as peças e a ordem do arranque), `src/app/audioBinder.ts`, `src/audio/audio.ts`, `src/render/worldView.ts` e
`entities.ts` (câmera dirigida, cena sem marcas de jogo), `src/save/save.ts` e `envelope.ts` (um campo novo, sem migração), `src/ui/weave.ts`,
`menus.ts`, `i18n.ts`, `styles.css`, `context.ts`, `index.html`, `src/platform/desktop.ts`, `desktop/src/saveFiles.ts`, e os testes de aviso, playtest e
computador.

## Problemas encontrados e corrigidos

- **A versão Windows não compilava** desde o pedido das armas: um tipo do save puxava o jogo inteiro para dentro do programa da janela. Corrigido, com
  um teste que impede a volta.
- Numa máquina muito lenta, o preparo da música atrasava o nome até ele ser descartado. A imagem agora espera no máximo 1,2 s e a música entra depois.
- Os números de dano continuavam desligados na partida seguinte à abertura.
- A frase de cada mundo podia sumir antes de ser vista em telas grandes numa máquina lenta: agora ela segue o tempo da cena.
- O menu aparecia sobre o Coração da Prisão em vez do Lar.
- Um som interrompido antes de começar parava a sequência.
- A trilha da luta estava 14 dB acima da trilha da Floresta. A diferença caiu para cerca de 5 dB, por cálculo.

## Pendências

1. **Nome e marca do estúdio**: decisão do proprietário.
2. **Escuta.** Ninguém ouviu nada: trilha, costura, pano e ambientes foram verificados só por números. A música das partidas continua a antiga e, por
   isso, a passagem para o menu troca de timbre.
3. Quadros por segundo em placa de vídeo real, Windows e controle físico.
4. Pessoas assistindo pela primeira vez: se entendem a história e se 20 s é o tempo certo.
5. O nome KAIZZESCAPE desenhado com letras próprias não substitui a pesquisa de marca (`docs/compliance/`).

## Avaliação por especialidade

Nenhum agente separado foi executado. Uma só pessoa-máquina fez estas revisões em etapas, olhando os quadros e os testes. São opiniões de quem fez.

| Especialidade | Parecer | Fraqueza que ficou |
|---|---|---|
| Visual | O nome costurado e o pano são próprios deste jogo; nada parece modelo pronto | A Floresta vista do alto é bonita, mas Kaizz fica pequeno no primeiro segundo |
| Direção | Os três planos têm movimentos diferentes: descer, recuar na luta, aproximar da ameaça | Todos usam o ângulo do jogo; não há rosto nem plano baixo |
| Narrativa | Quatro frases, só com fatos da bíblia do universo | Não testado com quem não conhece a história |
| Som | Estrutura completa, sem cortes nem sobreposição | Sem escuta humana não dá para aprovar |
| Uso | Sempre há saída, visível, nos três tipos de controle | Quem atualizar o jogo verá a abertura uma vez, mesmo já conhecendo |
| Arquitetura | Estados puros e testados; o menu não depende da abertura | — |
| Desempenho | Dentro do teto em todos os planos | Sem medição real |
| Comercial | Nenhum material de terceiros novo | Falta a marca do estúdio |

**Conflitos resolvidos entre áreas.** Direção queria o ataque do rei; ele escondia a figura sob avisos de perigo, então ele só avança. O som queria
esperar a trilha pronta; o uso não aceita espera, então a imagem manda. O anel aos pés do herói ajuda a jogar e atrapalha a cena: some só aqui.

## Avaliação executiva

| Critério de aprovação | Situação |
|---|---|
| Identidade reconhecível | Atendido, na minha avaliação; falta a sua |
| Apresentação profissional, menu com acabamento | Atendido, na minha avaliação; falta a sua |
| Narrativa coerente | Atendido (só fatos já aprovados) |
| Música e efeitos integrados | Integrados; **qualidade não verificada** |
| Transições fluidas | Contínuas nos quadros gravados; fluidez em máquina real não verificada |
| Pular; saves preservados; resoluções; sem erros críticos | Atendido, com teste |
| Inicialização rápida | Atendido: da segunda vez em diante nada é acrescentado antes do menu |
| Qualidade para lançamento | **Ainda não**: depende da escuta, do estúdio e do Windows |
