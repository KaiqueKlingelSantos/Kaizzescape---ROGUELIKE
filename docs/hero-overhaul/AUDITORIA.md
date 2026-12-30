# Auditoria visual dos seis heróis (Fase A)

Pedido: *Project Ascension III — Hero Visual Master Overhaul*. Data: 30/12/2026.
Método: leitura do código e dos arquivos do jogo, medição dos seis `.glb`, e observação de capturas reais (`antes/`), feitas com o mesmo
carregador, material e luz do jogo. As dez especialidades do pedido foram exercidas **em etapas, por um só agente**; não houve agentes paralelos.

## 1. Como os heróis são feitos hoje

| Parte | Onde | O que foi verificado |
|---|---|---|
| Modelo | `art/blender/heroes/<herói>.py` → `public/models/heroes/<herói>.glb` | Um script por herói. O corpo vem do modificador *Skin* do Blender (tubos unidos por juntas); a cabeça é **uma esfera achatada**; as roupas são revoluções e tubos lisos. |
| Reserva | `src/render/heroes.ts` (`buildHero`) | Modelo antigo, em código, usado só se o arquivo falhar. |
| `buildActorModel` | `src/render/actorModels.ts` | Citado no pedido: hoje constrói **inimigos** e Seu Eco. O herói só passa por ali na reserva do Eco. Não é a causa do problema. |
| Superfície | `kzs/palette.py` | Uma imagem de 256×256 com quadrados de cor. Cada zona do corpo aponta para **um** quadrado. |
| Material | `src/render/heroAssets.ts` | Um só material para corpo inteiro: pele, metal, couro e pano têm rugosidade 0,78 e metal 0. |
| Luz | `src/render/actorShader.ts` | Rampa de sombra e um contorno (*fresnel*) na cor do herói, força 0,9. |
| Animação | 12 clipes próprios por herói + passos e golpes calculados no jogo | Esqueleto comum (33 ossos) e até 16 ossos extras por herói. Revista em `docs/character-movement/` e `docs/equipment/`. |

## 2. Medições

| Herói | Triângulos perto / no jogo | Textura de superfície | Relevo | Mapa de metal e brilho | Arquivo |
|---|---|---|---|---|---|
| Kaizz | 11 908 / 3 942 | **2,6 KB** | nenhum | nenhum | 1,21 MB |
| Brann | 11 828 / 3 940 | 2,6 KB | nenhum | nenhum | 1,22 MB |
| Vessa | 11 384 / 2 938 | 2,5 KB | nenhum | nenhum | 1,33 MB |
| Orin | 11 934 / 4 260 | 2,7 KB | nenhum | nenhum | 1,29 MB |
| Sefa | 11 522 / 3 924 | 2,5 KB | nenhum | nenhum | 1,30 MB |
| Ilunë | 11 954 / 3 744 | 2,5 KB | nenhum | nenhum | 1,21 MB |

## 3. Causas comuns (por que parecem simples)

1. **Não existe superfície.** 2,6 KB de cor para um corpo inteiro: nenhuma dobra, costura, trama, risco ou desgaste pode aparecer. Mais luz ou mais
   triângulos não corrigem isso.
2. **Uma cabeça para todos.** Cinco heróis têm o mesmo ovo, sem maçãs do rosto, têmporas, arcada das sobrancelhas, mandíbula ou lábios, com o
   mesmo nariz em cunha, a mesma linha de boca e as mesmas pálpebras. Mudam só o tom de pele e o que está por cima.
3. **Membros são tubos.** Sem deltoide, cotovelo, panturrilha ou rótula. As mãos têm dedos de espessura constante.
4. **Roupa é casca.** Casacos e vestidos são superfícies de revolução com espessura uniforme: não caem, não prendem no cinto, não amassam no cotovelo.
5. **Tudo é o mesmo material.** Ferro, couro, lã e pele refletem igual.
6. **O contorno luminoso faz o papel da forma.** Na câmera do jogo ele cobre até um terço da largura do corpo, tinge a roupa e dá aspecto de plástico
   retroiluminado (ver `antes/camera-do-jogo.webp`).
7. **Valor baixo demais.** Casacos quase pretos: na câmera do jogo, o tronco de Kaizz, Brann, Orin e Sefa é uma mancha sem leitura interna.

## 4. Diagnóstico por herói

Escala: Excelente, Bom, Regular, Ruim, Crítico.

| | Kaizz | Brann | Vessa | Orin | Sefa | Ilunë |
|---|---|---|---|---|---|---|
| Silhueta | Regular | **Bom** | **Bom** | **Bom** | Regular | **Bom** |
| Anatomia | Ruim | Ruim | Ruim | Ruim | Ruim | Regular (vestida) |
| Rosto e cabeça | Ruim | Ruim | Ruim | Ruim | **Crítico** | Regular (véu) |
| Figurino | Ruim | Regular | Ruim | Regular | Ruim | Ruim |
| Materiais | Crítico | Crítico | Crítico | Crítico | Crítico | Crítico |
| Animação | Bom | Bom | Bom | Bom | Bom | Bom |
| Leitura no jogo | Regular | Regular | Bom | Ruim | Ruim | Bom |

**Kaizz, o Último Tecelão.** Capuz em forma de balde e capa de ombros que apaga pescoço e ombros; o corpo vira um sino. A franja são seis tubos. O casaco
"remendado" tem três retângulos mais claros. O tear do antebraço, a melhor ideia do personagem, some dentro do brilho. Braços finos e compridos.
**Brann, o Carcereiro Arrependido.** A melhor silhueta (bloco, lanterna, chave), traída pelo acabamento: ombreiras são meias bolhas, o casaco não tem
abertura, gola nem peso, a corrente flutua sobre o peito, a barba é uma mancha de cor na esfera da cabeça.
**Vessa, quem ata o sangue.** Gola e vestido leem bem de longe. De perto o vestido é um cone vermelho, a gola é papel dobrado, o rosto não tem as feições
afiadas que a ficha pede e a pele escura perde todo o volume (sem realces).
**Orin, quem forja estrelas.** Chapéu e esfera armilar identificam. O resto é preto sobre roxo escuro: mantos, cordões e estrelas somem. Rosto igual ao de Kaizz.
**Sefa, a Âncora Invertida.** O caso mais grave: cabeça raspada sem crânio modelado é literalmente um ovo, e é o centro da figura. A roupa que "cai para
cima" é um barril com um tubo embaixo. A echarpe é uma régua.
**Ilunë, a Primeira Tecelã.** O conceito é forte (véu, roda, quatro braços). O véu parece plástico moldado, o vestido é um cone, o braço de cima
nasce sem ombro. É quem mais ganha com tecido de verdade.

## 5. O que funciona e será preservado

Nomes, histórias, paletas, adereços e a silhueta de cada um (aprovados em 15/12/2026); esqueleto comum, clipes, passos, golpes de arma, tomadas das mãos e
troca de adereço por arma; tecido em movimento (`heroCloth.ts`); carregamento sob demanda, reserva em código e validador.

## 6. A tecnologia serve?

Serve. three.js com `MeshStandardMaterial` aceita textura de cor, relevo, oclusão, rugosidade e metal; o jogo só nunca os forneceu. Há **um** herói em combate
(mais Seu Eco, em uma sala) e seis na seleção, então o custo de textura não multiplica pelo número de inimigos. **Não há motivo para trocar de motor.**
O que muda é a fabricação: em vez de montar tubos com cor chapada, esculpir o herói em alta definição e transferir esse trabalho para um modelo leve.
