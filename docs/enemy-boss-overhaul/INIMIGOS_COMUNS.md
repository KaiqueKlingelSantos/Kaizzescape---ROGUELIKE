# Inimigos comuns: especificação

**Status:** IMPLEMENTADA, AGUARDANDO VALIDAÇÃO (ninguém jogou nem ouviu) · Etapa 6. Base: `FULL_COMBAT_AUDIT.md` §1 (ID-2, ID-9), §2 e §8.

## 1. O problema

27 criaturas com modelo, andar e queda próprios, mas todas **se agacham igual** antes de bater (ID-9) e **avisam com o mesmo bipe** (ID-2). Cinco delas não cumprem a ideia que têm: o bando não
age em bando, o caçador ataca pela frente, o tanque quase nunca alcança, os cães só seguem atrás.

**O que não muda:** vida, velocidade, custo, quem aparece em cada sala, dano dos golpes que já existem, o bipe "agora", o limite de atacantes (2 de perto, 3 de longe). Todo golpe novo que fere tem
aviso no chão de pelo menos 0,5 s, do tamanho exato do que fere.

## 2. Corpo e voz (todas as 27)

- **Pose por golpe.** O corpo inteiro se arma e golpeia: inclina, gira, recua, sobe. O mesmo motor dos chefes (`bossPoser.ts`), dados em `src/data/creaturePoses.ts`. Tempos do motor: armado a 78 % do
  aviso, golpe em um décimo de segundo.
- **Voz por criatura.** Um som próprio no aviso, por cima do bipe (o bipe diz "agora"; a voz diz quem), outro quando se fere e outro ao cair. Matéria de cada uma: madeira, água, osso, ferro, papel, vidro.

## 3. Regras novas

| Criatura | Regra | Como se responde |
|---|---|---|
| **Espinhento** | *Um, depois o outro.* Só um ataca por vez; quando o golpe dele sai, o companheiro mais perto responde logo em seguida. A resposta não chama outra. | esquivar duas vezes, no ritmo |
| **Espreitador** | *Nunca de frente.* Dá a volta para as suas costas. Se passa 2,5 s à sua frente, some na sombra e corre até lá. Um golpe o revela e o deixa tonto. | virar-se para ele; acertá-lo na sombra |
| **Bruto de Casca** | *A terra vai na frente dele.* O golpe levanta uma fila de quatro raízes na direção em que olhou. Passa a golpear de até 6 m. | sair da linha |
| **Acendedor Afogado** | *Deixa o chão molhado.* O feixe larga poças por onde passa; elas atrasam e secam em 3 s. | andar no sentido contrário ao feixe |
| **Cão de Sangue** | *Cercam.* Dividem o círculo à sua volta e quem está atrás ataca primeiro. | escolher um lado e abrir caminho |
| **Lança-Esporos** | *O que ele planta fica.* A cada saraivada, um esporo cai onde você estava e pulsa duas vezes. | não voltar para lá |
| **Xamã Oco** | *Mostra quem vem, e onde.* Dois círculos no chão durante a chamada; quem ele chama nasce ali. | interromper, ou esperar no lugar certo |
| **Rastejador de Vértebras** | *Chicoteia de lado a lado.* O golpe varre meia-volta, no sentido mostrado no aviso. | sair pelo lado onde a varredura começa, depois que passou |
| **Porta-Estandarte** | *Planta o estandarte.* A bandeira fica no chão por 9 s e é ela que inflama os aliados; enquanto isso ele luta com a haste. | levar a luta para fora do círculo, ou matá-lo: a bandeira cai |
| **Bibliófago** | *Precisa encher a barriga.* Só solta o enxame com ela cheia, e só enche quando restam no máximo 2 pássaros. A barriga cresce enquanto enche. | matá-lo antes de encher |
| **Tecelã Desfiada** | *Puxa pelo fio.* Aliado preso no fio com menos de 40 % da vida é puxado para perto dela. | matar a Tecelã, ou acabar o serviço rápido |
| **Ampulheta Quebrada** | *A areia cai no fim.* Quando a bolha de tempo termina, a areia dela desaba dentro do círculo. E chega mais perto, para o golpe dela enfim aparecer. | sair da bolha antes do fim |
| **Cervo-Lanterna** | *Esconde-se atrás de um aliado* quando há um. | dar a volta |

As outras treze recebem corpo e voz, sem regra nova: a regra delas já é única (furto, espelho, implosão, engolir luz, guarda, investida, mordida que gruda, glifos, eco da magia, sino, divisão, enxame,
bomba).

## 4. Números

| Regra | Números | Por quê |
|---|---|---|
| Fila de raízes | 4 raízes de 0,95 m, a cada 1,35 m; aviso 0,55 s a primeira, +0,1 s cada; 10 de dano, uma vez | menos que o golpe em si (18): alcançar não pode valer mais que estar perto |
| Esporo | aviso 0,9 s, raio 1,3 m, 6 de dano, 2 pulsos com 1,2 s entre eles; no máximo 2 por criatura | menos que um projétil (8) |
| Poça | raio 0,9 m, 3 s, andar × 0,7 | menos que a água negra do bioma |
| Areia | aviso 1,2 s, 10 de dano, o círculo inteiro da bolha | andando a 55 % ainda dá para sair do meio (3 m) com esquiva; aviso maior por isso |
| Sombra do Espreitador | até 1,4 s, velocidade × 1,6 | chega às costas a 5 m |
| Puxão da Tecelã | 5 m/s até 2 m dela, um aliado por vez, a cada 3 s | reposiciona, não cura |

## 5. Critérios de aceite

1. Cada golpe das 27 tem pose de preparo e de golpe, diferentes entre si; nenhuma pose se repete entre criaturas; nada atravessa o chão mais do que já atravessava.
2. Cada golpe das 27 tem voz de aviso própria, começando dentro do primeiro segundo e com volume limitado; cada criatura tem som de ferida e de queda. Nenhum aviso igual a outro.
3. Dois Espinhentos nunca começam o aviso ao mesmo tempo; o segundo começa até 0,3 s depois do golpe do primeiro; a resposta não gera outra.
4. O Espreitador nunca começa um golpe de frente (menos de 70° da mira) antes de 6 s tentando; na sombra, um golpe o revela.
5. A fila sai na direção do aviso, para em paredes e fere no máximo uma vez.
6. As poças atrasam só o jogador, somem em 3 s e nunca passam de 12.
7. Três cães ocupam três lados: maior vão entre eles menor que 200° depois de 3 s em campo aberto com o jogador parado.
8. O enxame do Bibliófago por minuto cai em relação a hoje; nunca há mais de 6 pássaros por criatura.
9. Aliados só ficam inflamados dentro do círculo da bandeira plantada; ela cai com o dono.
10. Morte ou perda de equilíbrio de quem chamou cancela raízes, esporo e chamada que ainda não saíram.
11. A mesma semente dá a mesma luta. Custo de vida por sala medido antes e depois (`npm run probe:encounters`): nenhum bioma acima de 1,5 × o valor de antes ou, se o valor de antes for menor que
    5 %, acima de +3 pontos.
12. Desenhos dentro do limite nos presets baixo e médio.

## 6. Resultado (31/12/2026)

**Onde está.** Quem se posiciona e quem espera a vez: `src/sim/tactics.ts`. O que fica no chão: `src/sim/leavings.ts` (28 vagas fixas, nada criado durante a luta), desenhado em
`src/render/leavingsView.ts`. Números: `ENEMY_RULES` em `src/data/balance.ts`. Testes: `tests/creature-poses.test.ts` e `tests/creature-tactics.test.ts` (24 casos, vistos falhando antes).

**Dificuldade medida** (`npm run probe:encounters`, 60 lutas por mundo, robô; arquivos em `medicoes/`). Nenhum mundo passou do limite do critério 11.

| Mundo | Vida perdida por luta, antes | depois | Tempo por luta, antes | depois |
|---|---|---|---|---|
| Floresta | 1,6 % | 1,3 % | 6,6 s | 6,6 s |
| Catacumbas | 13,3 % | 10,8 % | 12,1 s | 11,8 s |
| Cidadela | 4,4 % | 5,1 % | 12,2 s | 12,1 s |
| Ruínas | 7,9 % | 7,1 % | 13,3 s | 13,1 s |
| Vazio | 5,3 % | 6,1 % | 13,7 s | 13,4 s |

O robô desvia de todo aviso e não anda como pessoa: isto diz que as regras não quebraram a conta, não que a luta está no ponto.

**Pássaros do Bibliófago por minuto** (três sementes, um minuto): 32 em vez de 36 quando cada um vive 1 s; 24 em vez de 36 com 3 s; 20 em vez de 36 com 5 s; 16 em vez de 28 com 8 s.

**Filmado e olhado no jogo** (`e2e/creature-tour.mjs`): as treze regras novas. Corrigido no caminho: a poça parecia uma tampa de vidro com aro tracejado e virou água; o Espreitador na sombra quase
sumia e agora guarda a borda violeta; o anel da bandeira ficou mais grosso.

**Regras antigas trocadas de propósito.** A bandeira inflamava em volta de quem a carregava; agora só em volta de onde foi plantada. O enxame saía a cada 6 s; agora depende da barriga. Os dois testes
que descreviam a regra velha foram reescritos por isso.

**Limites conhecidos.** O Porta-Estandarte tem uma peça a mais (8 desenhos por criatura em vez de 7), porque o pano se solta da haste. Os sons foram feitos por código e ninguém os ouviu.

**Verificação automática.** 2.590 testes de unidade passaram e 23 foram pulados; 18 de 18 medições de tempo; expedição no navegador 14 de 14; robô numa jornada de dois andares 8 de 8, sem erro no
console; no pior caso, 91 de 180 desenhos no Baixo e 109 de 195 no Médio. Não foram repetidos nesta etapa: a bateria inteira do navegador, a versão de computador e a medição de lixo de memória.
