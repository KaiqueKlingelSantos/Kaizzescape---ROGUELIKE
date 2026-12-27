# Relatório da implementação

**Status:** IMPLEMENTADO, AGUARDANDO VALIDAÇÃO DO DONO.

![Antes](imagens/v2-antes.jpg)
![Ouro em três tamanhos, depois](imagens/v2-ouro.jpg)
![Elite, chefe, baú e muitos itens, depois](imagens/v2-depois.jpg)
![Os cacos das Catacumbas, Cidadela, Ruínas e Vazio](imagens/v2-biomas.jpg)

## Existia e foi mantido

Formas dos itens, baús, ímã, trava, revelação, chances, quantias, preços, gravação (versão 5).

## Corrigido

| Problema | Solução |
|---|---|
| Ouro mudava ao ser dividido | moedas inteiras que somam o total; a fração passa para o próximo prêmio |
| Invocados que valem 0 pagavam 1 | não pagam |
| Ouro perdido no portal | vai junto, uma vez só |
| Item invisível com o lote cheio | o lote cresce |
| Item preso dentro de pedra | é solto |
| Campo `life: 40`, que nada lia | removido; nada expira, e há teste disso |
| Mana recebida contava a mais no registro com a barra quase cheia | conta só o que entrou |

### Efeito na economia, medido com o mesmo robô

| Mundo | Devido por andar | Recebido antes | Recebido agora |
|---|---|---|---|
| Floresta | 280 | 268 (14 no chão) | 280 |
| Catacumbas | 329 | 369 | 352 |
| Cidadela | 441 | 449 | 442 |
| Ruínas | 482 | 511 | 481 |
| Vazio | 594 | 560 (39 no chão) | 594 |

Nenhum valor de tabela mudou. O que mudou foi o erro de conta: **Catacumbas e Ruínas pagam cerca de 5 % e 6 % a menos** do que o erro pagava; Floresta e Vazio, 4 % e 6 % a mais, porque nada fica para trás. Nas Catacumbas o recebido passa do devido porque inimigos que valem menos de 1 continuam pagando uma moeda.

## Criado

Três tamanhos de ouro; momento do elite e do chefe; cacos de cinco mundos; fila e desvio na coleta; anel do épico e do lendário; fios subindo no baú secreto; barra e número da mana; salto maior do contador; avisos pela raridade; quatro sons.

## Pendente

- Ouvir os sons (humano).
- Filmar o baú secreto das Catacumbas e uma luta cheia.
- LT-18: sigilo comum no baú secreto de um perfil novo. Espera autorização.

## Notas

Sem ninguém jogando, nenhuma passa de 8.

| Categoria | Nota | Por quê |
|---|---|---|
| Identidade visual | 7,5 | formas próprias e cinco mundos reconhecíveis nos filmes |
| Ouro | 7,5 | três tamanhos distintos lado a lado |
| Cura e mana | 7 | leitura clara; a mana agora responde |
| Bênçãos | 6,5 | forma própria, mas quase nada novo nesta rodada |
| Queda | 7,5 | quatro quedas diferentes |
| Ímã | 7,5 | nenhuma perda em 38 mil; o gosto da curva é humano |
| Absorção | 7 | diferente por tipo |
| Baús | 7,5 | seis baús, piloto aprovado |
| Raridades | 7,5 | luz, tempo, anel e aviso; épico não filmado |
| Prêmio de chefe | 7 | visto só com Thornveil |
| Interface | 7 | agrupada e com raridade; não testada em luta cheia |
| Som | sem nota | ninguém ouviu |
| Desempenho | 7 | limites cumpridos; falta placa de vídeo real |
| Exatidão da economia | 8 | soma exata em teste e em 50 andares |
