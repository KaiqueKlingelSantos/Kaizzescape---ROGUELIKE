# Mecanismos do ambiente

**Status:** IMPLEMENTADA, AGUARDANDO VALIDAÇÃO do dono (Fase 4). Base: `WORLD_INTERACTION_AUDIT.md` e os verbos de `docs/biome-exploration/CONTENT_MATRIX.md`.

## 1. A regra que o jogador aprende

> Se algo na sala parece feito para ser usado, usar abre um caminho que já estava ali.

Todo mecanismo é a **segunda chave de uma parede secreta que já existe**. Um golpe na parede continua abrindo. Por isso:

- nenhum é obrigatório, nenhum exige elemento, nenhum pode travar a partida;
- nenhum prêmio novo foi criado, e chances e quantias são as mesmas;
- errar não custa nada: recomeça.

O que muda é a descoberta: quem não notou a parede ganha outro jeito de achar a sala. Mais jogadores devem encontrá-la.

## 2. Cinco mundos, cinco verbos

| Mundo | O que é | O que se faz | O que se vê responder |
|---|---|---|---|
| Floresta, **vigiar** | Três lâmpadas de Osmery apagadas junto às paredes | Acender as três; cada uma queima 12 s | A chama encolhe conforme o tempo acaba |
| Catacumbas, **ouvir** | Três sinos de alturas diferentes | De perto, eles tocam três notas; repetir a ordem | O sino que toca balança e solta um anel: dá para resolver sem som |
| Cidadela, **sustentar** | Um guincho com contrapeso | Girar cinco vezes; parado, ele volta um dente por vez | A manivela gira e o peso sobe |
| Ruínas, **ordenar** | Três lajes com uma, duas e três marcas | Pisar na ordem das marcas | A laje afunda e a runa se abre; errada, todas se apagam |
| Vazio, **deixar cair** | Um anel partido no chão | Ficar parado 2,5 s dentro dele | As pedras se juntam e fecham o anel; andar as solta |

## 3. Regras comuns

| Tema | Regra |
|---|---|
| Onde | Na sala que tem a parede secreta, em metade dos andares que têm uma. Nunca na sala do chefe |
| Estado inicial | Adormecido enquanto a sala não foi vencida: não responde e não aparece aviso de tecla |
| Tecla apertada cedo demais | Durante a luta, ao lado de uma peça: um toque seco e "Não se move até a sala ser vencida" |
| Ativação | Tecla de interagir (lâmpada, sino, guincho) ou pisar (laje, anel) |
| Estados | adormecido → pronto → em uso → resolvido; errado e perdendo força são passagens, com movimento e som próprios |
| Consequência | Meio segundo depois, um fio de luz corre das peças até a parede, e ela abre como sempre |
| Dupla ativação | Resolvido não responde mais. Se a parede for aberta por um golpe, o mecanismo descansa sem festa |
| Repetição | Infinita, sem custo |
| Gravação | Nada é gravado: um andar não é salvo pela metade. Versão 5 |
| Sorteio | Sequência própria (`mechanism`), depois de tudo. O resto do andar não muda |

## 4. Segurança do gerador

- Peças em pé ficam junto a paredes, a 3 blocos ou mais de qualquer porta, longe do centro, de objetos quebráveis e dos pontos de inimigos. Ocupam 1 bloco.
- Peças de chão não bloqueiam nada e ficam em chão limpo, sem perigo em volta.
- Todas precisam ser alcançáveis a pé com a parede fechada. Se uma não couber, o andar fica sem mecanismo.
- O andar inteiro passa de novo pelo validador.

## 5. Interação

O aviso da tecla escolhe o objeto mais próximo. Agora ele **segura a escolha** até outro ficar claramente mais perto (0,35 m), e para de alternar entre dois vizinhos (WI-12).

## 6. Critérios de aceite

1. Em 200 sementes por mundo: peças alcançáveis, fora de portas, centro, objetos e perigo; validador limpo; mesma semente, mesmo mecanismo.
2. Sem as peças, o andar é idêntico ao de antes.
3. Cada regra resolve com a ação certa, recomeça com a errada e não responde em luta.
4. Resolver abre a parede uma única vez; abrir a parede por golpe aposenta o mecanismo.
5. O robô joga como antes: ignora mecanismos.
6. No máximo 3 desenhos a mais, só perto deles.
7. Filmado nos cinco mundos: parado, em uso, resolvido.

**Fora do alcance daqui:** saber se as pessoas entendem sem explicação. Precisa de gente jogando.

## 7. Estados visuais

| Estado | O que se vê, sem depender de cor |
|---|---|
| Adormecido | Lâmpada apagada, sino parado, peso embaixo; lajes e pedras rentes ao chão, abaixo dos avisos de ataque |
| Pronto | Lajes e pedras sobem; sobem também os mesmos ciscos que vazam da parede secreta |
| Em uso | Chama acesa, sino inclinado, peso subindo, laje afundada com a runa aberta, pedras se juntando |
| Perdendo | Chama que encolhe e treme, peso que desce, pedras que se afastam |
| Errado | Tudo volta ao começo, com um tremor e poeira |
| Resolvido | Fica no lugar final; um fio de luz corre até a parede |

![Os cinco mecanismos](imagens/mecanismos.jpg)

## 8. O que foi medido

Em 400 sementes por mundo, todos ficaram em salas de luta já vencidas.

| Mundo | Andares com parede secreta | Desses, com mecanismo |
|---|---|---|
| Floresta | 339 | 125 (37 %) |
| Catacumbas | 339 | 104 (31 %) |
| Cidadela, Ruínas, Vazio | 339 cada | 145 cada (43 %) |

A chance é de 50 %. O resto se perde porque a parede sai da sala inicial ou porque as peças não cabem com folga.

- **Desenhos a mais:** 2 (lâmpadas, sinos, anel) ou 3 (guincho, lajes), só com a sala à vista.
- **Lâmpadas:** o caminho reto entre as três leva menos da metade dos 12 s para o herói mais lento.

## 9. O que não foi verificado

- Os sons nunca foram ouvidos por uma pessoa.
- Se alguém entende cada regra sem explicação. Os sinos e o anel são os mais arriscados.
- FPS em placa de vídeo real.
