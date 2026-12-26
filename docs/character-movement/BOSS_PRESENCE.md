# A presença dos chefes

**Estado:** implementada em 2026-12-26, aguarda o dono (`BOSSES_REPORT.md`). Escrita antes do código. Etapa 6 do pedido. O andar usa o sistema de `CREATURE_GAITS.md`, aprovado pelo dono; aqui está só o
que um chefe tem a mais.

## O problema (visto na filmagem de hoje, `antes`)

- O corpo não se mexe: sobe e desce com o mesmo seno dos inimigos antigos e desliza.
- Todo golpe, de qualquer chefe, é o mesmo gesto: um braço recua e aparece levantado por um décimo de segundo. Sino, muralha de raízes e chuva de
  sangue têm a mesma pose.
- Quando se inclina, o corpo inteiro gira a partir do chão, com a barra do manto junto.
- Mudar de fase, ser apagado e morrer não têm corpo nenhum.
- O Seu Eco ainda usa o modelo antigo do herói, sem animação, enquanto quem joga já usa o modelo novo.

## O que um chefe ganha

1. **Golpes com corpo inteiro.** Cada golpe tem uma pose de preparo e uma de impacto, em dados: tronco, altura e os dois braços. O preparo termina
   antes do golpe e segura; o impacto é rápido; a volta é lenta.
2. **Cintura.** A barra de quem arrasta manto ou raízes fica assentada no chão. O tronco se curva e torce por cima dela.
3. **Postura por fase.** A cada fase o corpo se porta de outro jeito.
4. **Reações.** Ao mudar de fase, dobra com o golpe e se ergue. Apagado ou aberto, cede. Ao morrer, desaba enquanto se desfaz. Ao surgir, chega erguido.
5. **O Seu Eco é quem joga:** o mesmo modelo, os mesmos clipes e o mesmo andar do herói da partida, em sombra.

## Cada um

| Chefe | Corpo | Como anda e se porta |
|---|---|---|
| Thornveil | árvore presa ao chão | oito raízes rastejam em onda e puxam o tronco; na fase 3 se arranca, fica mais alto e anda sobre elas |
| Morvane | gigante afogado e curvado | arrasta uma perna, apoia a mão no chão, o sino nas costas balança atrasado |
| Ember | cera que queimou demais | fina e inquieta como a chama: treme, escorrega depressa |
| Tallow | cera derretida | pesada: avança em ondas, achata e se recolhe |
| Lady Hemora | duelista | passo medido, tronco ereto, a capa atrasa; o bote é o corpo todo atrás da lâmina |
| Archivist | corcunda de livros | desliza curvado; a roda de mãos anda em tiques, não gira lisa |
| Unraveler | tesoura suspensa | pende de um fio, é puxado aos trancos; as lâminas abrem no preparo e fecham no corte |
| Hollow Crown | coroa sem ninguém | flutua alta e quase parada; as mãos mandam |
| Hollow Mantle | manto com um tear dentro | anda de quina em quina, como móvel sendo empurrado |
| Your Echo | quem joga | anda, lança e se esquiva com os clipes do herói |

## O que não muda

Tempo de aviso, área de acerto, dano, velocidade, colisão, padrões e fases: nada em `src/sim`. Os avisos no chão são os mesmos.

## Critérios de aceite

1. Todo golpe de todo chefe tem pose própria nos dados, e duas poses de preparo do mesmo chefe são diferentes entre si.
2. No fim do aviso o corpo já está a 85 % ou mais do preparo; 0,1 s depois do golpe sair, a 70 % ou mais do impacto.
3. No fim do aviso mais curto, o corpo olha para onde o golpe vai (erro menor que 12° partindo de 90°).
4. A barra assentada fica no chão: com o tronco curvado, ela não sobe nem afunda mais que 6 cm.
5. As regras de pés, congelamento, quadros por segundo e memória de `CREATURE_GAITS.md` valem também para os chefes.
6. Nenhum desenho a mais por chefe, menos no Seu Eco, que segue dentro do limite do Low e do Medium.
7. Filmado antes e depois, cada um na própria sala.
