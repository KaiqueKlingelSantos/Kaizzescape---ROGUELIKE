# Relatório final da auditoria (pedido O)

31/12/2026. Compara a versão `74c3645`, do dia da auditoria, com a versão deste relatório.

**Resumo.** O jogo era melhor nas partes do que no conjunto. O maior buraco era o som: cada mundo tinha música escrita que nunca tocava. Sete etapas depois, os mundos têm trilha própria, o herói aparece maior, a derrota ensina, os chefes falam, a elite joga por uma regra e o andar abre cerca de seis vezes mais rápido. **Nenhuma pessoa de fora jogou, ouviu ou testou em computador com placa de vídeo.** As notas são limitadas por isso.

## 1. Problemas encontrados e o que foi feito

A lista completa, com a classe de cada sistema no dia da auditoria, está em `AUDITORIA.md`.

| Etapa | Problema | Melhoria |
|---|---|---|
| O1 Som | Um laço de quatro acordes tocava em todo lugar; 35 de 125 eventos mudos, entre eles a morte do herói | Tema próprio por mundo, com luta e chefe; som em 18 momentos; lado esquerdo e direito, limitador, mono |
| O2 Câmera | O herói tinha cerca de 65 pixels | Tudo 24 % maior nas salas; três distâncias nas configurações |
| O3 Telas | Derrota muda, pausa pobre, Lar sem rosto, palavras de desenvolvimento | A derrota diz quem, com que golpe e o que ajudaria; pausa com relíquias e teclas; retratos de Garrow e Sel; um glossário |
| O4 Vozes | Ninguém falava durante o jogo | 92 falas de chefes e 56 dos dois personagens do Lar, que reagem ao que aconteceu |
| O5 Detalhes | Elite era só mais vida e dano | Seis regras de elite, uma por luta; pausa curta ao derrubar um inimigo; mais doze conquistas |
| O6 Técnica | O andar parava o jogo por meio segundo; qualidade igual para toda máquina; espera sem aviso | Montagem em 14 a 119 ms; qualidade medida na própria máquina; aviso em 122 ms; metade da sobra de memória |

**Achados durante a prova final (O7), já corrigidos:**

- Uma falha de rede no menu deixava o herói com o modelo antigo até fechar o jogo (KZS-102).
- O primeiro tiro inimigo de cada sessão causava um engasgo (KZS-100).
- A linha dos fios do Kaizz anunciava "−0 %" de recarga (KZS-101).

![A câmera antes e depois](imagens/camera-antes-depois.jpg)

![Lutas em quatro mundos, hoje](imagens/lutas-depois.jpg)

## 2. Arquivos e sistemas

De `74c3645` ao fim da O6: 129 arquivos, 72 deles de código do jogo.

- **Refeitos:** música (`src/audio/conductor.ts`, `soundtrack.ts`, `instrumentBank.ts`), telas de derrota e de pausa.
- **Novos:** falas (`src/data/voices.ts`, `src/narrative/voices.ts`), regras de elite (`src/sim/eliteTraits.ts`), qualidade automática (`src/app/autoQuality.ts`), peças guardadas entre andares (`src/render/kits/shelves.ts`).
- **Não mudou:** vida, dano, ouro e chances de prêmio. Partidas salvas de versões anteriores abrem como antes.

## 3. Testes

| Prova | Resultado |
|---|---|
| Tipos do código | Sem erro |
| Testes de unidade | 2 498 passaram, 0 falhas; 23 são medições que só rodam quando pedidas |
| Medições de desempenho | 18 de 18 |
| Roteiros no navegador | 25 de 27 na primeira passada; os 2 restantes passaram depois do conserto (abaixo) |
| Partida inteira do robô | Dois chefes, 12 salas, 102 inimigos, vitória, Ecos salvos |
| Fluxos do pedido | Começar, continuar, escolher herói, Lar, seis mundos, salas, lutas, magias, chefes, prêmios, desbloqueios, vitória, derrota e volta ao Lar: cobertos |
| Sessão longa | 18 andares sem crescer em memória de vídeo |
| Limite de desenho | Baixo 89 de 180, Médio 107 de 195 |
| Versão desktop, em Linux | 51 de 51 |

**O que falhou e por quê:**

- **Arquivos do herói (4 de 6).** Um caso cobrava a regra antiga: nada pedido no menu. O outro levou ao defeito KZS-102, corrigido no jogo. Agora 6 de 6.
- **Duas janelas (tempo esgotado).** Sem placa de vídeo, a segunda janela leva 30 s para abrir ao lado da primeira; a versão anterior demora o mesmo. Aumentei a espera do roteiro, não as exigências. Agora 4 de 4.
- **Desktop (49 de 50).** O roteiro cobrava que fechar o jogo pagasse a partida. Desde a Fase 2 ela fica guardada para continuar. Roteiro atualizado para a regra atual.
- **Em aberto (KZS-103):** em 2 de 21 fechamentos pela tecla Alt+F4, no Linux, o programa ainda estava aberto depois de 20 s. O progresso estava salvo nas duas vezes. A causa não foi achada; desconfio do teclado simulado, sem prova.

## 4. O que segue pendente

**Do jogo, sem depender de ninguém:**

- Soberano Oco e Seu Eco passaram pela revisão de identidade depois deste relatório (`SOBERANO.md`, `SEU_ECO.md`). Os inimigos comuns também (`INIMIGOS_COMUNS.md`): corpo e voz para os 27 e regra nova para 13.
- Relíquias só mudam números (BLD-1); sigilos parecidos entre si (BLD-2).
- Sobra de memória em luta: 27 MB em 30 s, 17 MB com o jogo aquecido. A meta era 10 MB.
- O primeiro andar de cada mundo ainda custa de 90 a 340 ms.
- Vessa se confunde com o vermelho da Cidadela e Orin com o azul das Ruínas.

**Dependem de uma decisão sua:**

- Eventos com prêmio nos outros quatro mundos.
- Caminho novo da Floresta: está pronto e desligado.
- "Votos", a dificuldade opcional.
- Primeira peça de equipamento ser sempre uma arma.
- Prêmio do baú secreto em perfil novo.
- Testes automáticos no GitHub, nome do estúdio e conta da Steam.

**Dependem de pessoas ou aparelhos:** ouvir a trilha, jogar, medir quadros por segundo, abrir no Windows, usar um controle físico e um leitor de tela, revisar as falas nos dois idiomas.

## 5. Riscos de lançamento

| Risco | Por quê | O que resolve |
|---|---|---|
| **Desempenho desconhecido** | Nenhuma medida em placa de vídeo | Uma tarde num PC comum e num Steam Deck |
| **Dificuldade errada** | Ajustada só com robô | Cinco a dez pessoas de fora |
| **Som que não agrada** | Composto em código, nunca ouvido por ninguém | Uma sessão de escuta; depois decidir sobre um músico |
| **Windows** | O pacote só foi aberto em Linux | Abrir num Windows real |
| **Conformidade** | Sem revisão jurídica | Advogado e contador, antes de vender |
| **Fim de jogo curto** | O robô gasta todos os Ecos em 17 vitórias | "Votos" ou outro objetivo longo |

## 6. Notas

5 é funcional, 7 é bom, 9 é padrão dos melhores do gênero. "Antes" é o quadro de 25/12 já com a Fase 2. Uma área que só uma pessoa pode confirmar não passa de 7. Arte e Chefes passam um pouco porque você aprovou parte deles.

| Categoria | Antes | Agora | Evidência | O que falta para subir |
|---|---|---|---|---|
| Arte | 7 | **7,5** | Heróis esculpidos (Kaizz e Vessa aprovados), magias, mapas e câmera refeitos; imagens vistas | Seu olhar nos outros quatro heróis |
| Animações | não havia | **7** | Movimento de heróis, inimigos e chefes aprovado por você | Bateria de 16 casos do pedido de movimento |
| Combate | 7 | **7** | Armas, regras de elite e pausa no golpe entraram, mas ninguém sentiu | Jogadores |
| Inimigos | 6,5 | **7** | Grupos de 3 a 6 e elites com regra | Identidade dos comuns |
| Chefes | 7 | **7,5** | Seis de oito lutas revistas, falas e música própria | Soberano e Eco; derrotas de pessoas |
| Biomas | 6 | **7** | Salas, arenas e caminhos próprios; ar e trilha de cada mundo | Pessoas |
| Exploração | 5 | **6** | Segredos, mecanismos, altares e achados nos cinco mundos | Ligar a Floresta nova; eventos nos outros mundos |
| Interface | 7 | **7** | 24 telas conferidas em duas configurações; derrota e pausa úteis | Iniciantes sem ajuda; leitor de tela |
| Áudio | 4 | **6** | Trilha, ambiente e momentos cobertos, com teste que impede evento mudo | **Ninguém ouviu** |
| Progressão | 5,5 | **6** | 29 conquistas, equipamentos e maestria | Objetivo depois da 17.ª vitória |
| Performance | 5,5 | **6** | Andar em 14 a 119 ms, sem engasgo de shader, 18 andares sem vazamento | Placa de vídeo real |
| Estabilidade | 7 | **7** | Bateria completa; três defeitos achados e corrigidos na prova, um em aberto | Windows; testes automáticos |
| **Experiência geral** | 6 | **6,5** | O conjunto agora tem som, voz e resposta | Gente de fora jogando |

## 7. Próximas prioridades

1. Identidade do Soberano Oco e de Seu Eco, as duas últimas lutas da história.
2. Inimigos comuns de cada mundo.
3. Relíquias que mudam a jogada, e não só o número.
4. Bateria de movimento e acabamento do combate visual.
5. **Com você:** jogar uma hora, ouvir a trilha e abrir no Windows. É o que mais muda as notas.
