# KAIZZESCAPE — Roteiro da transformação

Base: `FULL_GAME_AUDIT.md` e `QUALITY_SCORECARD.md` (25/12/2026). Cada fase termina com um relatório, a bateria completa de testes e a sua aprovação. Nenhuma fase começa com problema crítico aberto. Nada é publicado, comprado ou contratado sem o seu sim.

| Fase | Conteúdo | Estado |
|---|---|---|
| 1. Auditoria | Este conjunto de documentos | Concluída |
| 2. Prioridades críticas | Ensinar a jogar e consertar o que é certo | Implementada, aguardando você jogar (`PHASE_2_REPORT.md`). Falta 2E, que depende do seu sim |
| 3. Fatia premium | A Floresta e o Lar no nível final | Não iniciada |
| 4. Expansão | Os outros mundos no nível da Floresta | Não iniciada |
| 5. Polimento | Acabamento, acessibilidade, limpeza | Não iniciada |
| 6. Playtest | Pessoas reais, três grupos | Protocolo pronto em `docs/playtest/` |
| 7. Finalização | Regressão, aparelhos, checklist de lançamento | Não iniciada |

## Fase 2 — Prioridades críticas

Ordem por certeza e valor. Os blocos 2A e 2B são consertos pequenos, sem mudança de balanceamento.

| Bloco | Itens | O que você nota |
|---|---|---|
| 2A. Consertos certos | CMB-1, CMB-2, CMB-4, NAR-1, UX-4, EXP-5, BOS-2 (conserto) | Fenda não prende, controle acerta de perto, páginas secretas abrem, projéteis com cara de ameaça |
| 2B. Informação | UX-3, EXP-3, BOS-1 | Loja explica, mapa mostra o que há nas portas, chefe sempre à vista |
| 2C. Segurança do progresso | STB-1, STB-2, STB-3, UX-2 passo 1 | Nada se perde por queda ou aba esquecida |
| 2D. Aprender jogando | **UX-1**, NAR-3 | O primeiro andar ensina sem texto longo |
| 2E. Proteção | ENG-1 | Testes rodam sozinhos (se você autorizar) |

**Aprovação:** nenhum crítico aberto; um teste por regra corrigida; bateria sem falhas; você joga do zero, sem ajuda, e aprova. O UX-1 só fecha de vez com 5 iniciantes.

## Fase 3 — Fatia premium: Lar + Floresta

Tudo no nível final num mundo só, para servir de régua.

1. Exploração nova da Floresta ligada, depois do seu teste (EXP-1).
2. ~~Câmera e centro das salas (ART-1, ART-2)~~ implementados, aguardando você aprovar.
3. Tema musical, ambiente e eventos mudos da Floresta e do Lar (AUD-1, 3, 4), com sessão de escuta (AUD-2).
4. Falas de Thornveil, Garrow, Sel e heróis; os dois personagens refeitos (NAR-2, ART-4); telas do Lar (UX-10).
5. ~~Traços de elite e primeiras relíquias que mudam ações (ENM-3, BLD-1)~~ implementados, aguardando você jogar.
6. ~~Continuar partida (UX-2 passo 2)~~ feito na Fase 2; ~~cartões~~ (UX-5, implementado, aguardando você jogar) e tela de derrota (UX-6).
7. Montagem de andar e escolha de qualidade (PRF-2, PRF-3), com medidas no seu computador (PRF-1).

**Aprovação:** galeria antes e depois; orçamento de desenho mantido; Combate, Direção artística, Exploração e UI ≥ 7,5 e Áudio ≥ 7, com evidência; você responde "sim" à pergunta do jogador para a primeira hora de jogo.

## Fase 4 — Expansão

Um mundo por vez, na ordem das Costuras: encontros (~~ENM-1~~ critério atingido, ~~ENM-4~~ critério atingido), ~~formas de sala (EXP-2)~~ feitas, bifurcação e três eventos (EXP-4), ~~cor de contraste (ART-3)~~ implementada, aguardando você ver, tema e ambiente, falas do chefe. Depois: dificuldade e semente (PRG-2, semente digitável feita, níveis esperam você), conquistas (PRG-3), ~~melhorias (PRG-4)~~ implementadas, aguardando pessoas, ~~sigilos parecidos (BLD-2)~~ implementados, aguardando você jogar.

**Aprovação por mundo:** ≥ 3 inimigos por onda; nenhum mapa repetido entre mundos; ≥ 4 eventos; dificuldade medida de novo antes e depois.

> **ENM-1 não espera a Fase 4 inteira.** É o maior ganho isolado de diversão. Recomendo adiantar a tabela de encontros das Catacumbas para o fim da Fase 2 como piloto. Ela muda o balanceamento, por isso depende do seu sim e de medições antes e depois.

## Fase 5 — Polimento
| Item | Situação em 01/01/2027 |
|---|---|
| CMB-6, UX-7, UX-9, STB-4, STB-5, PRF-5, ENG-2 | Feitos, com teste |
| ART-5, UX-8 | Feitos, aguardando você ver; ACC-06 (dificuldade) é decisão sua |
| AUD-5 | Implementado, aguardando você ouvir |
| CMB-5 | Implementado, falta ver em tela rápida |
| CMB-3 | Pausas em 2,10 % da luta (limite 3 %); falta o teste cego com 5 pessoas |
| PRF-4 | Parcial: 32 a 35 MB em 30 s, critério 10. Recomendo parar aqui até alguém ver um engasgo |

O detalhe e a prova de cada um estão em `FULL_GAME_AUDIT.md`.

**Aprovação:** lista zerada ou recusada por você, item a item.

## Fase 6 — Playtest
Três grupos (iniciantes, intermediários, experientes), com o protocolo e o painel já prontos. Fecha ENM-2, BLD-3, PRG-1 e BOS-4. Nenhum resultado será inventado.
**Aprovação:** ≥ 10 pessoas; mudanças de números só com os dados na mão.

## Fase 7 — Finalização
Regressão completa, Windows e Steam Deck, revisão jurídica (`docs/compliance/`), `FINAL_RELEASE_CHECKLIST.md`.
**Aprovação:** zero crítico e zero alto; notas refeitas; sua autorização expressa para qualquer publicação.

## Decisões que só você pode tomar

| Decisão | Minha recomendação | Quando |
|---|---|---|
| Adiantar as lutas em grupo | Feito nas regiões 2 a 5, com medição antes e depois | Fase 2 |
| Testes automáticos no GitHub | Sim; usa a cota do seu plano, e confirmo os limites antes de ligar | Fase 2 |
| Ligar a exploração nova da Floresta | Depois de você jogar (`docs/biome-exploration/HOW_TO_PLAY.md`) | Fase 3 |
| Trilha composta em código ou por músico | Começar em código na Floresta, ouvir, e só então decidir se contrata | Fase 3 |
| Celular faz parte do produto? | Não agora: avisar na tela e focar em PC e Steam Deck | Fase 5 |
| Níveis de dificuldade e ajuda | Sim, os dois, como opção | Fase 4 |

## Depende de pessoas ou de fora
Ouvir o som · jogar em Windows e Steam Deck · controle físico · grupos de teste · advogado · músico ou licenças, se você escolher esse caminho.

## Documentos do conjunto pedido
Escritos em 01/01/2027, uma página cada: [ART_DIRECTION](ART_DIRECTION.md), [GAMEPLAY_QUALITY](GAMEPLAY_QUALITY.md), [BIOME_QUALITY](BIOME_QUALITY.md), [BOSS_QUALITY](BOSS_QUALITY.md), [NARRATIVE_QUALITY](NARRATIVE_QUALITY.md), [AUDIO_QUALITY](AUDIO_QUALITY.md) e [FINAL_RELEASE_CHECKLIST](FINAL_RELEASE_CHECKLIST.md).

Faltam dois, de propósito: `PERFORMANCE_REPORT`, que nasce com a primeira medida em aparelho real, e `PLAYTEST_REPORT`, com as primeiras pessoas. Escrevê-los agora seria inventar resultados.
