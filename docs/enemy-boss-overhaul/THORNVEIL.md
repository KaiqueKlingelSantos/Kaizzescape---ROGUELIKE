# Thornveil, o Guardião Enraizado: especificação

**Status:** implementado, aguardando você jogar e ouvir · Etapa 2. Base: `FULL_COMBAT_AUDIT.md` §6.1 e a história em `docs/chronicles/LORE_BIBLE.md`.

## 1. A ideia

Ele foi o último guarda dos lampiões de Osmery. Cada viajante pendurava uma luz antes de partir; o último que ele deixou passar nunca mandou notícia.
Desde então, **ele não deixa ninguém sair**. A luta conta isso:

| Fase | O que ele quer | O que muda no corpo | O que muda na luta |
|---|---|---|---|
| 1. A guarda | medir você | três lampiões apagados pendem dos galhos | golpes um a um; o chão avisa |
| 2. A mata fecha | cercar | espinhos crescem nos ombros e na coroa; a borda vira espinheiro | dois sulcos ao mesmo tempo, varredura, ninhada |
| 3. Arrancado | impedir a saída | as raízes apodrecem; os lampiões acendem | persegue, e faz "A Última Lanterna" |

## 2. Os golpes

"Aviso" é quanto tempo há antes do dano. Todo sinal no chão tem o tamanho exato do golpe.

| Golpe | Tipo | Aviso | Como se lê | Como se evita | Dano | Fases |
|---|---|---|---|---|---|---|
| Pisada de raiz ×3 | área sob você | 0,9 s | círculo; raízes saem do chão | continuar andando | 20 (igual) | 1 a 3 |
| **Raiz caçadora** (novo) | perseguição | 0,8 s + 0,6 s por marca | trilha de marcas que vem até você | sair de lado: ela vira pouco | 14 | 1 a 3; duas a partir da 2 |
| **Queda do galho** (novo) | físico, em linha | 1,0 s | faixa de 9 m; o galho sobe atrás dele | um passo para o lado | 21 | 1 a 3 |
| Garra | físico, de perto | 0,7 s | leque | sair do alcance | 22 (igual) | 1 a 3 |
| Anel de espinhos | projétil | 0,8 s | dobra-se sobre o coração | passar entre dois espinhos | 10 (igual) | 1 a 3 |
| Muro de raiz | terreno | 1,2 s | faixa com vão de 3 m | ir para o vão | 12 (igual) | 1 e 2 |
| Ninhada | invocação | 1,1 s | braços erguidos, gaiola aberta | acertar o coração, usar as bombas contra ele | 0 | 2 e 3 |
| Varredura de vinha | varredura | 1,0 s | o leque enche **do lado em que começa**, com setas | correr para o lado de onde ela vem, ou atrás dele | 16 (igual) | 2 e 3 |
| Espiral | projétil | 0,9 s | gaiola aberta, gira | andar com o giro | 9 (igual) | 2 e 3 |
| **A Última Lanterna** (novo, especial) | ritmo | 2,4 s | ele finca os pés, os três lampiões acendem | ficar entre as faixas e trocar de vão a cada lampião que apaga | 18 | 3 |

**A Última Lanterna.** Três ondas de oito faixas de raiz que saem dele. Entre uma onda e outra, as faixas giram meio vão. Cada onda apaga um lampião:
a contagem está no corpo dele. O coração fica exposto da preparação até o fim do descanso. É o ponto alto da luta e a melhor hora de bater.

## 3. Ponto fraco

Hoje a gaiola fica aberta 49 % da luta. Passa a abrir só na ninhada, na espiral, no especial e no descanso da queda do galho. O anel de espinhos e o muro
passam a ser feitos com ela fechada. Meta: de 25 a 40 % da luta. A vida **não** muda.

## 4. Decisão

- Não repete o último golpe se tiver outro pronto (peso ×0,2).
- Cada golpe pode ter preferência por distância: longe, a raiz caçadora e o galho pesam mais; perto, a garra.
- A primeira Última Lanterna vem de 4 a 6 s depois de ele se arrancar.

## 5. Imagem

- **Raízes de verdade:** feixes de espinhos sobem do chão em 0,1 s, ficam e voltam. Valem para a pisada, a caçadora e o especial. Uma só malha repetida.
- **O galho:** uma raiz de 9 m se ergue atrás dele durante o aviso e desaba no golpe; fica caída no descanso.
- **Crescimento:** espinhos novos nascem na mudança de fase, em vez de aparecer prontos. Na fase 3 a madeira escurece.
- **Fim:** ele cai de joelhos com os três lampiões acesos, as raízes voltam ao chão e luzes sobem dele. Dura 1,6 s e termina quando o portal abre, como antes.

## 6. Som

Voz de aviso própria, somada ao toque comum de perigo: madeira que range (golpe de corpo), terra que corre (raiz caçadora), corda de lampião (especial).
Morte: um rangido longo e três sinos suaves. **Nenhum som está aprovado até uma pessoa ouvir.**

## 7. Critérios de aceite

1. O golpe em linha acerta exatamente dentro da faixa avisada, e nunca duas vezes na mesma onda.
2. Todo golpe novo avisa por 0,6 s ou mais (0,5 s é o mínimo do projeto).
3. Um jogador que corre de lado a 6 m não é pego pela raiz caçadora; parado, é.
4. Em cada onda do especial existe lugar seguro a 3 m ou mais do chefe, e dá para andar de um vão ao outro sem esquiva.
5. O chefe não repete o golpe anterior quando há outro pronto, na grande maioria das vezes.
6. Mudar de fase ou matar o chefe cancela marcas, faixas e raízes.
7. A mesma semente dá a mesma luta.
8. Chamadas de desenho dentro do limite no Baixo e no Médio.
9. Medição antes e depois com `probe:bosses`.

## 8. Resultado

Imagens: `imagens/thornveil-antes.jpg` e `imagens/thornveil-depois.jpg`. Medições: `medicoes/chefes-antes.txt` e `medicoes/thornveil-depois.txt`.

| Medida (robô do projeto, **não é uma pessoa**) | Antes | Depois |
|---|---|---|
| Lutas medidas | 6 | 8 |
| Duração da luta | 47 s | 50 s |
| Golpes diferentes usados | 7 | 10 |
| Repete o golpe anterior | 6 % | 1 % |
| Coração exposto | 49 % da luta | 40 % |
| Ataques por minuto | 20,9 | 20,3 |
| Vida do chefe | igual | igual |

| Critério | Situação | Prova |
|---|---|---|
| 1. Faixa acerta só dentro do aviso, uma vez por onda | cumprido | `thornveil.test.ts` |
| 2. Aviso de 0,6 s ou mais | cumprido | `thornveil.test.ts` |
| 3. A caçadora não pega quem corre de lado | cumprido na simulação | `thornveil.test.ts` |
| 4. Sempre há lugar seguro no especial | cumprido na simulação | `thornveil.test.ts` |
| 5. Quase não repete golpe | cumprido (1 %) | medição |
| 6. Fase nova ou morte cancela tudo | cumprido | `thornveil.test.ts` |
| 7. Mesma semente, mesma luta | cumprido | `thornveil.test.ts` |
| 8. Limite de desenhos | cumprido: 53 de 180 no Baixo, 71 de 195 no Médio | `renderstats --check` |
| 9. Medição antes e depois | feita | tabela acima |

**O que a medição não resolve.** A varredura de vinha acerta o robô em 0,83 de cada vez (antes, 1,0). O robô não sabe ler o sentido do leque; uma pessoa
pode ler. É a primeira coisa a observar quando alguém jogar. O coração exposto está no teto da meta, não no meio.

### Notas

São do código, das imagens e das medições. Nenhuma passa de 8 sem gente jogando; "diversão" segue sem nota.

| Área | Antes | Depois | Por quê |
|---|---|---|---|
| Visual | 7 | 8 | raízes, galho e lampiões são só dele; o corpo muda com a fase |
| Som | 4 | 6 | uma voz para cada golpe, contagem dos lampiões, morte própria; **ninguém ouviu ainda** |
| Animação | 7,5 | 8 | três golpes novos com o corpo inteiro e um fim com pose |
| Variedade | 5 | 8 | círculo, trilha, faixa, leque, anel e ritmo |
| Sinais | 7 | 8 | a varredura mostra de que lado começa; todo sinal tem o tamanho do golpe |
| IA | 4 | 6 | lembra o último golpe e escolhe pela distância; não aprende hábitos do jogador |
| Equilíbrio | 5 | 6 | ponto fraco mais raro e mesma duração; falta gente |
| Diversão | sem dado | sem dado | precisa de jogador |
| Rejogar | 5 | 6 | lado da varredura, giro do especial e trilhas mudam a cada luta |
| Desempenho | 7 | 7 | dentro do limite; quadros por segundo em máquina real seguem sem medida |
