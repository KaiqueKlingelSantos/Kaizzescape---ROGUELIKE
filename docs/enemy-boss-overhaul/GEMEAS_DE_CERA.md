# As Gêmeas de Cera, Brasa e Sebo: especificação

**Status:** IMPLEMENTADA, AGUARDANDO VALIDAÇÃO do dono · Etapa 6. Base: `FULL_COMBAT_AUDIT.md` §6.4 e a história em `docs/chronicles/LORE_BIBLE.md`.

## 1. A ideia

Duas velas da mesma vigília, que juraram não se apagar uma antes da outra. Hoje são dois inimigos que dividem a sala sem se notar. Passam a ser
**uma luta contra uma dupla**: Sebo muda o chão, Brasa acende o que Sebo deixou. A pergunta ao jogador é **"entre quem você está?"**.

**A regra que une tudo:** *a cera protege do fogo por um instante e depois estoura.* Qualquer fogo de Brasa que toca um muro de Sebo o acende. O muro
continua de pé por 0,9 s, com chamas em cima e a faixa de perigo no chão, e então estoura. O mesmo muro é prisão, escudo e bomba.

| Quem | Papel | Corpo |
|---|---|---|
| **Brasa** | pressão de longe: jato, cuspe, a volta da vela | rápida, inquieta, fica a 4 a 7,5 m |
| **Sebo** | peso de perto: muro, queda, derrame, corredor | lenta e larga, **vem para cima** (1,5 a 4 m) |

| Fase | O que muda |
|---|---|
| 1. Cada uma no seu lugar | uma fala, a outra espera: **nunca as duas preparam golpe ao mesmo tempo** |
| 2. A dupla | **o corredor**: Sebo ergue dois muros ao seu lado e Brasa sopra pelo meio |
| 3. A vigília | de costas no centro; **a volta da vela**: o jato de Brasa dá uma volta inteira e só a cera de Sebo esconde você |

## 2. Os golpes

| Golpe | De quem | Tipo | Aviso | Como se responde | Dano | Fases |
|---|---|---|---|---|---|---|
| Jato de fogo | Brasa | feixe que varre | 0,75 s | sair do leque ou pôr cera no meio | 12 (igual) | 1 a 3 |
| Cuspe | Brasa | projétil | 0,6 s | andar de lado; acende muros | 8 (igual) | 1 a 3 |
| Muro | Sebo | terreno | 0,9 s | usar como escudo e **sair de perto quando acender** | 0; aceso, 10 | 1 a 3 |
| Queda | Sebo | físico, de perto | 0,85 s | afastar-se | 16 (igual) | 1 a 3 |
| **Derrame** (novo) | Sebo | físico, com deslocamento | 1,0 s, círculo **onde ela vai cair** | sair do círculo; ela fica com o núcleo à mostra | 18 | 1 a 3 |
| **Corredor** (novo, em dupla) | as duas | terreno + feixe | 1,1 s para os muros e depois 0,75 s do jato | sair por uma das pontas, sempre abertas | 0; o jato, 12; muro aceso, 10 | 2 |
| **A volta da vela** (novo, especial) | as duas | feixe que dá a volta | 1,4 s: começa **do lado oposto a você**, numa linha marcada; três anteparos de cera sobem | esconder-se atrás da cera, correr junto do centro ou esquivar através do feixe | 14, uma vez | 3 |

**Por que só três golpes novos:** a queda nunca acontecia porque Sebo fugia do jogador. O derrame a aproxima. Os outros dois existem para que uma precise da outra.

## 3. Justiça

- Uma prepara, a outra espera. A exceção é o corredor, e o jato só começa depois que os muros subiram.
- Muro aceso avisa por 0,9 s com faixa do tamanho exato do estrago (2 m) e acerta no máximo uma vez.
- Os anteparos cobrem o jato inteiro: ele passa por eles em menos tempo do que levam para estourar.
- Se uma está apagada, a outra não usa os golpes em dupla.
- A regra de apagar as duas em 5 s **não muda**. Passa a ser visível: cinco chamas em fileira acima da que se apagou, uma acende por segundo.

## 4. Imagem, som e fim

- Muro aceso: uma fileira de chamas de vela que cresce até estourar. Cinco luzes contam a volta da irmã.
- Som: Brasa é sopro e estalo; Sebo é borbulha e peso molhado. As duas juntas formam um intervalo só.
- Fim: as duas chamas sobem juntas, se enrolam e se apagam **no mesmo instante**. O juramento foi cumprido.

## 5. Critérios de aceite

1. As duas nunca estão em preparação ou golpe ao mesmo tempo.
2. Fogo de Brasa num muro o acende uma única vez; 0,9 s depois ele cai, acerta quem está a até 1 m da linha e não acerta quem está a 2 m.
3. O corredor deixa as duas pontas abertas, e o jato só começa com os muros de pé.
4. A volta da vela começa a 180° do jogador, dá uma volta e não acerta quem fica atrás de um anteparo; sem ele, acerta uma vez.
5. O derrame cai onde o círculo mostrou, mesmo se o jogador saiu, e abre o núcleo.
6. Sozinha, uma irmã não usa golpe em dupla. Mudança de fase, morte e apagar cancelam tudo.
7. A vida não muda. A mesma semente dá a mesma luta. Desenhos dentro do limite.

## 6. Resultado

Imagem: `imagens/gemeas-depois.jpg`. Medições: `medicoes/chefes-antes.txt` e `medicoes/gemeas-depois.txt`.

| Medida (robô do projeto, **não é uma pessoa**) | Antes | Depois |
|---|---|---|
| Lutas medidas | 6 | 8 |
| Duração da luta | 30 s | 26 s |
| Golpes diferentes usados | 3 de 4 | 6 de 7 |
| Repete o golpe anterior | 64 % | 11 % |
| Golpes por minuto (as duas somadas) | 26,4 | 22,5 |
| Dano total por luta | 60 | 44 |
| Núcleo à mostra (de uma ou de outra) | 47 % | 50 % |
| Vida das chefes | igual | igual |

**A luta ficou um pouco mais curta e mais leve para o robô:** agora uma espera a outra, e ele esquiva da volta da vela. A vida não foi mexida para compensar. A **queda** de Sebo
continua sem acontecer com o robô, que luta de longe; ela é para quem encosta. Quase todo o dano que o robô toma vem das poças e dos muros acesos.

| Critério | Situação | Prova |
|---|---|---|
| 1. Uma de cada vez | cumprido em 40 s de cada fase | `twins.test.ts` |
| 2. Muro aceso | cumprido | `twins.test.ts` |
| 3. Corredor aberto nas pontas, jato só depois | cumprido | `twins.test.ts` |
| 4. A volta da vela | cumprido nos três anteparos | `twins.test.ts` |
| 5. O derrame cai onde avisou | cumprido | `twins.test.ts` |
| 6. Sozinha, nada em dupla; apagar cancela | cumprido | `twins.test.ts` |
| 7. Mesma semente, mesma luta; limite de desenhos | cumprido | `twins.test.ts`, `renderstats --check`: 60 de 180 no Baixo (corredor) e 76 de 195 no Médio (volta da vela) |

### Notas

| Área | Antes | Depois | Por quê |
|---|---|---|---|
| Visual | 7 | 8 | muro que vira fileira de velas, Sebo que vira poça, contagem de chamas |
| Som | 5 | 7 | sopro e estalo contra borbulha e peso; **ninguém ouviu ainda** |
| Animação | 7 | 7,5 | Brasa vira as costas para começar a volta; Sebo afunda e emerge |
| Variedade | 3 | 8 | dois golpes que só existem em dupla |
| Sinais | 6,5 | 8 | faixa do muro aceso do tamanho do estrago; começo da volta marcado; retorno contado |
| IA | 4 | 7 | revezam, e uma responde ao que a outra fez |
| Equilíbrio | 5 | 5 | luta curta (26 s) por ser chefe secreto; precisa de gente |
| Diversão | sem dado | sem dado | precisa de jogador |
| Rejogar | 4 | 6 | a posição dos muros muda cada luta |
| Desempenho | 7 | 7 | dentro do limite; quadros por segundo reais sem medida |
