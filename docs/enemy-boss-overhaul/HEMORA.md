# Lady Hemora, a Castelã Carmesim: especificação

**Status:** em construção · Etapa 4. Base: `FULL_COMBAT_AUDIT.md` §6.3 e a história em `docs/chronicles/LORE_BIBLE.md`.

## 1. A ideia

Hemora cumpre sozinha os nove turnos de guarda e espera ser rendida por alguém à altura. A luta é uma **prova de esgrima**. Thornveil pergunta *onde* você
está; Morvane, *quando* você se move; Hemora pergunta **se você sabe parar**: ela é a única que pune quem ataca sem olhar.

| Fase | O que ela quer | O que muda |
|---|---|---|
| 1. A saudação | medir você | botes, corte de perto, crescentes de sangue e **a guarda** |
| 2. O cerco | encurralar | os cães cercam em vez de seguir; **a chuva** fecha um círculo de duelo |
| 3. Os nove turnos | ser vencida | labirinto que encolhe (já existe) e a **sequência dos nove turnos** |

**Regra desta luta:** nenhum círculo cai sob o jogador. A antiga chuva em círculos vira o círculo de duelo.

## 2. Os golpes

| Golpe | Tipo | Aviso | Como se lê | Como se responde | Dano | Fases |
|---|---|---|---|---|---|---|
| Três botes | físico, em linha | 0,72 s cada | faixa | sair de lado; o último deixa o núcleo à mostra | 18 (igual) | 1 a 3 |
| Riposta | físico, de perto | 0,6 s | leque | sair do alcance; agora pesa mais quando você está perto | 16 (igual) | 1 a 3 |
| **Crescentes** (refeito) | projétil com caminho próprio | 0,8 s | saem abertos para os dois lados e se fecham **onde você estava** | sair do ponto de encontro; o caminho reto até ela fica livre | 10 (igual) | 1 a 3 |
| **A guarda** (novo) | contra-ataque | 0,6 s para armar, 1,9 s armada | espada em pé diante do rosto, lâmina branca, círculo claro nos pés | **parar de atirar.** Quem espera ganha 2,3 s de núcleo à mostra. Quem acerta a guarda tem o golpe aparado e recebe um bote | 0 (o bote usa o próprio dano) | 1 a 3 |
| Cães | invocação | 1,0 s | três poças ao redor **do jogador** | abrir caminho por um dos lados | 0 | 2 e 3 |
| **A chuva** (refeito) | área, de fora para dentro | 1,4 s | chove em toda a sala, menos num círculo de 6,2 m à volta dela, por 6 s | entrar no círculo e duelar de perto | 8 a cada 0,7 s fora do círculo | 2 |
| **Os nove turnos** (novo, especial) | sequência | 1,5 s de saudação | nove lâminas atrás dela, uma se apaga a cada golpe; todos os golpes são os que você já conhece, com o mesmo aviso | responder um a um; o nono é um bote maior | os próprios; o nono, 24 | 3 |

**A guarda, regras de justiça.** Só golpe direto do jogador conta. Queimadura, veneno, reações e invocados não disparam o contra-ataque. O gelo **passa** pela guarda
e coagula a capa (a regra do gelo já existe): é a resposta de quem não quer esperar. O contra-ataque tem aviso próprio e completo. Os cães não mordem enquanto ela
está em guarda.

**Os nove turnos.** Lâmina, lâmina, crescentes, lâmina, lâmina, crescentes, lâmina, lâmina, e o nono. "Lâmina" é a riposta se você está perto e o bote se está longe.
Depois do nono ela se ajoelha 3 s com o núcleo à mostra. O primeiro vem 3 s depois de a fase 3 começar. **Golpe forte não interrompe os turnos; só o gelo.** Na primeira medição, ela perdia a postura a cada quatro segundos e o nono golpe nunca acontecia. As nove lâminas acesas são o aviso dessa resistência.

## 3. Ponto fraco

Aberto depois do terceiro bote, depois de uma guarda respeitada, quando o gelo quebra a guarda e no fim dos nove turnos. Meta: 25 a 40 % (hoje 33 %). A vida **não** muda.

## 4. Imagem

- **A espada:** em guarda, uma lâmina clara diante dela; branco quer dizer "não bata", vermelho quer dizer "saia".
- **Crescentes:** meias-luas que giram e se fecham, no lugar das bolas em leque.
- **Chuva:** riscos finos caindo só onde machuca; dentro do círculo, seco.
- **Nove lâminas** em leque atrás dela, contadas uma a uma.
- **Postura por fase** já existe; entram a saudação, a guarda e o ajoelhar.
- **Fim:** ela apresenta a espada, e só então se desfaz.

## 5. Som

Aço e tecido, não graves. Sacar, armar a guarda, aparar (o som de escudo que já existe), a chuva como um chiado que envolve, nove batidas que descem.
**Nenhum som está aprovado até uma pessoa ouvir.**

## 6. Critérios de aceite

1. Golpe direto durante a guarda dá zero de dano e inicia um único contra-ataque com aviso de 0,5 s ou mais.
2. Sem golpe direto, a guarda termina com o núcleo à mostra. Queimadura, reação e invocado não contam. Gelo passa.
3. Golpe dado antes de a guarda armar não conta.
4. Os crescentes se encontram onde o jogador estava; quem anda 1,5 m para o lado ou para a frente não é atingido.
5. A chuva nunca acerta dentro do círculo e sempre dá tempo de chegar a pé de qualquer ponto a 13 m ou menos do centro.
6. A sequência tem exatamente nove golpes, cada um com 0,5 s ou mais de aviso, e termina com abertura.
7. Os cães nascem ao redor do jogador, a 4 m ou mais, e não atacam durante a guarda.
8. Mudar de fase, quebrar a guarda ou matar cancela tudo. A mesma semente dá a mesma luta.
9. Chamadas de desenho dentro do limite no Baixo e no Médio. Medição antes e depois com `probe:bosses`.

## 7. Resultado

Imagem: `imagens/hemora-depois.jpg`. Medições: `medicoes/chefes-antes.txt` e `medicoes/hemora-depois.txt`.

| Medida (robô do projeto, **não é uma pessoa**) | Antes | Depois |
|---|---|---|
| Lutas medidas | 6 | 8 |
| Duração da luta | 56 s | 53 s |
| Golpes diferentes usados | 4 de 5 | 7, mais o nono turno |
| Repete o golpe anterior | 28 % | 8 % |
| O bote, parte dos ataques | 44 % | 22 % |
| A riposta | nunca usada | 11 % |
| Dano total por luta | 81 | 80 |
| Núcleo à mostra | 33 % | 32 % |
| Os nove turnos chegam ao nono golpe | não existiam | em 4 de 8 lutas; nas outras ela cai antes |
| Vida do chefe | igual | igual |

O robô foi ensinado a parar de atirar na guarda e a entrar no círculo seco. Por isso os números **não** dizem se uma pessoa vai entender os dois sinais.

| Critério | Situação | Prova |
|---|---|---|
| 1 a 3. A guarda | cumpridos | `hemora.test.ts` |
| 4. Os crescentes erram quem anda 1,5 m | cumprido (no máximo um dos quatro toca) | `hemora.test.ts` |
| 5. A chuva | cumprido | `hemora.test.ts` |
| 6. Nove golpes, com aviso e abertura no fim | cumprido | `hemora.test.ts` |
| 7. Os cães | cumprido | `hemora.test.ts` |
| 8. Cancelar tudo; mesma semente, mesma luta | cumprido | `hemora.test.ts` |
| 9. Limite de desenhos | cumprido: 70 de 180 no Baixo, 87 de 195 no Médio | `renderstats --check` |

### Notas

Mesma régua dos outros dois: código, imagens e medições. Nenhuma passa de 8 sem gente jogando.

| Área | Antes | Depois | Por quê |
|---|---|---|---|
| Visual | 7 | 8 | a coroa de nove lâminas que se apaga, a lâmina branca da guarda, chuva só onde machuca |
| Som | 4 | 7 | aço e seda, sem graves; nove notas que descem; **ninguém ouviu ainda** |
| Animação | 7,5 | 8 | saudação, guarda de lado, braços abertos, e um fim de joelhos com a espada apresentada |
| Variedade | 4 | 8 | contra-ataque, tiros em arco, área invertida, sequência |
| Sinais | 7 | 8 | branco pede espera, vermelho pede saída; a chuva é pintada exatamente onde cai |
| IA | 4 | 7 | responde ao que o jogador faz: apara, escolhe lâmina ou bote pela distância, segura os cães |
| Equilíbrio | 5 | 6 | mesma duração e mesmo dano; falta gente |
| Diversão | sem dado | sem dado | precisa de jogador |
| Rejogar | 5 | 6 | cada luta muda conforme o jogador bate ou espera |
| Desempenho | 7 | 7 | dentro do limite; quadros por segundo em máquina real seguem sem medida |

## Etapa 7

Ela já não fica presa no próprio labirinto: sem ver o jogador por 1 s, procura e atravessa os muros de sangue. Ver [POLIMENTO.md](POLIMENTO.md) §2.
