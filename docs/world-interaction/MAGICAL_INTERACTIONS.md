# Magia no ambiente: projeto

**Fase:** 3 do pedido "World Interaction & Secret Discovery Overhaul". **Status:** IMPLEMENTADA, AGUARDANDO VALIDAÇÃO do dono.

## 1. A regra que o jogador aprende

> O chão que fere tem um ponto fraco. A magia certa o acalma por alguns segundos.

É sempre uma vantagem, nunca uma exigência. Sem o elemento, o jogo é o de antes: a mancha se contorna, e o gerador já garante que toda porta alcança o centro da sala sem pisar nela.

## 2. O que existe no jogo

- **Elementos reais:** fogo, gelo, raio, veneno, arcano, sombra, luz, gravidade, sangue e natureza. Cada um é um sigilo de infusão (`sigil.element.*`).
- **Elemento inicial dos heróis:** Kaizz fogo · Brann luz · Vessa sangue · Orin arcano · Sefa gravidade · Ilunë fogo e gelo.
- **Já respondiam à magia:** objetos quebráveis (resistência por elemento, sem resposta visível: WI-09), o portão de raízes (fogo, com o sangue como alternativa) e as paredes secretas (qualquer golpe).
- **Chão perigoso, medido em 200 andares por mundo, sem chefe nem sala secreta:** 25 a 27 % das salas têm uma mancha, de 7 a 8 blocos em média. Nas Catacumbas, 39 %, com 42 blocos, por causa das criptas alagadas. **Só o herói se fere nele**; os inimigos passam.

## 3. O chão responde

| Mundo | Chão | Elemento | O que acontece | Alastra | Dura |
|---|---|---|---|---|---|
| Floresta | Espinheiro | **Fogo** | Queima; ficam tocos e cinza com brasas | 2 blocos | 6 s |
| Catacumbas | Água Negra | **Gelo** | Congela numa placa que sustenta | 1 bloco | 8 s |
| Cidadela | Fonte de sangue | **Sangue** | O sangue obedece e coagula em crosta | 1 bloco | 7 s |
| Ruínas | Glifo instável | **Arcano** | A escrita se fixa e para de ferir | 1 bloco | 7 s |
| Vazio | Fenda nula | **Gravidade** | As pedras em volta são puxadas e fecham o buraco | 1 bloco | 7 s |

- **Como acertar:** qualquer entrega do herói com o elemento. Um projétil age no bloco por onde passa; explosão, área, raio, corrente e estilhaços, em toda a forma deles.
- **Bloco acalmado:** não fere nem atrasa o herói. Acertar de novo renova o tempo.
- **Volta:** no último 1,5 s a cobertura treme, racha e afunda, com som. Depois o chão fere como antes. Nada some para sempre.
- **Salas de chefe não respondem**, e a das Gêmeas de Cera também não. Ali o chão é ataque do chefe, com ritmo já medido.
- **Raio, veneno, sombra, luz e natureza** não acalmam nada nesta fase. "Não faça cada objeto responder a todas as magias."

## 4. A luz mostra o que não se encosta

Magia de **luz** que passa a até 3,5 blocos de uma parede secreta faz as frestas dela brilharem por 2 s, no máximo uma vez a cada 3 s. Não abre, não marca o mapa e não escreve nada. Sem luz, valem as três pistas de sempre.

## 5. O objeto diz o que sente (WI-09)

| Golpe | Antes | Agora |
|---|---|---|
| Elemento a que ele resiste | Igual a qualquer golpe | Baque surdo e pouca lasca; quase não balança |
| Elemento a que ele é fraco | Igual | Balança mais, solta mais lascas, som mais aberto |
| Neutro | – | Como antes |

O dano não muda.

## 6. Quanto isto facilita

Nenhum número de dano, vida, custo ou recompensa muda. A regra enfraquece um perigo que só o herói sofre, então só pode **facilitar**, e só para quem leva aquele elemento àquele mundo.

**Medido com o robô**, 20 jornadas por mundo, com o herói que já começa com o elemento. Vida perdida por luta; entre parênteses, a parte que é do chão:

| Mundo e herói | Antes | Depois |
|---|---|---|
| Floresta, Kaizz | 3,5 % (3,2) | 2,1 % (1,7) |
| Catacumbas, Ilunë | 24,4 % (18,1) | 15,9 % (9,1) |
| Cidadela, Vessa | 5,8 % (2,8) | 2,5 % (0,3) |
| Ruínas, Orin | 17,6 % (4,3) | 14,0 % (0,7) |
| Vazio, Sefa | 9,5 % (8,5) | 3,6 % (2,4) |

- **A queda vem quase toda do chão.** O que os inimigos tiram fica parecido.
- **O robô não desvia das manchas**, por isso perde tanto nelas. Quem já desvia ganha espaço para lutar, não essa vida toda. Estes números são o teto do efeito, não a previsão para uma pessoa.
- **O caso a observar é o das Catacumbas**, onde a mancha é grande. Se pessoas acharem fácil demais, o ajuste é um só: a duração, em `src/data/ground.ts`.
- Com Kaizz fora da Floresta, as medidas de antes e depois são iguais: sem o elemento, o jogo é o mesmo.

Repetir: `KZS_ENCOUNTER_HERO=char.ilune KZS_ENCOUNTER_PROBE=abyssal_catacombs KZS_ENCOUNTER_RUNS=20 npx vitest run tests/encounter.probe.test.ts --disable-console-intercept`.

## 7. Segurança

1. Nenhum caminho depende disto. O bloco continua sendo o mesmo tipo no mapa, então rota, validação e gerador não mudam.
2. O estado é do andar e some com ele. Nada é gravado; a versão da gravação continua 5.
3. Mesma semente e mesmas ações, mesmo resultado.
4. Sem alocar memória por quadro; no máximo um desenho a mais por andar.

## 8. Critérios de aceite

1. Nos cinco mundos: o elemento certo acalma, os outros nove não.
2. Bloco acalmado não fere nem atrasa; fere de novo quando acaba, e o aviso vem 1,5 s antes.
3. Cada tipo de entrega age: projétil, explosão, área, raio, corrente e estilhaço.
4. Sala de chefe e sala das Gêmeas não mudam.
5. A cobertura é diferente nos cinco mundos, por forma e não só por cor, e foi vista no jogo.
6. A luz faz a parede brilhar e não a abre.
7. O dano aos objetos é idêntico ao de antes.
8. Limites Low 180 e Medium 195 mantidos; teste de memória sem crescimento.

## 9. Resultado

![Os cinco chãos antes, durante e depois da magia; embaixo, a luz nas juntas da parede](imagens/chao-responde.jpg)

| Critério | Resultado | Como foi verificado |
|---|---|---|
| 1 a 4, 6 e 7 | Atendidos | Testes automáticos (`tests/ground.test.ts`, 22) |
| 5 | Atendido | Visto no jogo, nos cinco mundos, parado, sendo atingido e calmo; a volta, na Floresta |
| 8 | Atendido | 45 a 50 desenhos nas cenas filmadas; verificação de desenhos e teste de memória |

- **Corrigido ao ver no jogo:** o contorno vermelho de perigo aparecia em volta da crosta da Cidadela, já segura. O gelo tinha uma cor inválida que apagava a tela. As duas falhas agora têm teste.
- **Não visto:** a diferença de balanço e lascas dos objetos (§5) foi testada nos eventos, não filmada.
- **Não ouvido:** nenhum som desta fase.

**Fora do alcance daqui:** saber se as pessoas descobrem a regra sozinhas, e se os sons são bons.
