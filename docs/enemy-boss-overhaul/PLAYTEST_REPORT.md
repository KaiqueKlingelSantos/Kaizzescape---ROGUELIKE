# Relatório final das lutas (etapa 8)

**Data:** 31/12/2026 · **Estado do pedido:** IMPLEMENTADO, AGUARDANDO VALIDAÇÃO DO DONO

> **Nenhuma pessoa jogou estas lutas.** Tudo aqui vem de testes automáticos, de um robô que joga na simulação e de filmes do jogo olhados quadro a quadro. Isso prova que as regras funcionam. Não prova que é
> divertido, justo para mãos humanas ou bom de ouvir.

## 1. O que foi conferido, e como

| Pergunta | Como foi respondida | O que **não** responde |
|---|---|---|
| As regras fazem o que dizem? | testes de unidade, um por regra | se a regra é boa |
| A luta termina, e em quanto tempo? | robô, 10 lutas por chefe | quanto uma pessoa demora |
| Todo golpe tem aviso, som e resposta própria? | testes de contrato (`threats`, `defeat`, `creature-poses`) | se a pessoa percebe |
| O aviso é do tamanho do golpe? | teste e filme de cada golpe | se dá tempo de reagir com as mãos |
| Aguenta o pior caso? | desenhos por quadro, memória, erros no navegador | quadros por segundo em placa de vídeo real |
| O som é bom? | **não respondida** | ninguém ouviu |
| É divertido? | **não respondida** | ninguém jogou |

## 2. Os oito chefes, medidos

Robô "pessoa": responde a três de cada quatro avisos. 10 lutas por chefe, 10 vitórias em 10 para todos. **Dano** é o que o jogador perde por luta.

| Chefe | Duração | Dano por luta | Dano se ignorar todo aviso | Tempo caído |
|---|---|---|---|---|
| Thornveil | 49 s | 56 | 148 | 25 % |
| Morvane | 63 s | 72 | 249 | 27 % |
| Gêmeas de Cera | 28 s | 37 | 87 | 30 % |
| Lady Hemora | 77 s | 103 | 257 | 26 % |
| O Arquivista | 64 s | 86 | 341 | 27 % |
| O Desfiador | 73 s | 72 | 210 | 26 % |
| O Soberano Oco | 93 s | 107 | 374 | 23 % |
| Seu Eco | 52 s | 21 | 46 | 27 % |

**Como ler:** a distância entre as duas colunas de dano é o quanto **ler o aviso** vale. Em todos ela é de duas vezes ou mais: a luta premia atenção. Seu Eco é a exceção em valor absoluto; continua o mais fraco.

**Na campanha** (40 perfis por herói, robô): vitória de primeira nas Ruínas 98 % (Kaizz) e 90 % (Orin), no Vazio 98 e 95 %, no Coração 85 e 75 %.

## 3. Notas

Régua: 5 funciona sem se destacar · 6 correto, com ressalva · 7 bom · 8 bom e próprio, visto no jogo. **Nada passa de 8 sem gente jogando**, e diversão fica sem nota.

| Encontro | Visual | Som* | Animação | Variedade | Sinais | IA | Equilíbrio | Diversão | Rejogar | Desempenho** |
|---|---|---|---|---|---|---|---|---|---|---|
| Thornveil | 8 | 6 | 8 | 8 | 8 | 6 | 6 | — | 6 | 7 |
| Morvane | 8 | 7 | 8 | 8 | 8 | 6 | 6 | — | 6 | 7 |
| Gêmeas de Cera | 8 | 7 | 7,5 | 8 | 8 | 7 | 5 | — | 6 | 7 |
| Lady Hemora | 8 | 7 | 8 | 8 | 8 | 7 | 6 | — | 6 | 7 |
| O Arquivista | 8 | 7 | 7,5 | 8 | 8 | 7 | 6,5 | — | 7,5 | 7 |
| O Desfiador | 8 | 7 | 7,5 | 8 | 8 | 7 | 6,5 | — | 6 | 7 |
| O Soberano Oco | 8 | 7 | 7,5 | 8 | 8 | 7 | 5,5 | — | 6 | 7 |
| Seu Eco | 8 | 7 | 7,5 | 8 | 8 | 7,5 | 4,5 | — | 7 | 7 |
| Elites | 7 | 6 | 6,5 | 7 | 7,5 | 6 | 6 | — | 7 | 7 |
| Inimigos comuns (27) | 7 | 6 | 7 | 7 | 7,5 | 6,5 | 6 | — | 6 | 7 |

\* Som: a nota é do desenho (cada golpe com voz própria, volume limitado). Ninguém ouviu, então ela pode cair.
\** Desempenho: desenhos por quadro dentro do limite. Placa de vídeo real nunca foi medida.

**Por quê, em uma linha cada:**

- **Thornveil** — som 6 por ter sido o primeiro, com menos camadas; IA 6 porque escolhe pela distância e pelo último golpe, sem aprender nada do jogador.
- **Morvane** — a sala inteira vira instrumento; IA 6 pelo mesmo motivo.
- **Gêmeas de Cera** — dois golpes que só existem em dupla; equilíbrio 5 porque 28 s é pouco para o que elas têm a mostrar.
- **Lady Hemora** — espera, apara e responde. O defeito de ficar presa no próprio labirinto foi achado aqui e corrigido.
- **O Arquivista** — a página que você arranca muda a luta. Equilíbrio sobe meio ponto: não passa mais 44 % da luta caído.
- **O Desfiador** — uma ideia só, cortar e costurar a sala, em todos os golpes. Mesma correção de equilíbrio.
- **O Soberano Oco** — as ordens perguntam *onde*. O núcleo ainda fica à mostra demais.
- **Seu Eco** — aprende o seu caminho e o seu ritmo, por isso a maior nota de IA; é o que menos fere, por isso a menor de equilíbrio.
- **Elites** — seis traços com nome, regra e resposta. O corpo é o do inimigo comum, maior: visual e animação ficam abaixo dos chefes.
- **Inimigos comuns** — 27 corpos, poses e vozes diferentes; 13 têm regra nova, 14 já tinham a sua. Treze telas de regras novas foram filmadas; as outras, só fotografadas nas poses.

"Rejogar" de Desfiador, Soberano e Eco é estimativa pelo que muda entre duas lutas (ordem dos cortes, palavras da ordem, hábitos do jogador). As demais notas de chefe vêm do documento de cada um.

## 4. Desempenho

| Medida | Resultado | Limite |
|---|---|---|
| Desenhos no pior caso, Baixo | 60 (91 no pior mundo com inimigos comuns) | 180 |
| Desenhos no pior caso, Médio | 79 (109 no pior mundo) | 195 |
| Vazio com 10 inimigos e magia dupla, Médio | 194 | 195 |
| Tempo da simulação | 18 de 18 medições dentro do limite | — |
| Quadros por segundo em máquina real | **não medido** | 60 |

| Sobra de memória, luta já aquecida (30 s) | 18 MB (era 17) | meta 10, **não cumprida** |
| Sobra de memória, começo da luta (30 s) | 51 a 54 MB (era 27) | meta 10, **piorou** |

A piora do começo veio das regras dos inimigos comuns e dura uns 15 s, enquanto o navegador as aprende; não acumula. Tentei três consertos, nenhum teve efeito no jogo, e os desfiz (KZS-106).

O Vazio cheio está no limite: qualquer efeito novo ali precisa sair de outro lugar.

## 5. Testes

São testes **automáticos**. Não substituem alguém jogando.

| O quê | Resultado |
|---|---|
| Regras do jogo | 2 609 passaram, 23 pulados (sondas que só rodam a pedido) |
| Tempo da simulação | 18 de 18 |
| Bateria inteira no navegador (27 etapas) | 26 passaram; a de resistência falhou, foi consertada e refeita sozinha |
| Robô jogando a campanha | 8 de 8 verificações |
| Resistência: 3 jornadas, 21 andares | sem crescimento de memória; nenhum programa de vídeo compilado de novo |
| Expedição completa, depois das mudanças finais | 14 de 14 |

A bateria rodou antes das mortes por elemento e do conserto abaixo; depois deles foram refeitos regras, tempo, resistência, desenhos, programas das criaturas e expedição. **Não refeito:** a versão de Windows/desktop.

**Achado e consertado:** toda visita ao Vazio com a porta do Seu Eco compilava dois programas de vídeo de novo e guardava os velhos (KZS-105).

## 6. O que continua fraco

1. **Seu Eco fere pouco.** Não subi o dano porque o robô nunca para de andar e pessoas param; isso esconde a força real dele.
2. **Nenhum som foi ouvido.** São 8 chefes, 27 criaturas e 6 traços com sons feitos por código.
3. **Gêmeas e Eco são curtos** para chefes secretos.
4. **Os chefes mais antigos aprendem pouco** (Thornveil, Morvane).
5. **O núcleo do Soberano** aparece mais do que devia.

## 7. Roteiro para quem for jogar

Uma hora. Som ligado, de preferência com fone. Anote uma frase por luta; não precisa ser técnico.

1. **Floresta até Thornveil.** Depois da luta, sem olhar nada: quais golpes você lembra? Qual te acertou sem você entender por quê?
2. **Duas salas com elite.** Qual era o nome do traço? O que ele fazia?
3. **Catacumbas até Morvane.** Dá para saber qual golpe vem **só pelo som**? Feche os olhos por dois segundos no meio da luta.
4. **Cidadela até Hemora.** Você percebeu quando esperar e quando atacar?
5. **Ruínas até o Arquivista.** Você arrancou uma página de propósito? Por qual motivo?
6. **Vazio até o Desfiador; Coração até o Soberano.** As ordens foram entendidas na primeira vez?
7. **Seu Eco,** se achar a porta. Ele pareceu você?

No fim: qual luta você jogaria de novo agora? Qual você pularia?

O que as respostas decidem: dano do Eco, duração das Gêmeas, volume de cada voz e se Thornveil e Morvane precisam aprender hábitos do jogador.

## 8. Próximos passos

| Ordem | O quê | Depende de |
|---|---|---|
| 1 | Jogar e ouvir com o roteiro acima | você |
| 2 | Ajustar dano do Eco, duração das Gêmeas e exposição do Soberano com o que for visto | item 1 |
| 3 | Regravar ou refazer os sons reprovados | item 1 |
| 4 | Memória de hábitos em Thornveil e Morvane | item 1 mostrar que faz falta |
| 5 | Medir quadros por segundo em Windows e Steam Deck | máquina real |
