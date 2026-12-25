# Peça piloto: Runa Explosiva em magia pura e em fogo

**Data:** 25/12/2026 · **Estado:** implementada, aguardando a sua aprovação. As outras magias não mudaram de aparência.

## O que mudou

| Parte | Antes | Agora |
|---|---|---|
| Preparação | nada | com o botão apertado, fios se juntam no chão, no ponto onde a magia vai cair, e um sopro baixo sobe |
| Golpe | disco liso de uma cor cobrindo a área inteira | núcleo pequeno e frente rasgada que corre até a borda |
| Forma | igual para todos os elementos | magia pura: fios que estouram e chicoteiam. Fogo: tufos de chamas que se soltam do chão |
| Resto | alguns pontos | fios caídos que somem, ou queimado com veios de brasa e fumaça |
| Muro | o efeito passava por cima | o efeito para onde o dano para |
| Inimigo atingido | achatava e ficava branco | tomba para longe do golpe conforme o peso, e brilha na cor da magia |
| Inimigo que cambaleia | nada | fica curvado e tonto enquanto a regra durar |
| Som | um baque para tudo | três camadas próprias: baque, matéria e cauda |
| Pausa de impacto | só em crítico, reação e elite | também na explosão que acerta: 0,024 s na Runa, 0,035 s no Meteoro |

A Runa do Meteoro usa a mesma peça em tamanho maior. A inclinação, o cambaleio e o brilho mais fraco valem para todos os golpes.

**Defeito antigo corrigido:** quem morria ficava branco até sumir, porque a contagem do clarão parava com a morte.

**Não mudou:** dano, alcance, colisão, recarga e custo. A pausa de impacto é o único número de jogo novo. Ela segue o
limite que já existia (uma a cada 0,25 s) e a opção que a desliga.

## Medidas

| Medida | Antes | Agora |
|---|---|---|
| Chamadas de desenho nas cenas de explosão, limite 195 | 71 a 108 | 73 a 109 (até 9 a mais na mesma cena) |
| Maior área estourada em branco, Runa pura | 0,25 % | 0,10 % |
| Maior área estourada em branco, fogo | 0,03 % | 0,02 % |
| Pico do som, de 0 a 1 | 0,11 | 0,10 (pura), 0,14 (fogo), 0,16 (meteoro) |

A área em branco já era pequena. O que incomodava era o disco liso, e isso só aparece nas imagens.

## Imagens

`depois/antes-e-depois.jpg` e `antes-e-depois.mp4` (2,5 vezes mais lento): a mesma cena, a mesma semente e os mesmos instantes.
Olhei também a multidão, a morte, o chefe e "Reduzir clarões".

## O que ninguém verificou ainda

- **Quadros por segundo em computador de verdade.** Aqui tudo é desenhado sem placa de vídeo.
- **O som de ouvido.** Medi volume e duração; não ouvi.
- **Se é gostoso de jogar.** Só você e outros jogadores podem dizer.

## Para você decidir

1. É esta a cara do combate?
2. O fogo está na medida, ou quer mais forte ou mais discreto?
3. O inimigo tombando ajuda a sentir o golpe, ou distrai?

Com o seu "sim", a ordem é: explosão dos outros oito elementos; projéteis e áreas; lança, corrente e golpe básico; mortes e
sinais de chefe; ajuste fino.
