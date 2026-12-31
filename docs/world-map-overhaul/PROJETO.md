# Mapas e biomas: projeto (pedido P)

Parte do que já existe: materiais, luz, marcos por sala, objetos e limites de cada mundo foram refeitos na reforma visual
(`docs/visual-overhaul/`). O que falta é **arquitetura**: ver `AUDITORIA.md`.

## 1. Regra da casa
Cada mundo constrói de um jeito, e o jeito muda como se luta. Nenhuma forma é usada em dois mundos.

| Mundo | Verbo | Formas das salas de luta | O que a forma muda na luta |
|---|---|---|---|
| Floresta | cresce por cima | clareira, bosque, raiz, recôncavo (prontas) | linhas de visão entre troncos |
| Catacumbas | responde | nave, abside, cripta alagada (prontas) | corredores, funil, chão que custa |
| **Cidadela** | cobra | **salão em cruz**, **claustro**, **linhas de cerco** | esquinas para quebrar cerco; arcada em volta de um pátio; defesa em zigue-zague |
| **Ruínas** | registra | **corredores de estantes**, **rotunda**, **celas de estudo** | corredores longos para feixes; anel com quatro entradas; nichos nas paredes |
| **Vazio** | desfia | **ilhas**, **anel partido**, **borda arrancada** | abismo que a magia atravessa e o pé não: a esquiva vira caminho |
| Prisão | segura | duas salas desenhadas à mão | não muda |

## 2. As nove formas novas
**Cidadela**
- **Salão em cruz (`crosshall`):** blocos de muralha ocupam os quatro cantos; a sala vira uma cruz de quatro braços.
- **Claustro (`cloister`):** pilares a dois passos das paredes, em volta de um pátio livre; peitoris fecham alguns vãos.
- **Linhas de cerco (`siege`):** dois peitoris, um de cada lado do centro, cada um preso a uma parede oposta. Atravessar é um S.

**Ruínas**
- **Corredores de estantes (`stacks`):** fileiras longas de estantes, com passagens cruzadas.
- **Rotunda (`rotunda`):** cantos cortados em diagonal e um anel de bancadas com aberturas, em volta de um centro livre.
- **Celas de estudo (`carrels`):** divisórias saem das duas paredes longas e formam nichos.

**Vazio** (abismo: `Tile.Rift`. Quem anda não pisa, quem voa passa, a magia e a vista passam, a esquiva cruza)
- **Ilhas (`islands`):** dois canais cortam a sala em três pedaços, ligados por pontes.
- **Anel partido (`brokenring`):** um fosso em volta do centro, com pontes.
- **Borda arrancada (`torn`):** o vazio comeu pedaços da borda; a sala tem contorno de caco.

## 3. Critérios de aceite
1. Mesmas etapas, sementes e regras de segurança das formas prontas (`docs/world/PROCEDURAL_GENERATION.md` §4): centro livre, chegada das
   portas livre, tudo alcançável a pé, ao menos seis pontos de surgimento; se não couber, a sala fica como era.
2. Com as formas desligadas, os andares são idênticos aos de antes (somas de verificação de 500 sementes por mundo).
3. Grafo, tamanhos, portas, recompensas e inimigos de cada onda não mudam.
4. Ao menos 95 % das salas de luta com forma; cada forma em ao menos 20 % delas; de 70 a 95 % do chão pisável.
5. O abismo permanente nunca separa a sala, nunca encosta em porta e ninguém nasce nele.
6. Geração abaixo de 50 ms no percentil 99. Desenho dentro dos tetos por qualidade.
7. Dificuldade medida antes e depois com o robô; mudança grande é registrada e explicada.
8. Cada forma vista no jogo real, com luta acontecendo.

## 4. Mapa da expedição
- **Planta real:** sala visitada mostra a forma que tem, com obstáculos e perigos; corredor é o corredor de verdade.
- **O mapa deita no chão do mundo:** visto do ângulo do jogo, com espessura, nas cores do bioma e sobre a pintura dele.
- **Cada sala é um lugar que se escolhe** com mouse, teclado ou controle; embaixo, o que ela é e em que estado está.
- **A jornada** aparece como nós numa linha: mundos vencidos, o atual e os que faltam.
- Nada escondido se revela: a sala secreta e o caminho dela só aparecem depois de abertos.
- O minimapa usa a mesma planta.

## 5. Arenas dos chefes
Hoje todas são o mesmo quadrado de 22 × 22 com quatro blocos nos mesmos lugares. Só os **cantos, fora do círculo de luta**, e o **desenho
da cobertura** mudam. Tamanho, porta, posição do chefe e regras da luta ficam.

| Arena | Cantos | Cobertura |
|---|---|---|
| Thornveil (`rootring`) | arredondados pela mata | troncos em arco, três por canto |
| Morvane (`belfry`) | capelas em degrau | muretas de túmulo com uma coluna na ponta |
| Lady Hemora (`throneward`) | torres quadradas | peitoris em ângulo, voltados para o centro |
| Arquivista (`observatory`) | cortados na diagonal | cristais em triângulo (o feixe continua a refletir neles) |
| Desfiador (`unmoored`) | arrancados pelo abismo | pilares partidos |
| Soberano Oco | sala desenhada à mão | não muda |

**Aceite:** nada a menos de 11 passos do centro muda além da cobertura; de 10 a 20 casas de cobertura (hoje 16), todas entre 6,5 e 11 passos;
arena sempre inteira a pé; tempo de luta e vitórias do robô medidos antes e depois.

## 6. Salas calmas
Entrada, tesouro, loja e altar eram retângulos vazios em todos os mundos (medido em 200 sementes por mundo: nenhum obstáculo). Os marcos
de parede já diferem; a planta passa a diferir também.

- **O contorno é do mundo:** a mata arredonda (`glen`); as Catacumbas fazem degraus (`chapel`); a Cidadela põe torres quadradas
  (`guardroom`); as Ruínas cortam na diagonal (`cabinet`); o Vazio come os cantos (`flotsam`).
- **A composição é da categoria:** tesouro é um cofre de cantos fundos; altar tem quatro colunas em volta; entrada é um saguão de cantos
  médios; loja quase não perde chão, porque as mercadorias precisam dele.
- As paredes do fundo guardam ao menos seis passos livres: é onde fica o marco da sala.

**Aceite:** ao menos 95 % das salas calmas com forma; o centro e as mercadorias alcançáveis; o marco principal de cada sala continua lá.

## 7. Caminhos entre salas
Medido na auditoria: em todos os mundos o corredor era a mesma tira de três casas. Cada mundo ganha um modo de andar entre salas.

| Mundo | Caminho | Por quê |
|---|---|---|
| Floresta (`trail`) | margens irregulares, ora mais largas | trilha gasta pelos passos, não obra |
| Catacumbas (`niches`) | nichos aos pares, de três em três casas | parede de sepulturas |
| Cidadela (`post`) | um alargamento quadrado no meio | posto de guarda: passagem vigiada |
| Ruínas (`gallery`) | galeria atrás de uma fila de cristais, no trecho mais comprido | corredor de biblioteca iluminado |
| Vazio (`bridge`) | beiradas roídas pelo abismo, ora de um lado, ora de outro | ponte que se desfaz |
| Coração da Prisão | desenhado à mão | não muda |

**Regras:** o caminho nunca fica com menos de duas casas livres lado a lado; nada muda a menos de duas casas de uma porta; a parede entre o
caminho e qualquer sala ou outro caminho continua de pé; o caminho da sala secreta não muda (denunciaria o segredo).

**Aceite:** ao menos 90 % dos andares com caminho próprio em cada mundo; mil andares por mundo válidos; mesma semente, mesmo andar; salas,
inimigos e prêmios idênticos aos do andar sem os caminhos.

## 8. O ar de cada mundo
Medido na auditoria: folhas, brasas, poeira e páginas não existiam. Os sete ambientes soltavam o mesmo ponto de luz, com outra cor.

| Mundo | No ar | Além do chão |
|---|---|---|
| Floresta | folhas que caem de lado no vento; vaga-lumes que vagueiam | vaga-lumes |
| Catacumbas | luzes de vela que sobem devagar; pó parado | névoa rasa sobre o abismo |
| Cidadela | brasas que sobem depressa; cinza que desce | fumaça dos braseiros |
| Ruínas | páginas soltas que planam; pó de glifo que sobe em linha reta | páginas |
| Vazio | lascas de pedra que sobem sem peso; pó de estrela parado | lascas |
| Coração da Prisão | fiapos de fio que descem; pó | névoa escura |
| Lar | faíscas do fogo; fiapos | fiapos |

**Regras:** as mesmas partículas e o mesmo teto por qualidade, nenhum desenho a mais; durante a luta o ar cai à metade; nada maior que
0,4 m sobre o chão (os pontos antigos tinham 0,06 m, três pixels: ninguém os via); nenhuma cor perto do vermelho e do rosa dos avisos inimigos; fumaça e névoa nunca sobre o chão de luta; nada pisca.

**Aceite:** cada mundo com ao menos dois elementos, e nenhum par de mundos com o mesmo conjunto de forma e movimento; no máximo 110 partículas
de ar vivas (de 2.500 na Baixa a 8.000 na Ultra); nenhuma alocação por quadro; visto no jogo real em todos os mundos.
