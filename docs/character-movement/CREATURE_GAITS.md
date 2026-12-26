# O andar das criaturas

**Estado:** especificação escrita antes do código. Etapa 5 do pedido, começando pelos sete inimigos comuns da Floresta e o Cervo-Lanterna.
Os outros biomas e os chefes seguem o mesmo sistema depois que esta parte for vista em jogo.

## O problema

As pernas são parte da mesma malha do corpo e não se mexem. Todos os inimigos sobem e descem com o mesmo seno, na mesma frequência, qualquer
que seja a velocidade ou o peso (problemas M2 e M7 da auditoria).

## Como resolver sem custo de desenho

- As patas viram ossos **dentro da mesma malha**. O modelo não muda: os dados dizem onde cada pata começa e termina, e cada ponto da malha perto
  dela passa a seguir o pé, mais quanto mais longe do quadril. O contorno usa os mesmos pesos.
- Um pé que apoia fica parado no chão; o corpo passa por cima dele e o próximo passo vai para onde o corpo está indo.
- O balanço vem da **distância andada**, não do relógio. Parar o corpo para o balanço.

## Cada um com o seu movimento

| Criatura | Categoria (dados do jogo) | Como anda |
|---|---|---|
| Thornling | leve, 3,4 m/s, 34 de vida | quatro patas em trote curto e nervoso, corpo quicando |
| Sporecaster | conjurador, 2,6 m/s | arrasta o manto sobre seis fios que rastejam, balança de lado, o chapéu atrasa e volta |
| Duskstalker | ágil, 5,2 m/s | duas pernas, passada longa e rasteira, corpo quase sem subir; no bote as pernas ficam para trás |
| Barkhide | pesado, 1,9 m/s, 125 de vida | seis raízes em dois grupos de três, tomba de um lado para o outro, assenta a cada passo, vira devagar |
| Hollow Shaman | mágico, 2,4 m/s | desliza com ondulação lenta e planta o cajado a cada passo |
| Gloomwing | voador, 4,4 m/s | bate asas mais depressa ao acelerar, o corpo sobe com a batida, inclina nas curvas, recolhe as asas no mergulho |
| Bramblebomb | explosivo, 3,9 m/s | pula; achata ao cair e estica ao subir |
| Lantern Stag | apoio, 3,0 m/s | quatro patas em passo de quatro tempos, leve, a lanterna balança com a aceleração |

Todos variam um pouco de um passo para o outro, e dois da mesma espécie nunca andam em sincronia. Parados, mudam o peso de lado e olham em volta.

## Os outros biomas

Aprovado pelo dono em 2026-12-26 a partir da Floresta. São 19 inimigos; a Prisão só tem chefes. O sistema ganha quatro recursos, cada um porque
algum corpo precisa dele:

- **Coluna:** ossos ao longo do corpo que passam uma onda da cabeça à cauda.
- **Barra:** a ponta de baixo de um manto atrasa quando o corpo anda e balança de volta quando para.
- **Borda:** quem não tem pernas e é de pedra anda de quina, e a quina de baixo nunca afunda no chão.
- **Flutuar:** sobe e desce devagar e se inclina para onde vai.

| Bioma | Criatura | Como anda |
|---|---|---|
| Catacumbas | Drowned Lamplighter | manca: um passo forte e um fraco, finca o gancho e arrasta a mortalha encharcada |
| | Bone Carillon | três pernas de osso, uma de cada vez; o corpo passa alto e os sinos balançam atrasados |
| | Vertebra Crawler | dez patas em onda, a coluna serpenteia |
| | Crawler Half | seis patas, onda mais curta e mais nervosa, tropeça |
| | Echo Thief | corre na ponta dos pés, dobrado, e o saco pesado joga o corpo de lado |
| Cidadela | Standard-Bearer | marcha solene, o estandarte sobe e finca a cada passo, a saia arrasta |
| | Bolt Shieldbearer | passos curtos e retos atrás do portão, quase sem balançar |
| | Gear Executioner | o mais pesado da Cidadela: passada larga, tomba e assenta |
| | Bloodletter Gargoyle | voo de pedra: batidas lentas e fundas, depois plana e afunda |
| | Blood Hound | galope: patas da frente, patas de trás, as costas arqueiam |
| Ruínas | Wandering Glyph | flutua como folha ao vento, girando no próprio eixo |
| | Prismatic Sentinel | pedestal de mármore que anda de quina em quina |
| | Bibliophage | salta em galope curto e a capa bate como mandíbula |
| | Paper Bird | bate as asas depressa, plana e despenca, nunca em linha reta |
| | Faceless Scribe | desliza ereto, com as páginas da barra arrastando |
| Vazio | Inverse Shard | é puxado: inclina para trás do movimento, aos trancos |
| | Light Devourer | arrasta a boca sobre quatro garras curtas, pesado |
| | Unthreaded Weaver | flutua mole e os fios da barra ficam para trás |
| | Broken Hourglass | cambaleia em círculo sobre a base, como moeda que vai parar |

## O que não muda

Velocidade, direção, tempo de ataque, avisos no chão, áreas de acerto e colisões: nada em `src/sim` é tocado. A mudança é só no desenho.

## Critérios de aceite

1. O pé apoiado de quem tem patas anda menos de 0,3 m/s em relação ao chão, em frente, de lado e em curva, com o modelo real.
2. Parado, nenhum pé fica no ar depois de 0,8 s. Girar no lugar faz as patas darem passos.
3. A 30, 60 e 144 quadros por segundo, a mesma distância dá a mesma fase (diferença menor que 2 %).
4. O corpo do modelo, longe das patas, não muda de forma: em repouso a malha é idêntica à de antes.
5. Nenhum desenho a mais por inimigo; memória da placa liberada ao morrer.
6. Dois animais diferentes nunca têm os mesmos números. Em cada bioma, o de mais vida balança mais devagar, vira mais devagar e assenta mais.
7. Congelado, para no meio do passo. Morrendo, não anda.
8. Filmado no jogo antes e depois.
9. Os dados das patas batem com o modelo: há malha no quadril e no pé de cada pata descrita.
10. A quina de baixo de quem anda de quina fica entre 0 e 3 cm do chão.
11. A barra fica para trás ao andar e volta ao lugar em 1,5 s parado.
