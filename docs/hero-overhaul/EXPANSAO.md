# Expansão aos seis heróis (Fase D)

Situação: **implementada no jogo.** O dono aprovou Kaizz e a nova Vessa, e pediu o mesmo cuidado em todos. Brann, Orin, Sefa e Ilunë, nesta versão, ainda não foram vistos por ele.

## O que mudou em cada um

| Herói | Rosto | Corpo e roupa | O que o distingue de longe |
|---|---|---|---|
| Kaizz | Refeito com proporção humana, íris clara, franja em mechas | Igual ao protótipo aprovado | Capuz pontudo e tear no braço |
| Brann | Rosto vivido, barba grisalha em fios, cicatriz na sobrancelha | Casaco de couro costurado, ombreiras com ferrugem, meio elmo com viseira erguida, corrente e cadeados | Massa larga e a lanterna acesa |
| Vessa | Olhos amendoados, lábios, pinta, coque trançado com grampos | Brocado vermelho, corpete com cordão, mangas cortadas, gola em leque, joias lapidadas | Gola aberta e a agulha |
| Orin | Óculos de lentes duplas, cabelo solto sob o chapéu | Veste de constelações bordadas, capa curta, faixa com as luas, livro e rolos | Chapéu cônico e a esfera armilar |
| Sefa | Cabeça raspada com pontos dourados, brincos, lábios marcados | Hábito cruzado com pano que sobe em pétalas, xale, chuva que cai para cima | Flutua; lenço e anel de pedras |
| Ilunë | Nenhum. O relevo de um rosto de olhos fechados aparece sob o véu | Véu de seda, três saias, tranças de fio de ouro, cauda com a planta da prisão, quatro mãos enluvadas | Coluna branca com a roda de tear |

O que **não** mudou: tempos de ataque, colisão, dano, velocidade, saves. Os esqueletos são os mesmos; a cabeça de Sefa ficou um pouco mais erguida.

## Antes e depois

Uma folha por herói em `herois/`: retrato antigo, retrato novo, corpo inteiro e o jogo real nos seis mundos com o modelo antigo e o novo. Kaizz está em `prototipo/`.
Todos os retratos do jogo foram refeitos com os modelos novos.

- `herois/silhuetas.png`: os seis só pelo contorno, na câmera do jogo.
- `herois/armas-seis-por-seis.jpg`: cada herói com cada uma das seis categorias de arma na mão.

## Defeitos achados e corrigidos no caminho

- Pálpebras cobriam os olhos quando a cabeça abaixava (em todos).
- O arredondamento da cabeça raspada cortava o queixo de Sefa e de Ilunë, e os lábios de Sefa não recebiam cor.
- O lenço de Sefa escurecia o queixo dela.
- A lanterna de Brann parecia apagada em jogo, e o elmo se quebrava no modelo leve.
- Orin sumia nos pisos roxos.

## Medidas

A tabela de triângulos, ossos e bytes está em `docs/characters/CHARACTER_ASSET_PIPELINE.md` §14.1. Os seis passam no validador do jogo (34 000 / 12 000 triângulos, 3 MB, 3 desenhos).

## Limites

- Nada foi medido em placa de vídeo real nem no Steam Deck.
- Seu Eco ainda copia o corpo antigo, feito por código. Fica para a luta dele.
- Os equipamentos vestidos são a próxima etapa.
- Nenhum agente paralelo foi usado.
