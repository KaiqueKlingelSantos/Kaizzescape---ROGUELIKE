# Auditoria completa: inimigos e chefes

**Data:** 2026-12-26 · **Etapa 1** do pedido "Enemy & Boss Combat Identity Overhaul". Nada do jogo foi alterado nesta etapa.

## 0. Como ler as evidências

- **Código:** lido direto (`src/data/enemies.ts`, `src/sim/enemyAI.ts`, `enemyRules.ts`, `bossRules.ts`, `src/render/threat*.ts`, `telegraphs.ts`, `src/audio/`).
- **Medido:** um robô joga a simulação real. `npm run probe:bosses` (criado nesta auditoria) mede as oito lutas de chefe; a saída está em
  `medicoes/chefes-antes.txt`. A medição dos elites está em `medicoes/elites-antes.txt`.
- **O robô não é um jogador.** Ele corre de lado entre 3 e 8,5 m, desvia bem de tiros e marcas no chão e não entende anéis. Serve para comparar
  versões. Não diz se uma luta é difícil nem se é boa.
- **Não feito:** nenhuma pessoa jogou, nenhum som foi ouvido por pessoa, nenhum quadro por segundo foi medido em placa de vídeo real.

## 1. As dez descobertas que mais pesam

| Nº | Gravidade | Descoberta | Evidência |
|---|---|---|---|
| ID-1 | ALTA | **Quem mantém distância nunca vê metade dos chefes.** Cinco golpes de corpo não saíram nem uma vez em seis lutas: Badalo (Morvane), Queda de Sebo (Gêmeas), Riposta (Hemora), Tesoura (Desfiador) e Chuva de Fios (Manto) | `probe:bosses`: "never used" |
| ID-2 | ALTA | **Todo aviso de ataque do jogo usa o mesmo som.** São dois toques: um para chefe, outro para todos os demais. Ninguém é reconhecido de ouvido antes do golpe | `audio.ts`, `telegraph(boss)` |
| ID-3 | ALTA | **Elite é só número** (vida ×2,6, dano ×1,3, tamanho ×1,25), e nem isso funciona: sozinho contra o robô, em 18 das 27 criaturas ele passa de 60 a 77 % do tempo cambaleando ou se recuperando. O Espinhento, o Rastejador, o Porta-Estandarte e o Cervo elite não atacaram **nenhuma** vez em 100 s | `ELITE_AFFIX`; `elites-antes.txt` |
| ID-4 | ALTA | **O chefe escolhe por sorteio.** Não lembra o que acabou de fazer nem olha o que o jogador faz. Não há sequência, ritmo nem clímax | `enemyAI.think`: peso × sorteio |
| ID-5 | ALTA | **O ponto fraco não é uma janela, é o normal.** Núcleo aberto de 31 a 70 % da luta; em Thornveil, 49 % | `probe:bosses`: "core open" |
| ID-6 | ALTA | **Quase tudo é círculo.** Marcas de 2 a 3,4 m sob o jogador aparecem em Thornveil, Morvane, Hemora, Arquivista, Soberano e Eco. É o mesmo golpe com outra cor de matéria | tipo `rootSlam` em 6 das 8 lutas |
| ID-7 | MÉDIA | **A varredura não diz de que lado começa.** O aviso é um leque inteiro que enche do centro para fora. O robô foi atingido em 100 % das varreduras de vinha | `telegraphs.ts`; `vine_sweep` 1,00 acerto por uso |
| ID-8 | MÉDIA | **Chefes finais não ameaçam quem anda de lado.** Desfiador e Eco: nenhum acerto em seis lutas. Soberano: 4 de dano por luta | `probe:bosses` |
| ID-9 | MÉDIA | **Inimigo comum não tem pose de ataque.** Os 27 usam o mesmo agachar. Só os chefes ganharam corpo por golpe | `entities.ts`, `attackSquash` |
| ID-10 | MÉDIA | **Morte de chefe tem um final só.** Pausa, tremor e corpo que cai diferente; o som, a luz e a arena são iguais para todos | `worldView.ts`, `audio.kill` |

O que **já é bom** e deve ser preservado: avisos do mesmo tamanho do golpe; paredes que protegem; limite de atacantes ao mesmo tempo (2 de perto,
3 de longe); golpe com matéria própria (dez matérias); andar, pose e queda próprios de cada chefe; 12 regras únicas entre os inimigos.

## 2. Os inimigos comuns

O jogo tem **27**, não 15: a lista do pedido confere, e faltavam nela Cervo-Lanterna, Ladrão de Ecos, Metade de Rastejador, Porta-Estandarte,
Escudeiro de Virote, Gárgula Sangradora, Glifo Errante, Pássaro de Papel, Escriba Sem Rosto, Devorador de Luz, Tecelão Desfiado e Ampulheta Partida.

**Vale para todos, e por isso não se repete abaixo:** a animação de andar e de cair é própria; a de atacar é o mesmo agachar (ID-9); o aviso no chão é
correto; o som do golpe vem da matéria; o som do aviso é o mesmo de todos (ID-2); nenhum tem voz ao ser ferido nem ao morrer.
"Prioridade" vai de 1 (primeiro) a 3.

### 2.1 Floresta (matéria: raiz; o Espreitador e o Asa-Sombria: penumbra)

| Criatura | Identidade e função | Ataques (aviso) | IA | Efeito e som | Problema | Oportunidade | P |
|---|---|---|---|---|---|---|---|
| Espinhento | "as crianças de Osmery correndo"; pressão de perto | garra (0,45 s) | vai até você e bate | três riscos de raiz; madeira verde que racha | sem regra própria; o elite nunca ataca | bando que se anima: o segundo ataca logo após o primeiro | 1 |
| Conjurador de Esporos | "a ronda de quem acende lampiões"; distância | leque de 3 esporos (0,6) | mantém distância | esporo com cauda | mesmo cérebro do Glifo e do Tecelão | esporo que fica no chão e pulsa | 2 |
| Espreitador | sombra que caça; flanco | bote (0,5) | espera em volta | rasgo de penumbra | mesmo cérebro do Ladrão | só avança por trás ou depois de sumir | 1 |
| Bruto de Casca | "um muro ainda em construção"; peso | pisada (0,85) | anda até você | explosão de raiz | quase nunca alcança: 1 a 4 ataques por minuto | pisada que levanta uma fileira de raízes | 1 |
| Xamã Oco | "a voz que chama nomes"; prioridade | chama Espinhentos (1,0), virote (0,55) | fica atrás | farpa de alma | 78 % das escolhas são chamar | círculo que mostra quem virá e onde | 2 |
| Asa-Sombria | mergulho | mergulho (0,5) | circula no ar | rasgo de penumbra | regra igual à da Gárgula, sem o agarrão | som de asa que muda no mergulho | 3 |
| Bomba-Bramble | vira arma contra os outros | explode (0,8) | corre | broto que incha | boa: fere os aliados | tique que acelera | 3 |
| Cervo-Lanterna | "o grupo de busca da cidade"; cura | cura (1,2), chifrada (0,5) | protegido | anel verde, lanterna | boa: a cura pode ser quebrada | foge para trás de um aliado | 3 |

### 2.2 Catacumbas (bronze e osso)

| Criatura | Identidade e função | Ataques (aviso) | IA | Efeito e som | Problema | Oportunidade | P |
|---|---|---|---|---|---|---|---|
| Lampadeiro Afogado | luz sob a água; controle de área | feixe que varre 90° (0,7) e gela | 4,5 a 7 m | feixe de bronze | o lado em que começa não é avisado (ID-7) | sinal de sentido; água no rastro | 1 |
| Carrilhão de Ossos | o coro que sobrou; controle | anel com 2 brechas (0,9) | 2,5 a 5,5 m | badalo | o melhor do bioma; o anel é igual ao de Morvane | nota própria, mais aguda | 2 |
| Rastejador de Vértebras | coluna que anda; pressão | chicote (0,45), parte-se em dois | vai até você | estalos de osso | o elite nunca ataca | morder a partir da coluna, em arco | 2 |
| Metade de Rastejador | resto que ainda quer | mordida (0,4) | corre | osso | nenhum | nenhum | 3 |
| Ladrão de Ecos | rouba e foge | bote (0,5) que tira 5 Ecos | foge 9 s | penumbra | boa regra | risada, trilha de Ecos | 3 |

### 2.3 Cidadela (aço e sangue)

| Criatura | Identidade e função | Ataques (aviso) | IA | Efeito e som | Problema | Oportunidade | P |
|---|---|---|---|---|---|---|---|
| Porta-Estandarte | moral; apoio | estocada (0,5) | anima quem está a 5 m | aço | o elite nunca ataca; não foge de você | plantar o estandarte | 2 |
| Escudeiro de Virote | muro que anda | virote (0,65), pancada (0,55) | gira devagar atrás do escudo | clangor | boa: baixa a guarda ao recarregar | nenhum urgente | 3 |
| Carrasco de Engrenagem | máquina pesada | investida até a parede (0,9), cutelo (0,7) | 3 a 9 m | engrenagem que acelera | a melhor regra comum do jogo | o cutelo quase não aparece | 3 |
| Gárgula Sangradora | sangra e agarra | mergulho com agarrão (0,55) | circula no ar | sangue | agarrão bem sinalizado no HUD | pose no beiral | 3 |
| Cão de Sangue | matilha de Hemora | bote (0,45) | corre | sangue | 0 acerto em 94 botes | cercar em vez de seguir | 1 |

### 2.4 Ruínas (tinta)

| Criatura | Identidade e função | Ataques (aviso) | IA | Efeito e som | Problema | Oportunidade | P |
|---|---|---|---|---|---|---|---|
| Glifo Errante | letra que aprende | 2 letras (0,55) | adota seu elemento | letra | bom: muda de cor | nenhum urgente | 3 |
| Sentinela Prismática | geometria | feixe que ricocheteia (0,85) | parada | feixe | boa: o caminho todo é avisado | acorde por ricochete | 3 |
| Bibliófago | come livros, cospe aves | solta 4 aves (0,9), mordida (0,5) | foge | páginas | 44 invocações por minuto no elite | encher a barriga antes de soltar | 2 |
| Pássaro de Papel | enxame | mergulho (0,45) | circula | página | voava no chão (corrigido, KZS-095) | nenhum | 3 |
| Escriba Sem Rosto | prende com texto | glifos (0,7), pena (0,5) | 6 a 9 m | pena | bom | nenhum urgente | 3 |

### 2.5 Vazio (fenda)

| Criatura | Identidade e função | Ataques (aviso) | IA | Efeito e som | Problema | Oportunidade | P |
|---|---|---|---|---|---|---|---|
| Fragmento Inverso | puxa e estoura | implosão (1,0) | chega perto | vidro ao contrário | boa | nenhum urgente | 3 |
| Devorador de Luz | engole sua magia | cospe orbes (0,7), mordida (0,55) | 4 a 7 m | orbes de vidro | bom: ensina a trocar de elemento | mordida quase nunca aparece | 3 |
| Tecelão Desfiado | liga os outros | 2 agulhas (0,5) | atrás | agulha | boa regra; ataque genérico | puxar pelo fio | 2 |
| Ampulheta Partida | tempo | bolha lenta (0,9), queda (0,8) | 4 a 8 m | bolha | a queda não aparece | areia que cai antes da bolha estourar | 2 |

## 3. Matriz de identidade

| Criatura | O que a torna diferente | Como reconhecer o golpe | Quando punir | Função na silhueta? | Personalidade no andar? |
|---|---|---|---|---|---|
| Espinhento | número | ergue as garras | depois da garra | sim | sim, saltita |
| Conjurador de Esporos | leque lento | o chapéu incha | depois do leque | sim | sim |
| Espreitador | some no canto do olho | agacha | bote errado | sim | sim, desliza |
| Bruto de Casca | peso | sobe inteiro | 1 s após a pisada | sim | sim |
| Xamã Oco | traz outros | cajado para trás | enquanto chama | sim | sim, cajado marca o passo |
| Asa-Sombria | vem do ar | recua | pousou | sim | sim |
| Bomba-Bramble | é uma arma | broto incha | antes de chegar | sim | sim |
| Cervo-Lanterna | cura | lanterna acende | durante a cura | sim | sim |
| Lampadeiro | luz que varre | lampião recua | depois da varredura | sim | sim, manca |
| Carrilhão | brecha no anel | sinos recuam | depois do toque | sim | sim |
| Rastejador e metade | divide-se | coluna arma | depois do chicote | sim | sim, ondula |
| Ladrão de Ecos | foge com o que é seu | encolhe | enquanto foge | sim | sim |
| Porta-Estandarte | anima os outros | haste recua | sempre que isolado | sim | sim |
| Escudeiro | frente fechada | escudo baixa | recarga | sim | sim |
| Carrasco | não faz curva | engrenagem acelera | bateu na parede | sim | sim |
| Gárgula | gruda | recua no ar | presa em você | sim | sim |
| Cão de Sangue | matilha | abaixa | bote errado | sim | sim |
| Glifo Errante | copia seu elemento | brilha | troque de elemento | sim | sim |
| Sentinela | ângulos | caminho inteiro aceso | depois do feixe | sim | quase não anda, de propósito |
| Bibliófago | ninho | barriga abre | enquanto solta | sim | sim |
| Pássaro de Papel | enxame | dobra as asas | qualquer hora | sim | sim |
| Escriba | escreve o chão | pena sobe | enquanto escreve | sim | sim |
| Fragmento Inverso | puxa | anel que entra | depois do estouro | sim | sim |
| Devorador de Luz | come magia | boca acende | depois de cuspir | sim | sim |
| Tecelão Desfiado | divide o dano | fio à vista | cortar o fio | sim | sim |
| Ampulheta | muda o tempo | areia vira | fora da bolha | sim | sim |

O que falta aparecer na matriz não é a forma nem o andar: é o **gesto do ataque** e o **som do aviso**.

## 4. Elites

`ELITE_AFFIX` muda cinco números e nada mais. Um elite sozinho, contra o robô com o Tear inicial, perde em geral mais de metade do tempo cambaleando, porque cada
rajada passa do seu limite de equilíbrio (tempo parado depois de atacar incluído na medida). Vinte das 27 criaturas não acertaram nenhum golpe na forma elite.
**Direção (etapa 6):** um traço por elite, tirado da própria criatura, nunca de uma lista igual para todos; no máximo um efeito novo na tela por elite; a
primeira correção é o elite conseguir terminar o golpe que avisou.

## 5. Grupos e encontros

- Limites ao mesmo tempo: 2 de perto, 3 de longe. Chefe não conta. **Manter.**
- Desde a fase 2, os biomas 2 a 5 usam esquadrões montados e completados com inimigos baratos; no máximo 6 por onda.
- Quem espera a vez fica a 2,4 a 3,4 m, girando em volta. Não há papéis: ninguém protege o Xamã, ninguém corta a fuga.
- Obstáculo: contornam por campo de fluxo; quem fica 3 s sem ver você dá a volta. **Manter.**

## 6. Diagnóstico das oito lutas de chefe

Medidas do robô: seis lutas cada. "Aberto" é a parte da luta com o núcleo exposto.

| Luta | Tempo | Ataques/min | Repete o anterior | Aberto | Nunca usados |
|---|---|---|---|---|---|
| Thornveil | 47 s | 20,9 | 6 % | 49 % | nenhum (vinha: 3 %) |
| Morvane | 60 s | 19,3 | 13 % | 31 % | Badalo |
| Gêmeas de Cera | 30 s | 26,4 | 64 % | 47 % | Queda de Sebo |
| Hemora | 56 s | 18,5 | 28 % | 33 % | Riposta |
| Arquivista | 42 s | 18,9 | 1 % | 40 % | 7 cópias (dependem do seu Tear) |
| Desfiador | 49 s | 20,9 | 11 % | 35 % | Tesoura |
| Soberano Oco | 60 s | 25,8 | 25 % | 70 % | Chuva de Fios |
| Seu Eco | 34 s | 14,0 | 25 % | 53 % | 5 cópias (dependem do seu Tear) |

### 6.1 Thornveil, o Guardião Enraizado
1. **Identidade:** o último guarda dos lampiões, com o coração da primeira árvore numa gaiola de costelas. Não deixa ninguém partir. 2. **Função:** primeiro
exame do jogo: ler o chão. 3. **Ataques:** pisada de raiz ×3, anel de espinhos, varredura de galho, muro de raiz, ninhada, varredura de vinha (fase 2),
espiral. 4. **IA:** sorteio; anda a 1,7 m/s; na fase 3 arranca as raízes. 5. **Animação:** pose por golpe, oito raízes que andam, gaiola que abre.
6. **Efeitos:** muro e rastro bons; a pisada é um círculo achatado, sem raiz de verdade saindo do chão. 7. **Som:** estalo de madeira no golpe; aviso
genérico. 8. **Problemas:** núcleo aberto metade da luta; nada trata do tema "não deixo você partir"; quem fica longe só vê tiros e círculos; fase 2 e 3
mudam pouco o corpo; sem clímax. 9. **Oportunidades:** raiz que caça; galho que cai em linha; o cerco de lampiões como golpe especial; crescimento por fase.
10. **Prioridade 1 (etapa 2).**

### 6.2 Morvane, o Sineiro Afogado
1. Não sabia cantar e recebeu a corda; tocou o fim cedo demais e carrega o sino para que ele nunca se cale. 2. Exame de **ritmo**. 3. Três anéis com brechas,
badalo, queda do sino ×2, coro de afogados, anel de maré, eco dos impactos. 4. Sorteio; 1,6 m/s. 5. Costas que atiram o sino. 6. Anel de onda, água que
sobe. 7. Bom badalo, único chefe com som próprio no golpe principal. 8. O toque é sempre igual: três anéis, 0,75 s; quatro dos seis golpes são círculos ou
anéis; o badalo nunca sai; o silêncio, que é o maior medo de Morvane, não existe na luta. 9. Frases de anéis graves e agudos; sino arrastado pela
corrente; ondas paradas em faixas; o silêncio antes do último toque. 10. **Prioridade 1 (etapa 3).**

### 6.3 Lady Hemora, a Castelã Carmesim
1. Castelã que cumpre nove turnos de guarda e quer ser rendida por alguém à altura. 2. Exame de **duelo**. 3. Três botes, riposta, leque de sangue, cães,
chuva (fase 3). 4. Sorteio; 44 % das decisões são o mesmo bote triplo. 5. Boa postura por fase. 6. Rasgo de sangue; chuva é o mesmo círculo dos outros.
7. Molhado e próximo; sem lâmina. 8. A espada só aparece no bote; "riposta" não responde a nada e nunca sai; o gelo que quebra a guarda não tem uma guarda
visível para quebrar. 9. Guarda que devolve o golpe; sangue que faz curva; valsa de cortes; nove turnos como sequência final. 10. **Prioridade 1 (etapa 4).**

### 6.4 As Gêmeas de Cera
1. Duas chamas de um pavio. 2. Prioridade de alvo. 3. Brasa: jato e cuspe; Sebo: muro e queda. 4. Cada uma por si. 5. Boas: uma treme, a outra escorre. 6. Cera
no chão. 7. Chama ao apagar e reacender. 8. 64 % dos ataques repetem o anterior, só dois golpes por gêmea; a queda nunca sai; o fogo de uma não faz nada com
a cera da outra. 9. Fogo que derrete o muro e vira poça; muro que prende enquanto o jato varre. 10. Prioridade 2.

### 6.5 O Arquivista das Mil Mãos
1. Conhecimento proibido. 2. Dano na hora certa. 3. Três leituras, mãos de papel, cópia do seu golpe. 4. Leituras em ordem fixa: a única luta com ritmo
autoral. 5. Curva-se sobre o livro. 6. Cor por escola. 7. Lê, interrompe. 8. As mil mãos não fazem nada; as leituras são tiro, tiro e círculo. 9. Mãos com
funções (segurar, virar, riscar); página que muda a fase. 10. Prioridade 2.

### 6.6 O Desfiador
1. Tesoura que corta o mundo. 2. Terreno. 3. Corte, tesoura, agulhas, corte duplo, corte do Tear. 4. Sorteio. 5. Abre e fecha as lâminas. 6. Fenda real no
chão, a melhor ideia de arena do jogo. 7. Bom. 8. **Nenhum acerto em seis lutas**; a tesoura nunca sai. 9. Cortes que se cruzam; surgir de uma fenda.
10. Prioridade 2.

### 6.7 O Soberano Oco
1. Autoridade sem ninguém dentro. 2. Dois alvos. 3. Decreto, halo, puxão, mão; varredura, chuva de fios. 4. Coroa foge, Manto persegue. 5. Boa. 6. Fios. 7. Bom.
8. Quase não fere; aberto 70 % da luta; a mão é o mesmo círculo. 9. Agarrão bem avisado; ordens que o chão obedece. 10. Prioridade 2.

### 6.8 Seu Eco
1. Você. 2. Espelho. 3. Oito cópias do seu Tear. 4. Lança, esquiva, hesita. 5. Usa o modelo e os clipes do herói. 6. Borda do elemento copiado. 7. Esquiva e
hesitação. 8. Nenhum acerto em seis lutas; quem tem um só golpe enfrenta um só golpe. 9. Copiar ritmo, não só forma; imitar melhor a cada fase. 10. Prioridade 3.

## 7. Notas de partida

De 0 a 10. São **do código e das capturas**, não de jogadores. "Diversão" fica sem nota até alguém jogar. "Desempenho" só mede chamadas de desenho, dentro do
limite em todas as lutas; quadros por segundo em máquina real seguem sem medida, por isso ninguém passa de 7.

| Luta | Visual | Som | Animação | Variedade | Sinais | IA | Equilíbrio | Diversão | Rejogar | Desempenho |
|---|---|---|---|---|---|---|---|---|---|---|
| Thornveil | 7 | 4 | 7,5 | 5 | 7 | 4 | 5 | sem dado | 5 | 7 |
| Morvane | 7 | 6 | 7,5 | 5 | 7 | 4 | 5 | sem dado | 5 | 7 |
| Gêmeas | 7 | 5 | 7 | 3 | 6,5 | 4 | 5 | sem dado | 4 | 7 |
| Hemora | 7 | 4 | 7,5 | 4 | 7 | 4 | 5 | sem dado | 5 | 7 |
| Arquivista | 7 | 6 | 7 | 6 | 7 | 5 | 5 | sem dado | 7 | 7 |
| Desfiador | 7,5 | 6 | 7 | 5 | 7 | 4 | 3 | sem dado | 6 | 7 |
| Soberano | 7 | 6 | 7 | 5 | 7 | 5 | 3 | sem dado | 5 | 7 |
| Eco | 6,5 | 5 | 7 | 5 | 7 | 5 | 3 | sem dado | 7 | 7 |

- **Visual:** matéria, silhueta e arena próprias em todas; perde ponto quem mostra círculos genéricos. **Som:** 4 quando só há o golpe da matéria; 6 quando há
  sons próprios da luta. **Variedade:** formas de ataque que pedem respostas diferentes. **Sinais:** tamanho correto; perde pela varredura sem sentido e pelo
  som único. **IA:** 4 para sorteio puro, 5 com regra própria de decisão. **Equilíbrio:** 5 é "sem dado humano"; 3 onde o robô não é atingido.

## 8. Prioridades e plano

1. **Base comum pequena, só o que as três lutas pedem:** (a) aviso de varredura que mostra o sentido; (b) golpe em **linha** além do círculo; (c) chefe que não
   repete o golpe quando tem outro pronto; (d) voz de aviso por chefe e por golpe. Resolve ID-2, ID-4, ID-6 e ID-7.
2. **Thornveil** → 3. **Morvane** → 4. **Hemora**, cada uma com especificação, testes, medição antes e depois, filme e relatório.
5. **Comparar os três padrões e pedir aprovação.** Só depois: outras cinco lutas, inimigos comuns, elites, polimento e teste final.

**O que não vai mudar:** vida dos chefes, modelos, regras que funcionam, saves, limites de atacantes. Todo número de dano novo fica no máximo no nível dos golpes que
o chefe já tem.
