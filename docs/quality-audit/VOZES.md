# Vozes: chefes, Garrow Vane e Sel Marrow (etapa O4: NAR-2 e BOS-3)

**Problema.** A história mora no livro. Nenhum chefe fala; Garrow e Sel têm uma frase fixa cada e não reagem a nada. Quem pula o livro não conhece ninguém.

**Proposta.** Frases curtas, escritas, na hora em que algo acontece. Sem áudio de voz: isso depende de elenco e de dinheiro, e é decisão do dono.

## Regras

1. Nada para o jogo, tira o controle ou pede um botão. A frase some sozinha: 2 s, mais um tempo de leitura pelo tamanho.
2. Na luta, ela fica embaixo, no lugar das dicas. Se uma dica precisa aparecer, a dica ganha.
3. A frase espera o cartão do chefe sair, para não disputar o olhar com ele.
4. No máximo 90 letras em cada língua.
5. Segue o guia de escrita da `LORE_BIBLE.md` §7: o que a pessoa ama vem antes do que ela faz; nada de fraqueza, golpe ou regra que a luta não tenha; nada de "mal antigo", "destino", "escolhido".
6. Pronomes já decididos: Morvane, o Arquivista e o Desfiador falam sem gênero, e ninguém supõe o gênero de Kaizz, Vessa ou Orin.
7. A escolha é por regra, não por sorteio: a mesma situação dá a mesma frase, e a contagem de jornadas faz as frases se alternarem.

## Quando um chefe fala

| Momento | Quando |
|---|---|
| `meet` | primeira vez diante dele |
| `again` | já se viram e o chefe nunca caiu |
| `rematch` | o chefe já caiu antes |
| fala para um herói | na primeira vez com quem tem história com o chefe; depois, uma jornada sim, outra não |
| `phase2`, `phase3` | ao mudar de fase |
| `snuffed`, `relit` | só as Gêmeas: uma se apaga, uma volta |
| `fall` | quando o chefe cai |
| `win` | na tela de derrota, se foi o chefe que derrubou o herói |

## Quando Garrow e Sel falam

Pela ordem: a primeira visita; quem derrubou o herói na última jornada; ter escapado; três derrotas seguidas; derrota ou vitória comum. Depois, o herói presente, já ter comprado tudo ou não poder comprar nada, e conversa solta. Cada visita diz a próxima frase da lista; uma jornada nova recomeça pela notícia. Comprar muda a frase na hora.

A frase fixa de cada tela continua lá: ela explica para que a tela serve.

## Critérios de aceite

- Pelo menos 6 frases por chefe e 20 por personagem, com condições, em inglês e português (`tests/voices.test.ts`).
- Toda condição prevista é alcançável e dá frase; nenhuma lista fica vazia.
- Na luta real, a frase aparece, não cobre o herói e some sozinha (visto no jogo).
- Save antigo continua válido: o registro da jornada ganha um campo opcional, `by` (quem derrubou).

## Para a revisão do dono

Os textos usam só fatos já escritos na `LORE_BIBLE.md`. Os poucos detalhes novos, todos pequenos, estão listados lá em §5.8.
