# O Arquivista das Mil Mãos: especificação

**Status:** IMPLEMENTADA, AGUARDANDO VALIDAÇÃO · Etapa 6. Base: `FULL_COMBAT_AUDIT.md` §6.5 e a história em `docs/chronicles/LORE_BIBLE.md`.

## 1. A ideia

Quem amava entregar o livro certo escreveu mãos demais, e nenhuma ficou livre. O catálogo foi declarado completo, então tudo o que é novo é erro, e
erro se corrige. Você é a folha solta. A pergunta ao jogador é **"que página você quer arrancar?"**.

**A regra que une tudo:** *página rasgada não volta neste capítulo, e vira passagem.* Interromper uma leitura já existia, mas não deixava marca. Agora:

1. A escola rasgada **sai do livro** até a próxima fase. Você escolhe do que não quer apanhar.
2. Rasgar as três deixa o livro **em branco**: o Arquivista para e reescreve, com o núcleo à mostra por mais tempo. Depois o livro volta inteiro.
3. Cada página rasgada é **mais um buraco** na folha gigante da fase 3.

| Fase | O livro | O que muda |
|---|---|---|
| 1. A leitura | uma página por vez, em ordem: Fogo, Gelo, Tempestade | aprende-se a ordem e a rasgar (cada capítulo abre em outra página: Fogo, Gelo, Tempestade) |
| 2. A nota de rodapé | duas páginas abertas | cada leitura traz a **próxima escola** em versão curta, com aviso próprio; ele também cita o seu Tear (já existia) |
| 3. A folha virada | o livro se solta | uma **folha do tamanho da sala** atravessa o chão, e volta; as estantes andam (já existia) |

## 2. As mãos têm função

| Mão | Golpe | Tipo | Aviso | Como se responde | Dano | Fases |
|---|---|---|---|---|---|---|
| lê | Fogo: leque de 7 | projétil | 1,3 s | passar entre as chamas, ou rasgar | 11 (igual) | 1 a 3 |
| lê | Gelo: anel de 14 | projétil | 1,3 s | passar entre os cacos, ou rasgar | 10 (igual) | 1 a 3 |
| lê | **Tempestade: a pauta** (nova forma) | linhas no chão | 1,3 s de leitura e 0,9 s de cada pauta | ficar **entre** as linhas; a segunda pauta cruza a primeira | 16 (igual) | 1 a 3 |
| **vira** | Mãos de papel | físico, de perto | 0,7 s | sair do leque; agora empurra para longe | 18 (igual) | 1 a 3 |
| **risca** (novo) | A correção | risco no chão | 0,9 s | o risco segue **para onde você corria**: mude de direção | 16 | 1 a 3 |
| **vira a folha** (novo, especial) | A folha virada | varredura da sala | 1,6 s na ida, 1,1 s na volta | ficar no buraco, ou esquivar através | 20, uma vez por passada | 3 |
| cita | as oito cópias do seu Tear | conforme a sua magia | igual | igual | igual | 2 e 3 |

**Por que a Tempestade mudou de forma:** eram três círculos no jogador, o mesmo golpe de seis das oito lutas (ID-6 da auditoria). Uma folha tem pauta.
**Por que não há mão que agarra:** o agarrão é do Soberano. Aqui as mãos corrigem; não prendem.

## 3. Justiça

- A nota de rodapé nunca sai junto com a leitura: vem 0,8 s depois, com o aviso dela. Se a leitura foi rasgada, não há nota.
- Os buracos da folha têm 3,6 m. O primeiro está sempre a no máximo 7 m do jogador na ida e 5 m na volta: dá tempo de chegar andando.
- O aviso da folha mostra no chão tudo o que ela vai varrer, com os buracos vazios, e enche no sentido em que ela anda.
- Durante a folha o Arquivista não faz mais nada. Tirar o equilíbrio dele derruba a folha.
- A última página pode ser rasgada, e isso é o prêmio: nunca é um castigo.
- Mudança de fase e morte cancelam pauta, risco, nota e folha.

## 4. Imagem, som e fim

- **Três páginas soltas** pairam acima dele, uma por escola, com letras de formas diferentes. A que está sendo lida avança e cresce. A rasgada cai e fica no chão.
- A **mão com a pena** aparece onde o risco começa, durante o aviso, e corre por ele. O risco fica como tinta secando.
- A **folha** é papel de verdade: 2,6 m de altura, escrita, com a borda rasgada nos buracos e a base na cor de perigo. É translúcida para não esconder ninguém.
- Som: papel, pena e um sussurro de muitas vozes lendo. Nada de metal nem de água: cada chefe tem a sua matéria.
- Fim: as mãos param de escrever, uma a uma. As páginas voltam, o livro se fecha, e **uma folha em branco** flutua até você. Era o que ele gostava de fazer.

## 5. Critérios de aceite

1. Página rasgada não é lida de novo na mesma fase; a ordem das outras continua.
2. As três rasgadas: pausa maior, núcleo à mostra, e o livro volta inteiro. Mudar de fase também o devolve.
3. Na fase 2 a nota é da próxima escola que ainda está no livro, sai depois da leitura e tem aviso; com uma página só, não há nota.
4. A pauta acerta em cima da linha e não acerta no meio de duas; a segunda é perpendicular à primeira.
5. O risco acompanha o movimento do jogador no início do aviso; quem segue reto é atingido, quem sai de lado não.
6. A folha tem 1 buraco mais 1 por página rasgada; passa por quem está no buraco sem ferir, fere uma vez quem não está; o buraco é alcançável andando.
7. Tirar o equilíbrio, mudar de fase ou matar derruba a folha. A mesma semente dá a mesma luta. A vida não muda. Desenhos dentro do limite.

## 6. Resultado

Imagem: `imagens/arquivista-depois.jpg`. Medições: `medicoes/chefes-antes.txt` e `medicoes/arquivista-depois.txt`.

| Medida (robô do projeto, **não é uma pessoa**) | Antes | Depois |
|---|---|---|
| Lutas medidas | 6 | 6 |
| Duração da luta | 42 s | 41 s |
| Golpes diferentes usados | 5 | 7 |
| Repete o golpe anterior | 1 % | 1 % |
| Golpes por minuto | 18,9 | 19,6 |
| Dano total por luta | cerca de 31 | cerca de 12 |
| Núcleo à mostra | 40 % | 41 % |
| Vida do chefe | igual | igual |

**O robô apanha menos da metade do que apanhava.** Ele sabe ler os avisos novos e nunca erra: não levou nenhum acerto da pauta, da correção nem da folha virada em seis lutas. Isso mostra que
os golpes têm saída, e **não** mostra que a dificuldade está certa. Uma pessoa vai errar mais. Não subi vida nem dano para compensar; se os jogadores acharem fácil, o primeiro número a rever é o
intervalo entre a leitura e a nota de rodapé. As mãos de papel quase não aparecem, porque o robô luta de longe.

**Duas mudanças que valem para outros inimigos também:** quem perde o equilíbrio durante um descanso maior não tem mais o descanso encurtado (só alonga, nunca encurta), e a borda clara das faixas
de aviso muito largas agora tem largura em metros, para não apagar quem está ao lado.

| Critério | Situação | Prova |
|---|---|---|
| 1 e 2. Página rasgada sai; livro em branco; volta na fase seguinte | cumprido | `archivist.test.ts` |
| 3. Nota de rodapé | cumprido | `archivist.test.ts` |
| 4. A pauta | cumprido | `archivist.test.ts` |
| 5. A correção | cumprido | `archivist.test.ts` |
| 6. Buracos da folha; desenho no mesmo lugar do golpe | cumprido | `archivist.test.ts`, `archivist-stage.test.ts` |
| 7. Interromper derruba a folha; mesma semente; limite de desenhos | cumprido | `archivist.test.ts`; até 84 desenhos no filme, no Médio (limite 195) |

### Notas

| Área | Antes | Depois | Por quê |
|---|---|---|---|
| Visual | 7,5 | 8 | as três páginas dizem o que vem; a rasgada fica no chão; a folha atravessa a sala |
| Som | 5 | 7 | papel, pena e sussurro, cada golpe com o seu; **ninguém ouviu ainda** |
| Animação | 7 | 7,5 | mão com a pena corre pelo risco; as mãos seguram a folha |
| Variedade | 6 | 8 | a Tempestade deixou de ser os círculos dos outros chefes; dois golpes novos |
| Sinais | 7 | 8 | a escola lida se vê antes do golpe, por cor e por forma da letra |
| IA | 6 | 7 | o risco lê para onde você corre; o livro responde ao que você rasgou |
| Equilíbrio | 6 | 6 | o robô apanha pouco; precisa de gente |
| Diversão | sem dado | sem dado | precisa de jogador |
| Rejogar | 6 | 7,5 | a luta muda conforme a página que você arranca |
| Desempenho | 7 | 7 | dentro do limite de desenhos; quadros por segundo reais sem medida |

## Etapa 7

Equilíbrio 420 → 600, porque passava 44 % da luta caído. Medidas: [POLIMENTO.md](POLIMENTO.md) §3.
