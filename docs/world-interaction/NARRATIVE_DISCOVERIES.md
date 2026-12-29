# Descobertas narrativas

**Status:** IMPLEMENTADA, AGUARDANDO VALIDAÇÃO (Fase 7 do pedido "World Interaction & Secret Discovery Overhaul", §10).

## 1. O que o pedido sugere e onde cada coisa vive

| Sugestão (§10) | Resposta |
|---|---|
| Mensagens escondidas | Uma por mundo. A escrita só aparece quando o herói chega perto |
| Livros e registros | Um por mundo: contas do padeiro, livro dos metais, sorteio dos Regentes, livros atrasados, ficha de conserto |
| Objetos relacionados aos personagens | Um por herói. Quando o próprio herói o encontra, ele comenta, e a frase fica anotada |
| Ecos de acontecimentos antigos, entidades misteriosas | Um eco por mundo: alguém que tentou sair e não conseguiu (LORE_BIBLE §1: ecos são memórias de fugas) |
| Pequenos eventos com decisões | O eco pede uma resposta entre duas. A resposta muda o que ele faz e o que fica escrito. **Não paga nem cobra** |
| Câmaras ligadas aos chefes | A sala antes do chefe pode guardar um sinal dele. As câmaras secretas ganharam cena própria na Fase 2 |
| Descobertas que desbloqueiam páginas do códice | Cada capítulo de mundo ganha a página "Deixado pelo Caminho", preenchida pelo que foi achado |

O nome comum é **vestígio**. Não há códice, moeda, tela ou save novos: a página fica nas Crônicas, a decisão usa a tela de eventos e o registro é mais uma lista em `chronicles`.

**Coração da Prisão:** só tem a sala do chefe, então não tem vestígios.

## 2. Regras

- **R1.** Até dois vestígios por andar: um em uma sala do caminho ou de lado (80 % dos andares) e um na sala antes do chefe (70 %). Nenhum é necessário para nada.
- **R2.** Só aparece o que o perfil ainda não achou. O objeto de um herói volta uma vez para o seu dono, e nesse caso vem antes dos outros.
- **R3.** Ficam encostados em uma parede do fundo da sala, em chão alcançável, longe de portas, mercadorias, objetos, mecanismos e pontos de inimigos. Não ocupam o chão: ninguém esbarra neles.
- **R4.** Durante uma luta selada não aceitam comando e o eco some. Se a luta começa com um texto na tela, o texto sai. Apertar a tecla responde "Não há tempo de ler durante a luta".
- **R5.** O texto curto aparece embaixo, sem pausar o jogo. Só o eco abre uma tela, e só quando o jogador pede. Ir embora é sempre possível, e ele continua lá.
- **R6.** O que foi achado é escrito uma vez, sobrevive à morte, à saída e à volta de uma jornada aberta. A resposta dada a um eco não muda depois.
- **R7.** Não pagam, não custam e não mudam a jornada: mesma semente, mesmo andar, mesmos inimigos e prêmios.
- **R8.** Sorteio próprio (`traces`): nenhum outro sorteio do andar muda.

## 3. Critérios de aceite

1. Os 25 vestígios têm texto em inglês e português, curtos (até 45 palavras cada parte), sem frases proibidas pela LORE_BIBLE §7.
2. Em 200 andares por mundo, todo vestígio obedece a R3, e a mesma semente dá o mesmo lugar.
3. Uma expedição por vez, achando tudo o que aparece, completa a página de um mundo.
4. R4, R5, R6 e R7 têm teste.
5. Cada vestígio tem forma própria, filmada no jogo. A mensagem apagada e o eco presente se distinguem sem depender de cor.
6. Orçamento de desenho mantido (baixa 180, média 195).

## 4. O que foi feito

![Os 25 vestígios, um mundo por linha: mensagem, registro, objeto de herói, eco e sinal do chefe](imagens/vestigios.jpg)

![O texto na tela, a pergunta do eco, a página do livro com o que falta achar e a página completa](imagens/vestigios-telas.jpg)

| Parte | Onde |
|---|---|
| Lista e regras | `src/data/traces.ts` |
| Textos (inglês e português) | `src/narrative/chapters/*/text.*.ts`, campo `traces` |
| Lugar no andar | `src/world/traces.ts`, última etapa, sorteio próprio |
| Comportamento | `src/sim/traces.ts` |
| Formas | `src/render/traces.ts`, uma por vestígio, 2 a 4 desenhos cada |
| Som | `audio.trace(tipo)`: giz, página, metal, sopro ou nota grave, e duas notas finais iguais |
| Texto na tela | `src/ui/hud.ts` (`showSlip`), com o tempo ligado ao tamanho do texto |
| Pergunta do eco | a tela de eventos que já existia, sem custo nem efeito |
| Página do livro | `src/ui/chronicles/pages.ts` |
| Registro | `chronicles.traces`. Saves antigos continuam válidos, com a lista vazia |

**Como o jogador reconhece sem ler:** uma fita de livro pende sobre o que ainda não foi lido e some depois. A mensagem não tem fita até o herói se aproximar. Durante a luta, a fita e o eco desaparecem.

## 5. Critérios, um a um

| Critério | Resultado |
|---|---|
| 1. Textos | Teste automático |
| 2. Lugares em 200 andares por mundo | Teste automático |
| 3. Completar uma página | Teste automático |
| 4. R4 a R7 | Teste automático, mais teclas de verdade no navegador (`node e2e/trace-tour.mjs --flow`): ler, sair do eco, voltar, responder, recarregar a página |
| 5. Formas | As 25 filmadas e vistas no jogo |
| 6. Orçamento | 42 a 52 desenhos nas cenas filmadas, em qualidade média |

## 6. O que não foi verificado

- Ninguém ouviu os sons.
- Ninguém jogou. Não se sabe se os textos são curtos o bastante no ritmo real nem se dois por andar é a medida certa.
- Os textos foram escritos aqui e não passaram por revisão de outra pessoa.
- O texto na tela não foi testado com leitor de tela.

## 7. O que ficou de fora

- **Eventos com prêmio nos outros quatro mundos.** Mudariam a economia e precisam de autorização.
- **Vestígios no Coração da Prisão.** Só há a sala do chefe.
