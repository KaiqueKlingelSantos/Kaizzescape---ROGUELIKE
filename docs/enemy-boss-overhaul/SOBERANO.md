# O Soberano Oco (Coroa e Manto): especificação

**Status:** IMPLEMENTADA, AGUARDANDO VALIDAÇÃO · Etapa 6. Base: `FULL_COMBAT_AUDIT.md` §6.7, `docs/chronicles/LORE_BIBLE.md` §5.6 e as falas de `src/data/voices.ts`.

## 1. A ideia

Era uma sala quente com uma cadeira, feita para alguém com medo. Virada do avesso, virou um reino. A coroa serve, o manto serve, ninguém se mudou para dentro. Ele quer ser
alguém e pergunta a quem chega: **"quem é você?"**. Autoridade sem ninguém dentro não tem braço para bater. Ela só tem **ordens**, e quem obedece é a sala.

**A regra que une tudo:** *ele não ataca você; ele manda, e o chão cumpre.* A Coroa vai até o lugar do trono, senta e dá uma ordem de uma palavra. Quem está no lugar que a palavra
diz fica de pé. O resto da sala se levanta em agulhas de linha.

1. **Fique.** O lugar seguro é onde você está.
2. **Venha.** O lugar seguro é junto do trono, ao alcance dele e dele ao seu alcance.
3. **Fora.** O lugar perigoso é junto do trono.

E o Manto, que está vazio, **prova** quem encontra: corre aberto, fecha-se em volta de você e desiste ("Provei você. Também não serve.").

| Fase | O que ele quer | O que muda |
|---|---|---|
| 1. A audiência ("Quem é você?") | que você obedeça | aprende-se **Fique** e **Fora**, e que o Manto aberto deixa ferir a Coroa |
| 2. O trono ("Quem está faltando?") | alguém para vestir | o trono desce (já existia); **Venha**; **A prova** do Manto; o carretel **devolve** o que puxou |
| 3. Um fio só ("Me dê um fio seu") | um fio seu | a mão fecha a sala (já existia); **duas ordens seguidas**; a mão desce em forma de mão |

## 2. Os golpes

| Golpe | Tipo | Aviso | Como se responde | Dano | Fases |
|---|---|---|---|---|---|
| Decreto (igual) | leque de 5 | 0,7 s | passar entre os fios | 12 | 1 a 3 |
| Halo (igual) | anel de 16 | 0,9 s | passar entre os fios | 10 | 1 a 3 |
| **A ordem** (novo) | a sala inteira, menos o lugar da ordem | pelo menos 1,4 s, e sempre o tempo de ir andando | ler o círculo claro e estar nele (ou fora dele, em "Fora") | 20, uma vez | 1 a 3; dupla na 3 |
| Carretel (muda) | puxa suas magias por 2,5 s | 1 s | parar de atirar; **cada magia engolida volta** como fio, até 14, avisado 0,9 s | 8 por fio (antes 0) | 2 e 3 |
| **A mão** (muda) | palma e cinco dedos no chão (antes, um círculo igual ao de outros chefes) | 1,1 s | sair entre os dedos ou voltar para o pulso, que vem do trono | 26, uma vez | 3 |
| Varredura (igual) | físico, de perto | 0,8 s | sair do leque; o Manto fica aberto depois | 20 | 1 a 3 |
| Queda de fios (igual) | físico, de perto | 0,9 s | afastar-se | 18 | 1 a 3 |
| **A prova** (novo) | corrida em faixa e agarrão | 1 s | sair de lado; se fechar, **apertar Esquiva três vezes** solta antes do segundo golpe | 8 ao fechar e 12 ao soltar | 2 e 3 |

**Por que a ordem:** quem andava de lado sem parar nunca era ameaçado (ID-8), e quase tudo era um círculo no jogador (ID-6). A ordem pergunta *onde*, não *quando*. **Por que a Coroa
senta:** ela foge de quem luta de perto; ao mandar, vem ao centro, e "Venha" leva o herói até ela.

**O que muda no ritmo:** o núcleo ficava aberto 76 % da luta contra o robô, o dobro dos outros chefes, porque a guarda do Manto cai em segundos e logo cai de novo. Agora, ao se
fechar, o Manto **se tece** por 1,5 s, sem poder ser ferido. A vida dos dois não muda.

## 3. Justiça

- O tempo da ordem é calculado para quem anda, sem esquiva: reação de 0,6 s mais o caminho até o lugar. Ordem que não caberia em 3,2 s não é dada.
- Enquanto há ordem, o Manto ajoelha: não anda e não ataca. Enquanto o Manto ataca, não há ordem. Uma voz de cada vez.
- Na fase 3 o lugar da ordem fica sempre dentro da parte da sala que ainda não vai fechar.
- Enquanto o Manto veste o jogador nada mais o fere, a Coroa não ataca, e no fim há 0,6 s sem dano.
- A esquiva atravessa a prova, as agulhas e os dedos, como tudo no jogo.
- O carretel só devolve o que recebeu. Quem segura o tiro não recebe nada.
- Tirar o equilíbrio, mudar de fase ou matar cancela ordem, mão, prova e fios por voltar.

## 4. Imagem, som e fim

- **A ordem:** a palavra dita, na língua do jogador, e agulhas de linha que saem do chão em toda a área proibida. O lugar seguro fica liso.
- **A mão:** uma mão de cabo trançado desce do trono, com pulso, palma e cinco dedos que são exatamente a área do golpe.
- **A prova:** o Manto abre as duas metades, corre e se fecha em volta do herói.
- **O carretel:** o que ele engole vira nós no trono; os nós se soltam em fios.
- Som: madeira de cadeira, cabo sob tensão, tecido pesado e um tom grave sem voz. Nenhum sino, água, papel, lâmina.
- Fim: as paredes de linha caem, o trono solta e o que sobra no centro é uma cadeira pequena de madeira, com a coroa no assento e luz de lamparina em volta. "Era uma sala quente."

## 5. Critérios de aceite

1. Cada ordem fere quem está no lugar errado, uma vez, e não fere quem obedece. Parado em "Fique" não há dano; andando sem esquiva, dá tempo em "Venha" e "Fora", de qualquer ponto da sala.
2. Durante a ordem a Coroa está no centro e o Manto não anda nem ataca; não começa ordem com o Manto atacando.
3. Na fase 3 vêm duas ordens diferentes seguidas, e o lugar delas cabe na sala que sobra.
4. A prova fere 8 ao fechar e 12 ao soltar; três apertos de Esquiva evitam os 12; a esquiva no momento certo evita tudo; o Manto fica aberto depois.
5. A mão fere na palma e nos dedos, e não entre os dedos nem no pulso.
6. O carretel devolve um fio por magia engolida, no máximo 14; nenhuma magia, nenhum fio.
7. O Manto se tece por 1,5 s depois de se fechar, sem levar dano. A vida dos dois não muda.
8. Perder o equilíbrio, mudar de fase ou matar cancela tudo e solta o jogador. A mesma semente dá a mesma luta. Desenhos dentro do limite.

## 6. Resultado

Imagem: `imagens/soberano-depois.jpg`. Medições: `medicoes/soberano-antes.txt` e `medicoes/soberano-depois.txt`.

| Medida (robô do projeto, **não é uma pessoa**) | Antes | Depois |
|---|---|---|
| Lutas medidas | 10 | 10 |
| Duração da luta | 66 s | 65 s |
| Golpes diferentes usados | 6 | 8 (a queda de fios não saiu nesta amostra) |
| Repete o golpe anterior | 18 % | 16 % |
| Golpes por minuto | 26,2 | 27,7 |
| Dano por luta | cerca de 22 | cerca de 11 |
| Núcleo à mostra | 76 % | 68 % |
| Vida da Coroa e do Manto | 3400 / 800 | igual |

**O dano menor é do robô, não da luta.** Ele foi ensinado a obedecer às ordens, a sair da faixa do Manto e a apertar Esquiva lá dentro. Antes de aprender, as mesmas ordens
o feriram 19 vezes em 6 lutas e o Manto o pegou uma vez. Isso mostra que ficar sem responder custa caro e que toda resposta existe; **não** mostra que a dificuldade está certa.

**O núcleo à mostra caiu pouco** (de 76 % para 68 %). O Manto não leva dano ao se tecer, mas a guarda de 800 ainda cai em segundos com o poder de fim de jornada. Não subi vida: fica para
quando pessoas jogarem.

**Lutas longas.** Com o equipamento de teste, Vessa leva de 278 a 374 s (antes, de 348 a mais de 400 s, sem vencer 3 de 6 lutas no limite de 400 s) e Brann de 115 a 159 s
(antes, de 161 a 213 s). A Coroa agora vem ao centro para mandar, e quem luta de perto a alcança.

| Critério | Situação | Prova |
|---|---|---|
| 1. Ordem fere uma vez quem erra; tempo de ir andando | cumprido | `sovereign.test.ts` |
| 2. Uma voz de cada vez | cumprido | `sovereign.test.ts` |
| 3. Duas ordens diferentes, dentro da sala que sobra | cumprido | `sovereign.test.ts` |
| 4. A prova: 8 e 12, soltar-se, esquivar | cumprido | `sovereign.test.ts` |
| 5. A mão: palma e dedos, vãos livres | cumprido | `sovereign.test.ts`; o desenho tem o tamanho do golpe (`sovereign-stage.test.ts`) |
| 6. O carretel devolve o que engoliu | cumprido | `sovereign.test.ts` |
| 7. O Manto se tece por 1,5 s | cumprido | `sovereign.test.ts` |
| 8. Cancelamentos; mesma semente; limite de desenhos | cumprido | `sovereign.test.ts`; até 109 desenhos no filme, no Alto (limite 280) |

**Encontrado ao ver o filme e corrigido:** a cadeira do fim nascia escondida atrás das recompensas; o rastro do Manto passava do ponto onde ele parava; os dedos da mão pareciam brocas e, por
estarem altos, saíam de cima das faixas; o aviso que enche de fora para dentro ficava parado no começo (vale também para a chuva de Hemora).

### Notas

| Área | Antes | Depois | Por quê |
|---|---|---|---|
| Visual | 7 | 8 | o chão se levanta em fios, a mão desce, e no fim sobra a cadeira |
| Som | 6 | 7 | três ordens com três notas diferentes, madeira, cabo e pano; **ninguém ouviu ainda** |
| Animação | 7 | 7,5 | a Coroa senta para mandar; o Manto se abre, veste e solta |
| Variedade | 5 | 8 | ordens, prova e mão perguntam *onde*, não só *quando* |
| Sinais | 7 | 8 | o lugar seguro é o único sem fios; a palavra é dita e escrita |
| IA | 5 | 7 | escolhe a palavra pelo lugar do jogador e nunca repete a última |
| Equilíbrio | 3 | 5 | há resposta para tudo e o tempo é calculado, mas o núcleo fica à mostra demais e falta gente jogando |
| Diversão e repetição | — | — | precisam de jogadores |
| Desempenho | 7 | 7 | dentro do limite de desenhos; sem medição em placa de vídeo real |
