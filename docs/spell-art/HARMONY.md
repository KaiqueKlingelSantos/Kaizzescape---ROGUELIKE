# Regras de harmonia das cores

Fonte única: `src/data/harmony.ts`. Testes: `tests/harmony.test.ts`. Só aparência: nenhuma regra do jogo lê esse arquivo.

## Um elemento: cinco papéis
**Principal** (dá o nome), **secundária** (o lado na sombra), **apoio** (a matéria: carvão, pedra, casca, latão), **luz** (o que
ele joga nas coisas) e **contraste** (o escuro onde ele se apoia). A luz é pálida; a cor fica na matéria.

## Dois elementos: uma terceira coisa
1. **O último elemento lidera.** Dá a forma, o movimento e a cor principal, da mão do herói ao resto no chão.
2. **O outro vive dentro dele** como veio: rachadura, folha, bolha, letra. Tem 72 % da cor original e sempre uma
   diferença mínima de tom, para não sumir quando as cores são próximas.
3. **Onde os dois se tocam corre a energia da união**: uma cor própria do par, diferente da dos dois. Ela também tinge a luz.
4. **Restos com movimento próprio**: vapor que sobe, brasa que cai, letra em órbita. Poucas peças, uma por par.
5. **No máximo três famílias de cor** na mesma magia.

As 45 uniões têm uma ideia escrita ao lado da cor (ex.: gelo e sangue, "granadas: sangue que congelou ao cair"; luz e
sombra, "um eclipse: ouro em volta de nada"). As reações usam a mesma cor da união de seus dois elementos.

## Limites
- Brilho estourado só no miolo mais quente e por um instante.
- Texto e linha fina usam `inkOf`, a mesma cor clareada até ser legível.
- Um par novo precisa de uma linha em `UNIONS`; o teste falha sem ela.
- Tudo é calculado uma vez; nada é criado durante o combate.
