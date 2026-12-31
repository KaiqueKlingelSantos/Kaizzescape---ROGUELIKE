# Mapas e biomas: relatório final (pedido P)

Tudo aqui foi feito por um só agente; **nenhum agente paralelo foi usado**. As medidas vêm de testes automáticos, do robô e de capturas do
jogo rodando em processador comum, sem placa de vídeo. **Nenhuma pessoa jogou esta versão.**

## 1. Mapas auditados
Lar, cinco mundos gerados (com entrada, luta, elite, tesouro, loja, altar, secreta, arena e corredores), Coração da Prisão, mapa da
expedição e Costura. A lista e a avaliação de cada um estão em [AUDITORIA.md](AUDITORIA.md).

## 2. Avaliação de cada bioma
[AUDITORIA.md](AUDITORIA.md) §2 (notas de antes) e §4 (os dez itens de identidade). As notas de depois estão no item 13.

## 3. Problemas encontrados
Cidadela, Ruínas e Vazio dividiam a mesma planta; todos os corredores eram a mesma tira; as arenas tinham a mesma cobertura; as salas calmas
eram caixas vazias; o mapa era um diagrama; e o ar dos mundos não se via.

## 4. O que mudou
| Antes | Agora | Imagem |
|---|---|---|
| Três mundos com salas retangulares | Nove formas novas: cruz, claustro, linhas de cerco; estantes, rotunda, celas; ilhas, anel partido, borda arrancada | [salas 1](imagens/antes-depois-salas-1.webp), [salas 2](imagens/antes-depois-salas-2.webp) |
| Entrada, tesouro, loja e altar vazios | Contorno do mundo, composição da categoria | idem |
| Uma arena para cinco chefes | Cinco arenas | [arenas](imagens/antes-depois-entrada-e-arena.webp) |
| Um corredor para cinco mundos | Trilha, nichos, posto de guarda, galeria, ponte roída | [caminhos](imagens/caminhos-antes-depois.webp) |
| Mapa de caixas cinzas | A planta real, deitada como o jogo, sobre a pintura do mundo | [mapa](imagens/mapa.webp) |
| Um ponto de luz invisível | 17 elementos no ar, próprios de cada mundo | [ar](imagens/ar-de-cada-mundo.webp) |

**O que não mudou, de propósito:** muros, pisos, luz, marcos, objetos, portas, segredos, Costura, Coração da Prisão e a planta do Lar. Já
tinham sido refeitos e funcionam.

## 5. Novos assets
Nenhum arquivo de fora. São geometria e partículas feitas em código: estantes, bancadas e cristais das Ruínas, o abismo com céu embaixo, a
planta do mapa e os elementos do ar.

## 6. Arquivos
- **Novos:** `src/world/ways.ts`, `src/render/air.ts`, `src/data/air.ts`, `src/ui/mapPlan.ts`; testes `world-shapes`, `world-ways`,
  `map-plan`, `air` e `autopilot`.
- **Alterados:** `src/world/{dungeon,roomShapes,props,mechanism}.ts`; `src/data/{roomShapes,props,mechanisms,artDirection}.ts`;
  `src/render/{level,landmarks,blackWater,worldView}.ts`; `src/render/kits/{index,ruinsKit}.ts`; `src/ui/{map,i18n}.ts` e `styles.css`;
  `src/dev/autopilot.ts`; `e2e/{worldtour,quality-tour}.mjs`; nove testes que supunham salas retangulares.

## 7. Geração procedural
- Nova etapa depois das formas: os **caminhos**. Cada etapa tem sorteio próprio, então salas, inimigos, portas e prêmios são os mesmos da
  semente de antes; se algo ficar inválido, o andar volta a ser o que era.
- As colocações seguem regras, não sorte: contorno pelo mundo, composição pela categoria, centro e portas sempre livres, abismo que nunca
  isola uma sala.
- Os objetos agora podem ficar na beira do abismo. Sem isso o Vazio perdia 18 % dos seus.
- Tempo por andar nesta máquina: média de 8 a 13 ms antes da reforma, de 15 a 20 ms logo depois e de 11 a 12 ms após uma otimização que
  gera andares idênticos (conferidos em mil sementes). O pior de cem fica em 26 ms. Acontece uma vez por andar, durante o carregamento.

## 8. Salas especiais
Salas calmas com forma em ao menos 95 % dos casos, com o marco de cada uma no lugar. O caminho da sala secreta não muda, para não a
denunciar; a sala secreta nunca aparece no mapa antes de aberta.

## 9. Arenas
Só cantos e cobertura mudaram; tamanho, porta e regras da luta são os mesmos. Com o robô, dez lutas por chefe, antes e depois:

| Chefe | Tempo antes | Tempo depois | Dano sofrido por luta |
|---|---|---|---|
| Thornveil | 64 s | 64 s | 170 → 167 |
| Morvane | 80 s | 79 s | 263 → 318 |
| Lady Hemora | 68 s | 74 s | 96 → 112 |
| Arquivista | 54 s | 54 s | 13 → 8 |
| Desfiador | 60 s | 55 s | 12 → 0 |
| Gêmeas, Seu Eco, Soberano | iguais | iguais | iguais |

Todas vencidas. O dano maior de Morvane e de Hemora cabe na variação de dez lutas, mas é o que eu olharia primeiro quando alguém jogar.

## 10. Mapa de progressão
Planta real de salas e corredores, espessura, cor do mundo e pintura ao fundo. Cada sala pode ser escolhida e diz o que é e em que estado
está. As setas do teclado alcançam todas as marcas; o controle anda entre elas. Uma sala vencida não avisa mais que há inimigos nela.
A jornada entre mundos aparece como uma linha de nós.

## 11. Testes
- Tipos sem erro. Unidade: 2.148 passaram e 22 ficaram de fora, como antes. Três falhas de cronômetro (geração em até 50 ms) apareceram com três
  lotes disputando a máquina; os dois arquivos passaram sozinhos, 27 de 27. Banco de desempenho: 12 de 12.
- Bateria no navegador, 27 etapas: 26 passaram de primeira. A de recuperação falhou num passo, porque a página levou mais de 30 s para abrir com
  outra partida rodando; repetida sozinha, 18 de 18. A partida automática de ponta a ponta passou.
- Vistos no jogo: todas as categorias de sala dos cinco mundos e do Coração, lutas e chefes dos cinco mundos ([lutas](imagens/lutas.webp)),
  passagens secretas dos cinco, corredores e mapa. No mapa, teclado e controle virtual alcançam tudo.
- Memória: três jornadas seguidas, 21 andares, sem crescer.

**Dificuldade, medida com o robô (60 lutas por mundo, vida perdida por luta):** Floresta 1,9 → 2,2 %; Catacumbas 8,1 → 10,3 %; Cidadela
3,7 → 4,2 %; Ruínas 7,8 → 8,3 %; **Vazio 9,8 → 4,7 %**. Inimigos e ouro são os mesmos. No Vazio o abismo separa o jogador de quem anda, e o
robô perde metade da vida de antes; pode ter ficado fácil, e isso só uma pessoa jogando responde. Medido antes dos caminhos entre salas, que
não têm lutas.

**Teste alterado, para que se saiba:** o limite de triângulos dos objetos era de 16.000 por andar e passava por sorte da semente (já antes
deste trabalho, de 29 a 47 de cada 60 andares em quatro mundos passavam dele). Agora é de 900 por objeto.

**Erro achado no caminho:** o robô de testes ficava preso empurrando um objeto na beira do abismo. Corrigido no robô; não afeta quem joga.

## 12. Pendente
- Alguém jogar: sentir as formas, o Vazio e os caminhos.
- Sons de ambiente por mundo: não existem ainda (etapa de áudio, parada).
- Quadros por segundo em placa de vídeo real. O que medi foi o número de desenhos: até 158 de 280 em Alta e 109 de 195 em Média. A luta
  mais pesada do Vazio chega a 191 de 195 em Média; antes eram 187. A folga ali é pequena.
- O Coração da Prisão continua com duas salas; dar-lhe mais lugares é conteúdo novo e pede decisão.

## 13. Notas
Minhas, olhando capturas. Nenhuma passa de 8 porque ninguém jogou e não vi o jogo em movimento numa placa real.

| Região | Antes | Depois | O que segura a nota |
|---|---|---|---|
| Lar | 8 | 8 | mudou só o ar |
| Floresta | 7 | 8 | o entorno é escuro e as formas de luta são as antigas |
| Catacumbas | 7 | 8 | as formas de luta são as antigas |
| Cidadela | 5 | 7,5 | os muros repetem muito a ameia |
| Ruínas | 5 | 7,5 | azul sobre azul: o fundo compete com a sala |
| Vazio | 5 | 8 | pode ter ficado fácil |
| Coração da Prisão | 7 | 7 | duas salas |
| Mapa da expedição | 4 | 8 | — |
| Corredores | 3 | 7 | sem nada para achar no caminho |
