# Som: o padrão, e o que ninguém ouviu

01/01/2027. **Nenhuma pessoa ouviu o som deste jogo.** Tudo abaixo foi medido, não aprovado.

| Regra | Como está | Prova |
|---|---|---|
| Cada mundo tem sua trilha, com calma, luta e chefe | Composta em código | `tests/soundtrack.test.ts` |
| Nenhum momento importante é mudo | Golpes, mortes, segredos, prêmios e telas têm som | `tests/soundtrack.test.ts`, `tests/threats.test.ts` |
| Cada elemento soa como a sua matéria | Três camadas: golpe, matéria e cauda | `src/audio/blastSounds.ts` |
| O aviso do chefe vem primeiro | A música recua 3 dB enquanto ele avisa | `tests/audio.test.ts` |
| Nunca estoura | Teto abaixo de −1 dBFS, com limitador | `tests/audio.test.ts` |
| Quem não ouve também joga | Mono, e 15 sons importantes escritos na tela com o lado | `tests/accessibility.test.ts` |

## O que falta, na ordem
1. **Uma hora sua com fone:** `npm run listen` grava cada mundo calmo, em luta e com o chefe, em arquivos na pasta `e2e/artifacts/listen`. Os outros sons, ouça jogando. Anote o que incomoda.
2. Repetir em caixas de notebook e TV.
3. Só então decidir sobre um músico e sobre o eco das salas, que não foi feito de propósito.
