# O Desfiador: especificação

**Status:** IMPLEMENTADO, AGUARDANDO VALIDAÇÃO · Etapa 6. Base: `FULL_COMBAT_AUDIT.md` §6.6 e a história em `docs/chronicles/LORE_BIBLE.md`.

## 1. A ideia

Remendava casacos e nunca deixou um nó onde a pele fosse sentir. Para consertar uma costura é preciso abri-la, e o Desfiador abriu todas, para aprender como o mundo foi
costurado. Tudo ali foi desmontado para ser remontado. Remontado até agora: nada. A pergunta ao jogador é **"de que lado da costura você quer ficar?"**.

**A regra que une tudo:** *o corte não acaba quando acerta.* A costura fica aberta, e o Desfiador a usa. Ele já abria fendas que duram 6 s, a melhor ideia de arena do jogo, mas
elas só atrapalhavam o caminho. Agora:

1. Ele **passa por elas**: some numa costura e sai por outra, perto de você.
2. Ele **recorta** com elas: contorna o pedaço de chão onde você está e o solta.
3. Ele **as fecha de um puxão**: na fase 3, toda costura aberta é apertada de uma vez, e quem está ao lado é pego.

| Fase | O que ele faz com o mundo | O que muda |
|---|---|---|
| 1. A medida | corta, uma linha por vez | aprende-se que a fenda fica, que a esquiva a atravessa e que o pino abre depois da tesoura |
| 2. O molde | a cruz divide a sala em quatro (já existia) | **O retalho** e **A passagem**; o corte duplo mede para onde você corre |
| 3. O avesso | corta o seu Tear (já existia) | **O ponto apertado**: as costuras viram golpe |

## 2. Os golpes

| Golpe | Tipo | Aviso | Como se responde | Dano | Fases |
|---|---|---|---|---|---|
| O corte (igual) | linha | 0,9 s | sair de lado; a fenda fica 6 s | 18 | 1 a 3 |
| **Corte duplo** (muda) | duas linhas | 0,75 s cada | a primeira vai em você; a segunda vai **para onde você corre**: mude de direção | 16 | 2 e 3 |
| Anel de agulhas (igual) | projétil | 0,9 s | passar entre elas; agora se vê a linha presa a cada agulha | 10 | 1 a 3 |
| Tesoura (igual) | físico, de perto | 0,8 s | sair do leque, e bater no pino exposto | 20 | 1 a 3 |
| **A passagem** (novo) | aparição e tesoura | 0,5 s de sinal na fenda e 0,8 s de leque | olhar qual fenda se mexe; sair do leque e **bater no pino**, que fica exposto | 20 | 2 e 3 |
| **O retalho** (novo, especial) | chão recortado | 1 s de contorno e 1,6 s até cair | sair andando pela parte que ainda está presa, ou esquivar por cima do corte | 18, uma vez | 2 e 3 |
| **O ponto apertado** (novo) | faixas nas costuras abertas | 1,3 s | você viu cada corte nascer: fique longe deles | 18, uma vez | 3 |
| Corte do Tear (igual) | especial, sem dano | 2,5 s | escolher qual sigilo perder por 10 s | 0 | 3 |

**Por que a passagem:** em seis lutas a tesoura nunca saiu, porque o robô mantém distância (ID-1 da auditoria). Agora a tesoura vai até quem não chega perto, e leva junto a melhor
janela de dano da luta. **Por que medir a corrida:** ninguém que anda de lado era atingido (ID-8).

## 3. Justiça

- O retalho só começa se um dos quatro lados ou dos quatro cantos levar, em linha reta, a chão bom do lado de fora; é essa parte que fica presa, sem corte e sem aviso em cima. Dá para sair **andando**.
- O chão nunca se abre debaixo de alguém (regra que já existia): quem fica no retalho leva o golpe uma vez e sobra em pé num pedaço de tecido; a esquiva alcança a borda.
- O retalho se refaz em 4 s. Nunca há dois retalhos, nem retalho durante a passagem.
- A passagem sai a pelo menos 2,2 m do jogador, sempre de uma fenda aberta, e o leque é avisado depois que ele aparece. Sem fenda por perto, o golpe não é escolhido.
- O ponto apertado só usa costuras de corte (nunca a cruz, que é parte da sala), no máximo quatro, e as fecha: o chão volta inteiro.
- Tirar o equilíbrio, mudar de fase ou matar cancela contorno, passagem e ponto.

## 4. Imagem, som e fim

- **Costura de verdade:** cada corte tem pontos de linha arrebentados dos dois lados. Quando é apertada, os pontos se cruzam e correm fechando a fenda.
- O **retalho** cai: o pedaço de chão dobra e afunda no escuro.
- Na **passagem** ele entra pela fenda de ponta, como agulha, e a linha dele aparece esticada entre a fenda de entrada e a de saída.
- **Agulhas** puxam linha até ele.
- Fase 3: o avesso. As linhas soltas dele passam a apontar para cima, presas ao teto que não existe.
- Som: lâmina, tecido rasgando e linha esticada. Nenhum sino, água ou papel.
- Fim: todas as costuras da sala se fecham, uma a uma, em ponto miúdo e sem nó. É a primeira coisa que ele remontou.

## 5. Critérios de aceite

1. O segundo corte da dupla mira para onde o jogador corre; quem segue reto é atingido, quem muda de direção não. Parado, os dois vão no jogador.
2. A passagem só existe com fenda aberta entre 2,2 e 6 m do jogador; ele sai dela, o leque tem 0,8 s de aviso e o pino fica exposto depois.
3. O retalho contorna o jogador, deixa um lado ou canto preso com chão do lado de fora, e dá para sair andando desde o aviso. Quem fica leva um golpe; quem sai, nenhum.
4. O chão do retalho volta em 4 s; ninguém fica sobre a fenda.
5. O ponto apertado acerta quem está a até 1,3 m de uma costura de corte, não acerta quem está longe, fere uma vez só e fecha as costuras. A cruz fica.
6. Tirar o equilíbrio, mudar de fase ou matar cancela tudo. A mesma semente dá a mesma luta. A vida não muda. Desenhos dentro do limite.

## 6. Resultado

Imagem: `imagens/desfiador-depois.jpg`. Medições: `medicoes/chefes-antes.txt` e `medicoes/desfiador-depois.txt`.

| Medida (robô do projeto, **não é uma pessoa**) | Antes | Depois |
|---|---|---|
| Lutas medidas | 6 | 6 |
| Duração da luta | 49 s | 52 s |
| Golpes diferentes usados | 4 | 7 |
| Repete o golpe anterior | 11 % | 3 % |
| Golpes por minuto | 20,9 | 19,7 |
| Dano total por luta | 0 | cerca de 2 |
| Núcleo à mostra | 35 % | 36 % |
| Vida do chefe | igual | igual |

**O robô quase não apanha, antes e depois.** Ele lê os avisos sem errar e luta de longe. Isso mostra que os golpes têm saída; **não** mostra que a dificuldade está certa. Não subi vida nem
dano. O leque de perto (tesourada) continua sem uso com o robô, porque só acontece com o jogador colado; a passagem agora leva o mesmo golpe até quem fica longe. O ponto apertado é raro (4 %),
porque precisa de dois cortes abertos ao mesmo tempo.

Na fase 3 os preparos são 15 % mais curtos, como nos outros chefes: o leque da passagem avisa 0,68 s ali, e 0,8 s na fase 2.

| Critério | Situação | Prova |
|---|---|---|
| 1. Segundo corte mira a corrida | cumprido | `unraveler.test.ts` |
| 2. Passagem | cumprido | `unraveler.test.ts`; o corpo está sob o chão ao trocar de lugar (`unraveler-stage.test.ts`) |
| 3 e 4. Retalho com saída; chão volta em 4 s | cumprido | `unraveler.test.ts` |
| 5. Ponto apertado; a cruz fica | cumprido | `unraveler.test.ts` |
| 6. Cancelamentos; mesma semente; limite de desenhos | cumprido | `unraveler.test.ts`; até 71 desenhos no filme, no Médio (limite 195) |

**O chão não se abre sob o herói.** Se o corte passa por quem está parado, aquele trecho espera a pessoa sair. É a regra antiga, mantida.

### Notas

| Área | Antes | Depois | Por quê |
|---|---|---|---|
| Visual | 7,5 | 8 | a sala é recortada, costurada e, no fim, fechada ponto a ponto |
| Som | 5 | 7 | lâmina, pano e fio esticado, cada golpe com o seu; **ninguém ouviu ainda** |
| Animação | 7 | 7,5 | mergulha numa costura e sai de outra; as agulhas puxam linha |
| Variedade | 6 | 8 | três golpes novos, todos saídos da mesma ideia |
| Sinais | 7,5 | 8 | o lado que segura o retalho fica sem aviso: é por ali que se sai |
| IA | 6 | 7 | o segundo corte lê a corrida; usa as fendas que abriu |
| Equilíbrio | 6 | 6 | sem pessoas jogando, não dá para subir |
| Diversão e repetição | — | — | precisam de jogadores |
| Desempenho | 8 | 8 | dentro do limite de desenhos; sem medição em placa de vídeo real |

## Etapa 7

O corte único mede a corrida a partir da fase 2; equilíbrio 400 → 640. Medidas: [POLIMENTO.md](POLIMENTO.md) §3 e §4.
