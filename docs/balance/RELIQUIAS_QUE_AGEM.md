# Relíquias que mudam a jogada (BLD-1)

Pilar: liberdade de criar magias, e cada jornada diferente. Situação no fim deste documento.

## 1. Problema

Auditoria (`docs/quality-transformation/FULL_GAME_AUDIT.md`, BLD-1): das 42 relíquias, nenhuma muda o que o jogador faz. Todas são
números. Uma relíquia de chefe, o maior prêmio de um andar, pede a mesma jogada de antes com o número maior.

## 2. Proposta

Doze relíquias (29 %) ganham um **feito**: uma regra curta ligada a algo que o jogador faz. Os números que elas já davam ficam.
Começa pelas oito de chefe; as outras quatro cobrem as raridades que aparecem cedo.

| Relíquia | Feito | O que muda na jogada |
|---|---|---|
| Coração de Espinhos (chefe) | Esquivar através de um inimigo o enraíza por 1,2 s. | A esquiva vira ataque de controle |
| Selo do Guardião do Tear (chefe) | Quando o Tear termina de recarregar, um sino soa: 15 de dano e um empurrão a 3 m. | Vale estar perto na hora certa |
| Bigorna Estelar (chefe) | Uma estrela cai sobre o inimigo que perde o equilíbrio: 30 de dano a 1,8 m. | Vale quebrar o equilíbrio |
| Manto Espectral (chefe) | A esquiva desfaz os projéteis inimigos que toca; cada um devolve 3 de mana. | Vale esquivar para dentro dos tiros |
| Graal Carmesim (chefe) | A cura que sobra enche o Graal; cheio (30), o próximo lançamento derrama 40 de dano a 3 m. | A cura com vida cheia passa a valer |
| Núcleo Prismático (chefe) | Um crítico passa os efeitos do alvo ao inimigo mais próximo, a até 4 m. | Vale concentrar efeitos em um alvo |
| Bússola do Vazio (chefe) | Um inimigo que cai puxa os outros, a até 4 m, para onde caiu. | A ordem das mortes monta o grupo |
| Coro do Eco (chefe) | A esquiva repete o último lançamento, de onde você saiu, com 60 % da força. | Fogo cruzado |
| Coração de Brasa (incomum) | A esquiva deixa um rastro em chamas por 1,5 s. | O caminho da esquiva importa |
| Treliça de Geada (incomum) | Inimigos gelados estilhaçam ao cair: 16 de dano de Gelo a 2,4 m. | Vale gelar o grupo antes |
| Coração de Titã (comum) | Ser ferido empurra os inimigos próximos. | Alívio ao errar no corpo a corpo |
| Voto de Cinzas (amaldiçoada) | Derrubar um inimigo com um crítico devolve uma carga de esquiva. | Paga a carga que a relíquia tira |

Nenhum repete uma virtude de arma ou peça (`data/gear.ts`), um traço de herói ou uma sinergia. Os vizinhos mais próximos:
a peça da fenda **puxa** no começo da esquiva (o Coração de Espinhos prende quem foi atravessado); a Âncora do Anoitecer engole
tiros com **explosões** (o Manto, com o corpo); o Espelho de Cinzas queima o caminho de uma **lança** (o Coração, o da esquiva).

## 3. Regras

1. Um feito não dispara outro do mesmo tipo sem fim: cada um tem pausa própria ou só pode acontecer uma vez por inimigo.
   O estilhaço espera 0,12 s, então uma fila de inimigos gelados cai em onda, e cada um só cai uma vez.
2. O dano de um feito usa o dano do herói (`damageMul` e o do elemento), não dá crítico e não abala o equilíbrio.
3. Efeitos que tiram o controle (congelado, atordoado, enraizado) não passam pelo Núcleo. O enraizamento respeita a resistência a
   controle e a pausa do próprio alvo, chefes inclusive.
4. Tiros de chefe não são desfeitos (mesma regra da Âncora do Anoitecer).
5. Determinístico. Sem a relíquia, nenhum sorteio, número ou evento muda.
6. Nada novo no save: a relíquia já é guardada; pausas e o Graal recomeçam no andar.
7. Chances de queda, preços e raridades não mudam.

## 4. O que se vê, ouve e lê

Cada feito tem um movimento próprio no mundo e um som curto, mais baixo que magias e avisos. O nome da relíquia aparece no mundo,
no máximo uma vez a cada tanto, como nas sinergias, e a ficha dela pisca no HUD. O Graal cheio deixa a ficha acesa. Nenhum desenho
cobre avisos de perigo; "Reduzir clarões" vale para todos.

## 5. Critérios de aceite

- [x] Doze de 42 relíquias com feito (≥ 25 %), um teste ou mais para cada, visto falhar antes.
- [x] Sem relíquia de feito, o mundo é idêntico ao de antes, tique a tique (os testes de semente continuam passando).
- [x] Números medidos antes e depois (`probe:balance -- relics`); nenhuma relíquia de chefe passa de 1,40 de dano médio, o teto de
      hoje (Coroa Faminta 1,39), e o portão do Tear continua passando.
- [x] Texto em inglês e português na carta, com os números lidos dos dados (teste).
- [x] Pista visual e som para cada feito, vistos em filme do jogo; som: escuta humana pendente.
- [x] Zero alocação por quadro no caminho comum (`perf.bench`).

## 6. Situação: implementada, aguardando validação

Código: `src/sim/deeds.ts` (regras), `DEED_RULES` em `src/data/relics.ts` (números), `src/data/relicVfx.ts` (aparência). Testes:
`tests/relic-deeds.test.ts` (18). Filme: `node e2e/deed-tour.mjs --out <pasta> [--biome crimson_citadel] [--reduce]`.

![Os feitos na Floresta, na Cidadela com clarões reduzidos e no Vazio](img/feitos-das-reliquias.jpg)

**Medido, por robô.**
- Bonecos de treino (`probe:balance -- relics`): dano médio igual ao de antes, menos Selo do Guardião 1,06 → 1,07 e Núcleo
  Prismático 1,14 → 1,17. A maior de chefe é a Bigorna, 1,34. Os bonecos não caem nem perdem o equilíbrio, então não mostram a
  maior parte dos feitos.
- Expedições em pares, com e sem o feito (`probe:balance -- deeds-kaizz deeds-brann deeds-sefa`, Catacumbas e Cidadela, 20 pares por
  relíquia e herói): o tempo por inimigo muda no máximo cerca de 6 % (Coro do Eco com Kaizz, 2,72 → 2,59 s), a vida perdida por
  minuto quase não muda, e as vitórias variam dentro do acaso de 20 partidas.
- O robô não joga para o feito: não esquiva para dentro dos tiros nem escolhe quem cai primeiro. O ganho de quem joga assim só
  aparece com pessoas.

**Visto.** Doze na Floresta; Selo, Bigorna, Manto e Graal na Cidadela com "Reduzir clarões"; Treliça, Bússola, Coração de Espinhos
e Núcleo no Vazio; a ficha do Graal cheio no HUD; três cartas em português a 1280 × 720 e 844 × 390, sem texto cortado. Não filmados:
os outros mundos e os outros heróis.

**Limites conhecidos.** A Bússola é violeta sobre violeta no Vazio e se lê pouco ali. O nome da relíquia às vezes encosta no número
do dano. Coração de Espinhos e Manto continuam as mais fracas entre as de chefe, em dano. Ninguém jogou nem ouviu os sons.
