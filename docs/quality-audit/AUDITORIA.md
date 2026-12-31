# Auditoria geral de qualidade (pedido O)

Data: 31/12/2026 · versão `74c3645`. Parte da auditoria de 25/12 (`docs/quality-transformation/FULL_GAME_AUDIT.md`, 62 achados) e a refaz sobre o
jogo de hoje, 40 commits depois.

## Como foi feita

| Método | O que cobriu |
|---|---|
| Jogo real no navegador, versão de produção | Lutas nos cinco mundos, salas da Floresta, três fases de Thornveil e do Soberano, 9 telas; olhadas uma a uma |
| Bateria automática de hoje | 27 roteiros de navegador, 2 182 testes unitários, 17 medições |
| Código | Cada um dos 62 achados antigos conferido no arquivo; os 125 eventos da simulação cruzados com o som; a trilha lida nota a nota |

Não foi feito: pessoas jogando, aparelho com placa de vídeo, Windows, controle físico, ouvido humano.

## Classificação por sistema

| Sistema | Classe | Evidência |
|---|---|---|
| Arquitetura | Excelente | Simulação separada da imagem, conteúdo em dados, mesma semente dá o mesmo andar |
| Combate e magias | Bom | Resposta em um quadro, avisos com a forma do golpe, dez elementos com corpo próprio. Falta peso no golpe comum |
| Heróis e animações | Bom | Seis esculpidos, equipamento visível. **Pequenos demais na tela** |
| Inimigos | Regular | Comportamentos próprios, grupos de 3 a 6. Elite ainda é só vida e dano maiores |
| Chefes | Bom | Oito lutas distintas, seis revistas. Soberano e Eco ainda não. Nenhum fala |
| Biomas e salas | Bom | Formas, caminhos, arena e objeto próprios em cada mundo |
| Exploração | Regular | Segredos, mecanismos, altares e achados nos cinco mundos. O caminho novo da Floresta segue desligado, à espera do dono |
| Baús e recompensas | Bom | Baú por mundo, três tamanhos de bolsa, queda e ímã |
| Relíquias, sigilos, fusões | Bom | 64 sigilos, 19 sinergias, 16 fusões. Relíquias só mudam números; quem muda a jogada hoje são armas e equipamentos |
| Progressão | Regular | Ecos acabam por volta da 17.ª vitória; metade dos chefes sem conquista |
| Interface | Regular | Navegação completa e textos claros. Derrota não ensina, pausa é pobre, telas do Lar sem imagem |
| **Áudio** | **Ruim** | **A música escrita para cada mundo nunca foi ligada ao jogo:** toca um laço de quatro acordes em osciladores. 35 de 125 eventos sem som, entre eles a morte do herói |
| Salvamento | Excelente | Cópia, migrações, duas janelas, retomar partida |
| Desempenho | Bom (simulação) / não medido (imagem) | 60 inimigos em 0,27 ms de média; quadros por segundo nunca medidos em placa real |
| Testes | Excelente | Ver bateria acima. Nada roda sozinho a cada envio (depende de autorização) |
| Distribuição | Regular | Pacote pronto e testado em Linux; Windows nunca aberto; sem Steam; conformidade em aberto |

Nada está **crítico**: nenhum defeito impede jogar do começo ao fim.

## Os 62 achados antigos

**Resolvidos (27):** UX-1 a 5 · CMB-1, 2, 4, 5 · ENM-1, 2 · BOS-1, 2, 4 · BLD-3 · EXP-2, 3, 5, 6 · NAR-1, 3 · ART-2 · AUD-3 · STB-1 a 4.
**Em parte (9):** UX-9 · ENM-4 · BOS-3 · BLD-1 · EXP-4 · NAR-2 · PRG-1 · ART-3, 5.
**Abertos no dia da auditoria (26; o que cada etapa fechou está no relatório final):** UX-6, 7, 8, 10 · CMB-3, 6 · ENM-3 · BLD-2 · EXP-1 · PRG-2, 3, 4 · ART-1, 4 · AUD-1, 2, 4, 5 · PRF-1 a 5 · STB-5 · ENG-1, 2.

## Prioridades

| Etapa | O que | Por quê |
|---|---|---|
| **O1 Som** | Ligar a trilha de cada mundo, com luta e chefe próprios (AUD-1, BOS-3); som para os momentos mudos (AUD-4); lado esquerdo e direito, limitador, mono (AUD-5) | O maior buraco entre o jogo e um produto à venda |
| **O2 Câmera** | Aproximar, com opção de distância (ART-1) | Todo o trabalho em heróis e criaturas aparece em 65 pixels |
| **O3 Telas** | Derrota que ensina (UX-6), pausa útil (UX-7), telas do Lar com rosto (UX-10), palavras de desenvolvimento (UX-9), avisos por cima do resultado (novo), aviso no celular (PRF-5) | O que mais lembra um protótipo |
| **O4 Vozes** | Falas curtas de chefes, de Garrow e de Sel que reagem ao que houve (NAR-2, BOS-3) | A história mora no livro |
| **O5 Detalhes de jogo** | Traços de elite (ENM-3), micropausa no golpe (CMB-3), limites e sons (CMB-6), conquistas que faltam (PRG-3) | Decisão e peso em cada sala |
| **O6 Técnica** | Qualidade escolhida para a máquina (PRF-3), primeira partida sem espera muda (STB-5), menos sobra de memória (PRF-4), montagem do andar mais curta (PRF-2) | Primeira impressão em máquina fraca |
| **O7 Prova** | Bateria inteira, antes e depois, relatório com notas | — |

**Não entram, porque dependem do dono:** eventos com prêmio nos outros mundos, caminho novo da Floresta, dificuldade opcional ("Votos"), primeira peça
sempre arma, prêmio do baú secreto em perfil novo, testes automáticos no GitHub, nome do estúdio, conta da Steam. **Dependem de pessoas ou aparelhos:**
escuta, partidas, quadros por segundo, Windows, controle.

## O que foi olhado e está bom

Não mudei, para não mexer no que funciona: arenas de chefe, pinturas de vitória e derrota, forma dos avisos no chão, ícones, ficha do herói, mapa, chão dos
mundos, abertura.
