# Direção artística dos heróis (Fase B)

## 1. A ideia

**"Gente costurada à mão num mundo que se desfaz."** O jogo é sobre tecer, atar e desatar. Cada herói é um **ofício** (tecelão, carcereiro, costureira de sangue,
relojoeiro de estrelas, monja, fundadora), e o corpo e a roupa mostram esse ofício: onde o pano gasta, o que a mão segura, o que foi remendado e com quê.
É isso que nos separa das referências, que servem só como régua de acabamento.

### Regras visuais

| Regra | Como se vê |
|---|---|
| **Formas grandes primeiro** | Três massas por herói (grande, média, pequena). Reconhecível como sombra preta de 64 px. |
| **Escultura com planos** | Rosto e corpo têm planos que viram com decisão (testa, maçã, mandíbula), não curvas de balão. Estilizado, nunca caricato. |
| **Mãos e cabeça um pouco maiores** | 6¾ cabeças de altura: na câmera alta do jogo, são mãos e cabeça que atuam. |
| **Pano tem peso** | Dobras nascem de um ponto que prende (ombro, cinto, cotovelo) e morrem na barra. Nenhuma superfície lisa maior que um palmo. |
| **Quatro materiais, quatro respostas à luz** | Lã fosca; couro com brilho só onde gasta; metal escuro com quina clara; pele com calor nas pontas (orelhas, nariz, nós dos dedos). |
| **Desgaste conta história** | Quina, barra, cotovelo e joelho gastam. O resto, não. Nada de sujeira por igual. |
| **Luz mágica é pequena** | No máximo 3 % da superfície emite luz, sempre no adereço que faz a magia, nunca na roupa. |
| **Contorno discreto** | O contorno na cor do herói cai para um fio na borda; quem separa a figura do chão é o valor da roupa. |
| **Escala de valor** | Cabeça e mãos no tom mais claro, tronco médio, pernas escuras. O olho vai para o rosto e para o golpe. |

### Evitado de propósito
Cinto com dez bolsas sem função, ombreira gigante, runas brilhando em tudo, olhos acesos o tempo todo, simetria perfeita, sorriso genérico, cabelo de capacete.

## 2. Como se fabrica

1. **Escultura em alta** por herói, em código (Blender e numpy): corpo e rosto por volumes que se fundem como argila (crânio, arcada, maçãs, mandíbula, músculos);
   roupa em malhas densas com dobras calculadas a partir dos pontos de apoio; adereços com chanfro.
2. **Pintura** sobre a escultura: tom, sombra nas cavidades, realce nas quinas, costura, trama, desgaste, calor da pele.
3. **Transferência** para o modelo leve em três imagens: cor, relevo, e uma com oclusão, rugosidade e metal.
4. **Mesmo esqueleto e mesmos clipes**, então passos, golpes, armas e equipamentos continuam valendo.

| Limite | Antes | Novo teto | Por quê |
|---|---|---|---|
| Triângulos perto (seleção, retrato) | 12 000 | 34 000 | Silhueta do rosto, dedos e barras. |
| Triângulos no jogo | 5 000 | 12 000 | Um herói na tela; inimigos não mudam. |
| Texturas | 256² paleta | 1024² cor, 1024² relevo, 512² superfície | Cerca de 12 MB de vídeo por herói. |
| Desenhos por herói | 3 | 3 | Igual. |
| Arquivo | 1,5 MB | 3 MB | Sob demanda, um por vez no jogo. |

São tetos de projeto: o quadro por segundo em placa de vídeo real e no Steam Deck **não pode ser medido aqui** e fica registrado como pendência.

## 3. Fichas

Personalidade, história e mecânica vêm de `docs/characters/CHARACTER_ROSTER.md` e `CHARACTER_LORE.md`; nada aqui as contradiz.

### 3.1 Kaizz, o Último Tecelão — o ágil improvisado
1. **Identidade:** ironia para cobrir o medo; curiosidade; teimosia. Aprendiz que acordou com um Tear rachado e um nome que não é seu.
2. **Silhueta:** triângulo assimétrico. Capuz pontudo com cauda, casaco aberto mais longo à esquerda, o tear largo no antebraço esquerdo.
3. **Anatomia:** leve e seco, ombros estreitos, antebraços marcados de quem tece, mãos grandes.
4. **Rosto:** jovem e cansado. Maçãs altas, nariz com osso marcado, olheira, boca de canto torto. Nenhum traço indica gênero.
5. **Cabelo:** preto arroxeado, mechas desiguais cortadas por conta própria, caindo sobre o olho direito.
6. **Figurino:** casaco de lã índigo refeito com três panos diferentes, pontos grandes de linha crua à vista; túnica de linho; faixa no pescoço; canelas enfaixadas.
7. **Materiais:** lã de trama visível, linho cru, couro raspado, madeira encerada, latão velho.
8. **Paleta:** índigo `#34507f`, linho `#d8ccb4`, couro `#6b482f`, latão; ciano `#7cf3ff` só na urdidura e no carretel.
9. **Acessórios:** tear de antebraço com cravelhas e fios esticados; lançadeira; anel partido do Tear; bolsa de couro.
10. **Movimento:** passos curtos e rápidos, tronco à frente, a mão direita sempre procurando um fio.

### 3.2 Brann, o Carcereiro Arrependido — o robusto
1. **Identidade:** rude, quieto, humor seco; protege até o exagero; castiga a si mesmo.
2. **Silhueta:** bloco. Ombros que são o dobro da cabeça, lanterna alta de um lado, chave longa do outro.
3. **Anatomia:** cinquenta e poucos anos, pescoço grosso, barriga firme sob o casaco, punhos enormes.
4. **Rosto:** largo, testa baixa, nariz quebrado uma vez, bolsas sob os olhos, cicatriz na sobrancelha.
5. **Barba:** cheia e curta, grisalha em mechas, mais branca no queixo; cabelo ralo sob o capacete.
6. **Figurino:** casaco de carcereiro em couro grosso com abas, gola levantada, avental de couro; ombreiras de ferro forjado em lâminas rebitadas.
7. **Materiais:** couro encerado, ferro martelado com ferrugem nas juntas, vidro fumê na lanterna.
8. **Paleta:** couro `#4a3b2a`, ferro `#6b6f78`, pano cinza; ouro de lanterna `#ffc65c` só na chama.
9. **Acessórios:** corrente que ele mesmo forjou, atravessada e presa por cadeados; argola de chaves quebradas; meia viseira.
10. **Movimento:** pesado, o calcanhar chega primeiro, a lanterna balança depois do corpo.

### 3.3 Vessa, quem ata o sangue — a figura imponente
1. **Identidade:** elegância, sarcasmo, princípios ferozes; paga toda dívida.
2. **Silhueta:** linha vertical. Gola em leque, cintura fina, vestido que abre em fenda, agulha mais alta que o corpo.
3. **Anatomia:** alta e longilínea, clavículas marcadas, pescoço longo, dedos compridos.
4. **Rosto:** anguloso; maçãs altas e cortantes, nariz aquilino, pálpebra pesada, lábio desenhado; pele escura com realces frios.
5. **Cabelo:** preto, puxado e trançado rente, coque atravessado por alfinetes.
6. **Figurino:** corpete de brocado vinho com barbatanas e fechos em ponto vermelho; saia em painéis; cauda; luvas longas de couro claro com furos de agulha.
7. **Materiais:** brocado com desenho em relevo, seda pesada, couro cor de osso, aço polido.
8. **Paleta:** vinho `#6e1a2c`, osso `#e9e2d6`, preto; carmim `#ff4d6d` só na linha.
9. **Acessórios:** agulha de aço com olho gravado; dedal de prata; linha que dá a volta no corpo.
10. **Movimento:** economia. Nada se mexe sem motivo; a cauda responde com atraso.

### 3.4 Orin, quem forja estrelas — a figura mística
1. **Identidade:** precisão, gentileza, distração; coragem frágil.
2. **Silhueta:** interrogação. Costas curvas, chapéu alto inclinado, esfera acima e atrás, livro à frente.
3. **Anatomia:** corpo miúdo, pescoço para a frente, ombros caídos, dedos longos manchados de tinta.
4. **Rosto:** estreito, nariz comprido, testa alta, óculos na testa que marcam a pele, sorriso de lado.
5. **Cabelo:** castanho escuro, desalinhado, escapando do chapéu, costeletas.
6. **Figurino:** túnica violeta com carta celeste bordada; mantelete curto com franja; mangas dobradas mostrando o forro; cinto de instrumentos.
7. **Materiais:** veludo gasto, bordado de fio metálico, latão torneado, papel velho.
8. **Paleta:** violeta `#4a3a86`, azul noite, latão `#b08d57`; lavanda `#c77dff` só nas estrelas.
9. **Acessórios:** esfera armilar com anéis graduados, lentes, compasso, livro de estrelas.
10. **Movimento:** para e recomeça; ajusta os óculos; a esfera nunca para.

### 3.5 Sefa, a Âncora Invertida — a leveza
1. **Identidade:** serena, brincalhona, do contra ("para baixo é só uma sugestão").
2. **Silhueta:** cunha invertida. Larga no peito, estreita nos pés que apontam para baixo; panos e echarpe subindo; âncora girando.
3. **Anatomia:** atlética e pequena, trapézio e panturrilhas de quem treina, pés descalços bem modelados.
4. **Rosto:** cabeça raspada com crânio desenhado, orelhas expressivas, olhos amendoados, sorriso calmo.
5. **Cabelo:** sombra de cabelo raspado e um pequeno desenho de pontos no topo do crânio, sem símbolo religioso real.
6. **Figurino:** hábito cruzado cujo pano **cai para cima**: mangas, abas e pontas do cinto sobem; faixas nos tornozelos.
7. **Materiais:** algodão grosso tingido com nuances, corda, pedra lisa, ferro de navio com cracas.
8. **Paleta:** ardósia `#46507e`, areia `#cbb994`; azul pervinca `#8fa8ff` só nas runas do anel de pedra.
9. **Acessórios:** âncora de cabeça para baixo, corrente, dois seixos em órbita, contas de madeira.
10. **Movimento:** flutua; o corpo vai e os panos chegam depois, para cima.

### 3.6 Ilunë, a Primeira Tecelã — a figura ancestral
1. **Identidade:** antiga, gentil e fria; fala pouco; carrega culpa.
2. **Silhueta:** coluna com roda. Véu alto, quatro braços em X, cauda longa, a roda de tear como auréola.
3. **Anatomia:** a mais alta; dois pares de ombros com musculatura própria, dedos longuíssimos.
4. **Rosto:** nenhum. Sob o véu transparece o **relevo** de um rosto (testa, nariz, lábios), sem nunca se mostrar.
5. **Cabelo:** coberto; tranças de fio dourado saem por baixo do véu.
6. **Figurino:** vestido em três camadas de véu com barras tecidas; cinto de carretéis; cauda com o desenho da prisão.
7. **Materiais:** seda fina com dobras longas, ouro velho, madeira escura, marfim.
8. **Paleta:** pérola `#d9d0e6`, ouro `#ffd27a` no fio do véu e na trama, madeira `#4a3426`.
9. **Acessórios:** roda com dentes e raios, trama entre as mãos de baixo, lançadeiras no cinto.
10. **Movimento:** as quatro mãos nunca param ao mesmo tempo; o resto do corpo quase não se move.

## 4. Protótipo de qualidade (Fase C)

**Kaizz.** É o primeiro herói que todo jogador vê, está em todos os testes, e o mais difícil dos seis para o que está em jogo: rosto à mostra, cabelo, lã, linho, couro, madeira,
latão e luz mágica em um corpo só. Se o padrão funcionar aqui, funciona nos outros.

Critérios do protótipo:
- K1. Rosto com planos próprios e as sete formas de expressão (piscar em duas etapas e cinco emoções) funcionando.
- K2. Nenhuma superfície lisa maior que um palmo; quatro respostas de material distinguíveis na mesma luz.
- K3. Silhueta reconhecível em preto a 64 px, sem arma.
- K4. Os 12 clipes, os passos, os golpes das seis categorias de arma e a troca do adereço continuam corretos.
- K5. Leitura nos seis biomas, em captura do jogo.
- K6. Dentro dos tetos da seção 2, com os testes de desempenho do projeto passando.
- K7. Antes/depois com capturas reais: neutro, bioma e combate.

A expansão aos outros cinco **só começa depois da aprovação do dono** (Fase D do pedido).
