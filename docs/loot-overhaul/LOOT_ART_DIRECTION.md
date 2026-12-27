# Direção de arte dos espólios

Vale junto com `PILOTO.md` §3 e §4 (formas aprovadas pelo dono) e `EXPANSAO.md` (baús). Aqui fica o que esta rodada acrescentou.

## 1. Regra

O item tem a **mesma forma e a mesma cor nos seis mundos**: reconhecer num relance vem primeiro. O mundo aparece no que se solta em volta dele.

## 2. Ouro em três tamanhos

| Tamanho | Quantia | Na tela | Som |
|---|---|---|---|
| Punhado | até 13 | poucas moedas, queda curta e fechada | só as moedas batendo |
| Bolsa | 14 a 39 | grupo espalhado em arco, com cacos do mundo | um chacoalhar curto |
| Tesouro | 40 ou mais | pilhas e moedas soltas abrindo mais longe, estouro de faíscas, cacos; o contador dá um salto maior | peso grave, moedas escorrendo |

As moedas soltas são só imagem: o valor está nas pilhas que elas seguem. São as primeiras a sumir quando o chão está cheio.

## 3. O mundo em volta

| Mundo | O que se solta | Movimento |
|---|---|---|
| Floresta | folhas dobradas | sobem e descem balançando |
| Catacumbas | lascas claras de osso | sobem e afinam, sem peso |
| Cidadela | escamas de armadura com rebite | caem rápido, quicam uma vez e ficam |
| Ruínas | triângulos com um ponto aceso | entram numa roda e giram |
| Vazio e Prisão | cubos partidos | vêm de fora, são puxados e somem antes de chegar |

Duram 1,15 s. Um item parado que o herói pode usar solta poucos, menores, a cada 3,6 s. Dados em `src/data/lootTheme.ts`, formas em `src/render/lootHusks.ts`.

## 4. Elite e chefe

- **Elite:** uma coluna de luz curta e uma roda de faíscas onde ele caiu.
- **Chefe:** o corpo se desfaz primeiro; 1 s depois sobe uma coluna alta e o ouro sai dela. A saída abre em seguida (1,6 s, como antes). O jogador nunca perde o controle.

## 5. Limites

Nada pisca mais de uma vez por prêmio, e "Reduzir flashes" tira o clarão. As cores de perigo dos inimigos não são usadas em espólio.
