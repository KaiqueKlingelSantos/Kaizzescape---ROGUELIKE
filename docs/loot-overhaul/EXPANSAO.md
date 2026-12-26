# Expansão dos baús (Fase 6) — especificação

**Status:** IMPLEMENTADA, AGUARDANDO VALIDAÇÃO. O dono aprovou o padrão do piloto da Floresta em 2026-12-26 ("Aprovar baús").

## 1. O que muda

Cada bioma guarda o tesouro do seu jeito, e cada baú abre com um movimento próprio. O tempo é o mesmo do piloto: a fechadura cede a 0,14 s, o conteúdo sai a 0,45 s e tudo assenta em menos de 1 s.

| Bioma | Forma | Trava | Como abre |
|---|---|---|---|
| Catacumbas | ossuário de pedra úmida, caveira em relevo, velas no degrau | cinta de bronze com selo de cera | a laje desliza para o lado, tomba e fica encostada |
| Cidadela | cofre de ferro e ouro sobre garras, telhado de duas águas, esmalte vinho | quatro ferrolhos e uma granada | os ferrolhos recuam um a um e as duas folhas se abrem como asas |
| Ruínas | cubo de pedra e latão que flutua sobre uma base, com dois anéis de runas | gema na junção | os anéis alinham e o cubo se parte em quatro cantos que se afastam no ar |
| Vazio | caixa de vidro escuro com outra caixa atravessada nela | gema na aresta | os lados desdobram para fora e a caixa de dentro cresce e sobe, girando |
| Outros | o cofre com raízes que já existia | nó | a tampa gira |

**Sala secreta:** o baú do bioma vem amarrado por fios da Trama e atravessado por uma agulha. O nó é cortado, os fios caem para os lados e só então o baú abre.

**Pedestais (LT-17):** o cilindro de luz com anéis sai. Entram os raios e as lascas do piloto: quanto mais rara a oferta, maiores os raios e mais lascas. Relíquia amaldiçoada: lascas de ponta para baixo, girando ao contrário.

## 2. O que não muda

Chances, quantias, momento do pagamento, alcance de interação e colisão.

## 3. Critérios de aceite

1. Todo bioma da campanha tem forma, trava, voz e altura da luz definidas em `src/data/chests.ts`.
2. Fechado, nenhum baú tem mais de 2,6 m de largura nem mais de 1,4 m de altura; aberto, nada afunda mais de 6 cm no chão.
3. Cada forma se move de um jeito próprio: nenhum par de baús compartilha o mesmo conjunto de peças em movimento.
4. Nenhuma peça salta: menos de 0,3 m ou 0,45 rad por quadro (1/60 s).
5. Até 4500 triângulos e 9 malhas por baú; com os fios, até 12.
6. Raios e lascas dos pedestais crescem com a raridade.
7. Nada fica preso na memória ao trocar de andar.
8. Cada baú e um pedestal vistos em filme no jogo real.

## 4. Resultado

Imagens do jogo real: `imagens/expansao-biomas.jpg` (Catacumbas, Cidadela e Ruínas: fechado, abrindo, aberto) e `imagens/expansao-vazio-segredo-ofertas.jpg` (Vazio e Floresta com os fios da sala secreta; as cinco raridades em pedestal).

- As imagens de `expansao-biomas.jpg` são do primeiro filme. Depois dele a pedra e o aço ficaram mais claros, e os baús das Ruínas e do Vazio, 12 % e 16 % maiores; o segundo filme mostrou a Cidadela, as Ruínas e o Vazio já assim.
- Os fios engrossaram depois do último filme.
- **Não filmado:** o baú secreto das Catacumbas (na semente usada, a sala é a das Gêmeas de Cera, e o baú só surge depois da luta).
- Resolvidos: LT-08, LT-10 e LT-17. Continua aberto: LT-18 (o baú secreto pode dar sigilo comum num perfil novo), que muda sorteio e depende de autorização.

### Notas (0 a 10), sem pessoas jogando

| Área | Piloto | Agora | Por quê |
|---|---|---|---|
| Baú: identidade | 7 | 8 | cinco objetos com silhueta, trava e movimento próprios, e uma versão secreta |
| Baú: abertura | 8 | 8 | mesmo tempo, cinco movimentos |
| Espólios: raridade | 7 | 8 | baú e pedestal falam a mesma língua |
| Biomas | 6 | 7,5 | baú e cacos por bioma |
| Desempenho | 7 | 7 | orçamento e memória medidos; FPS real não |

Os sons (madeira, pedra, aço, runa, vidro) são gerados por código. **Ninguém os ouviu.**
