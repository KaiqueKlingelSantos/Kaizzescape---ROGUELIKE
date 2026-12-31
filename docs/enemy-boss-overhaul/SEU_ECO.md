# Seu Eco: especificação

**Status:** IMPLEMENTADO, AGUARDANDO VALIDAÇÃO DO DONO · Etapa 6. Base: `FULL_COMBAT_AUDIT.md` §6.8, `docs/chronicles/LORE_BIBLE.md` §5.5 e as falas de `src/data/voices.ts`.

## 1. A ideia

Uma fuga que deu certo e olhou para trás. "Eu saí. Depois me virei." Ele já foi você. Não sabe nada que você não tenha feito; por isso só faz o que **você** fez.

**A regra que une tudo:** *ele repete.* O que você carrega, por onde andou, onde lançou, como foge. Quem luta sempre do mesmo jeito enfrenta sempre a mesma coisa; quem muda, deixa-o
um passo atrás. Hoje ele copia só a forma das magias, e quem tem uma magia só enfrenta um golpe só (60 % da luta em disparos).

| Fase | O que ele aprendeu | O que muda |
|---|---|---|
| 1. O que você carrega | seu Tear, na ordem, e sua arma | as cópias (já existiam); **o golpe da sua arma**; **os seus passos** |
| 2. Onde você esteve | o Tear da jornada passada (já existia) e os seus lugares | **as suas mãos**: sombras suas nos lugares de onde você lançou |
| 3. Como você reage | os dois Tears; sua esquiva (já existia) | mantém **a distância que você mantém** |

## 2. Os golpes

| Golpe | Aviso | Como se responde | Dano | Fases |
|---|---|---|---|---|
| Oito cópias do Tear (iguais) | 0,7 a 1,1 s | como cada magia | 9 a 16 | 1 a 3 |
| **A sua arma** (novo) | 0,7 s | sair da área da arma que você mesmo usa: leque, estocada, círculo | 14 | 1 a 3, até 7,5 m |
| **Os seus passos** (novo) | 0,9 s, e cada trecho enche até a hora em que ele chega | não voltar por onde veio; atravessar com esquiva | 14, uma vez | 1 a 3 |
| **As suas mãos** (novo) | 0,9 s | andar; ou **pisar numa sombra**, que se desfaz sem atirar | 9 por fio | 2 e 3 |

- **A sua arma.** A área vem dos números da arma equipada (`data/movesets.ts`): espada, adaga e machado em leque, lança em estocada estreita, cajado em círculo em volta dele, grimório em círculo
  no chão sob você. De até 7,5 m ele avança antes de golpear: a área já aparece onde ele vai parar, e o aviso cresce o tempo da avançada. Dano e aviso são fixos: nível, raridade e efeitos da peça **não** são copiados. Sem arma, o golpe básico.
- **Os seus passos.** Ele guarda os seus últimos 2,6 s de caminho. Aparece onde você estava e corre pelo mesmo caminho a 14 m/s, até onde você estava quando começou. No fim fica parado 0,8 s com o
  núcleo aberto (a hesitação de sempre). Se você andou menos de 3 m, não há passos para repetir e ele escolhe outra coisa.
- **As suas mãos.** Até três lugares diferentes (a 2 m ou mais um do outro) de onde você lançou ou golpeou. Uma sombra sua em cada um atira três fios, na ordem e **no ritmo** em que você lançou
  (entre 0,15 e 0,6 s). Precisa de dois lugares pelo menos.

## 3. Justiça

- Ele não copia vida, dano, velocidade, relíquias, nível nem efeitos. Todo golpe tem o dano fixo desta tabela. Nenhum passa de 16.
- Os passos são desenhados inteiros no chão, da largura exata do que fere. Ninguém é atingido andando para a frente.
- A sombra a menos de 1,3 m de você se desfaz: ninguém leva um tiro de dentro.
- Tirar o equilíbrio, mudar de fase ou matar cancela passos e sombras. Se for parado sobre uma fenda, volta ao último lugar firme do caminho.
- A vida (3000) não muda.

## 4. Imagem, som e fim

- Ele veste o corpo do herói (já vestia) **e agora também o que o herói usa**: a arma na mão, o elmo, a armadura, tudo em sombra. Golpeia com o mesmo gesto da arma.
- Os passos aparecem como pegadas claras que se acendem uma a uma. As mãos são sombras de pé, de braço erguido, com a cor do elemento que você lançou ali.
- Som: os sons do herói ao contrário (o ataque cresce em vez de cair) e dois tons quase iguais que batem entre si. Nenhum sino, lâmina de mestre, papel ou madeira.
- Fim: ele sai. Uma porta de madeira se ergue, abre e deixa sair luz quente; as pegadas vão até ela e a porta se fecha. Não olha para trás.

## 5. Critérios de aceite

1. A área do golpe da arma é a da arma equipada, para as seis classes e sem arma; dano 14 com qualquer nível ou raridade.
2. Os passos cobrem o caminho dos últimos 2,6 s; ferem uma vez quem volta por ele e nunca quem segue em frente; não começam com menos de 3 m andados; terminam com 0,8 s de núcleo aberto.
3. As mãos saem de dois ou três lugares de onde o jogador lançou, na ordem e no ritmo dele; só nas fases 2 e 3; uma sombra pisada não atira.
4. Com um Tear de uma magia só, a luta usa pelo menos quatro golpes diferentes.
5. Na fase 3, depois de alguns segundos, ele fica à distância que o jogador mantém, entre 2,5 e 9 m.
6. Perder o equilíbrio, mudar de fase ou matar cancela tudo; ele nunca fica preso fora do chão. A mesma semente dá a mesma luta. Desenhos dentro do limite.

## 6. Resultado

Imagem: `imagens/eco-depois.jpg` (linhas: mãos, fim, passos, arma). Medições: `medicoes/eco-antes.txt` e `medicoes/eco-depois.txt`. Para filmar de novo: `node e2e/echo-tour.mjs --out <pasta>`.

| Medida (robô do projeto, **não é uma pessoa**) | Antes | Depois |
|---|---|---|
| Lutas medidas | 10 | 10 |
| Duração da luta | 42 s | 40 s |
| Golpes diferentes usados | 3 | 6 |
| Golpe mais usado | disparos, 60 % | disparos, 29 % |
| Repete o golpe anterior | 25 % | 6 % |
| Golpes por minuto | 15,0 | 17,0 |
| Dano por luta | 11 | 6 |
| Núcleo à mostra | 56 % | 52 % |
| Vida | 3000 | igual |

**Continua fácil para o robô.** Os golpes novos não o acertaram nenhuma vez: ele recebeu a resposta de cada um. O dano que sobra vem do chão e do que o jogo não atribui a um golpe. Isso mostra que
toda resposta existe, **não** que a dificuldade está certa. Não subi vida nem dano: fica para quando pessoas jogarem.

| Critério | Situação | Prova |
|---|---|---|
| 1. A área é a da arma equipada; dano fixo | cumprido | `echo-habits.test.ts` |
| 2. Os passos: caminho, uma ferida, 3 m, 0,8 s aberto | cumprido | `echo-habits.test.ts` |
| 3. As mãos: lugares, ordem, ritmo, sombra pisada | cumprido | `echo-habits.test.ts` |
| 4. Quatro golpes ou mais com uma magia só | cumprido | `echo-habits.test.ts` |
| 5. A distância que o jogador mantém | cumprido | `echo-habits.test.ts` |
| 6. Cancelamentos; mesma semente; limite de desenhos | cumprido | `echo-habits.test.ts`; 75 desenhos no Médio (limite 195), até 109 no filme, no Alto (limite 280) |

**Encontrado ao ver o filme e corrigido:** as pegadas ficavam pretas ao sumir; o rastro da corrida era uma grade de pontos (agora são silhuetas do herói); a porta parecia um cartão branco;
a espada ficava sozinha no ar enquanto o corpo sumia. Uma sombra fora da tela agora ganha a marca de ameaça na borda.

### Notas

| Área | Antes | Depois | Por quê |
|---|---|---|---|
| Visual | 6,5 | 8 | veste a sua roupa e a sua arma; pegadas, sombras e a porta contam a história |
| Som | 5 | 7 | os seus sons ao contrário e duas notas quase iguais; **ninguém ouviu ainda** |
| Animação | 7 | 7,5 | golpeia com o gesto da arma equipada; some e volta nos passos |
| Variedade | 5 | 8 | seis golpes em vez de três, e mudam com o jeito de jogar |
| Sinais | 7 | 8 | caminho inteiro no chão, na largura do golpe; cada sombra aponta antes de atirar |
| IA | 5 | 7,5 | aprende caminho, lugares, ritmo e distância |
| Equilíbrio | 3 | 4 | a repetição caiu, mas ele ainda não ameaça o robô e falta gente jogando |
| Diversão e repetição | — | — | precisam de jogadores |
| Desempenho | 7 | 7 | dentro do limite de desenhos; sem medição em placa de vídeo real |

## Etapa 7

Mira por onde você vai estar, arma em dois golpes e equilíbrio 380 → 610. Motivo, medidas e o que continua fraco: [POLIMENTO.md](POLIMENTO.md) §3 e §4.
