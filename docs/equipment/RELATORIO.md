# Armas, equipamentos e maestria: relatório final das etapas R e U

30/12/2026. Junta os pedidos "COMPLETE WEAPON & EQUIPMENT SYSTEM" (R) e "WEAPON MASTERY SYSTEM" (U). O que falta do pedido de arte
(peças **vestidas** no corpo) espera os corpos novos dos heróis e não está aqui. Os papéis de estúdio foram cumpridos em etapas;
**nenhum agente paralelo foi executado**.

## 1. Diagnóstico inicial
O jogo tinha um golpe só, instantâneo e igual para todos, sem arma, sem peças e sem atributos centralizados (`AUDITORIA.md`,
`MAESTRIA_AUDITORIA.md`). O caminho de dano, os elementos, o equilíbrio dos inimigos, o save e o loot já serviam e ficaram.

## 2. O que foi reaproveitado e o que é novo
| Reaproveitado | Novo |
|---|---|
| caminho único de dano, reações, equilíbrio, atordoamento | golpe em três tempos (`sim/swing.ts`), sequência, golpe carregado |
| projéteis e explosões do Tear | seis categorias (`data/movesets.ts`), dezoito armas |
| relíquias, conjuntos, sigilos: categorias à parte, iguais | seis espaços de equipamento, dezoito peças, virtudes, propriedades sorteadas |
| baús, elites, chefes, mercador | sorteio próprio de peças: o acaso dos outros espólios não mudou |
| save com migração | versão 6: arsenal dividido, roupa por herói |
| esqueleto e clipes dos heróis | arma na mão com braços resolvidos até o cabo, base dos pés, arma guardada no Lar |

**Números:** 6 categorias, 7 espaços (arma + 6), 36 itens (18 armas, 6 delas lendárias; 18 peças), 5 raridades. Os valores moram em
`data/gear.ts` e `data/movesets.ts`; nenhuma regra pergunta pelo nome de uma arma.

## 3. Interface
Mercador, achado no chão, escolha do chefe, equipamento na pausa, arsenal e forja no Lar. Comparação diz o que sobe, o que desce, que
regra entra e que golpe muda. Mouse, teclado e controle; português e inglês. Capturas: `relatorio/telas.webp`.

## 4. Animação e capturas reais
- `relatorio/lendarias.webp`: o golpe próprio das seis lendárias, fotografado no jogo.
- `relatorio/guardadas.webp`: as seis categorias guardadas no Lar.
- A Agulha do Tear, a Lâmina Sanguínea, os Corta-Fios, o Catalisador do Vazio, o Códice da Tempestade e O Último Veredito têm uma
  mudança de sequência cada, com regra testada, não só número maior.

## 5. Balanceamento medido
**Isto é simulação.** Bonecos não morrem, não desviam e não batem; o robô desvia mal. Os números comparam peças entre si e não dizem
como uma montagem se sente na mão de alguém. Para repetir: `npm run probe:gear`.

Dano por segundo, Kaizz, item raro (ou lendário), com magias:

| | um inimigo | seis inimigos |
|---|---|---|
| sem arma | 97 | 367 |
| espadas | 118 a 128 | 568 a 773 |
| adagas | 112 a 115 (Corta-Fios 162) | 432 a 455 |
| machados | 104 a 118 | 508 a 603 |
| lanças | 100 a 109 | 305 a 357 |
| cajados (de longe) | 67 a 81 | 222 a 317 |
| grimórios (de longe) | 71 a 88 | 233 a 462 |
| só magia, de longe | 54 | 202 |

A arma mais forte faz 1,48× a mediana contra um e 1,73× contra seis. Cajado e grimório somam de 25 % a 65 % a quem luta de longe.

| Montagem | contra um (× mediana das outras) | contra seis | vida efetiva (sem → com) |
|---|---|---|---|
| Berserker (Vessa) | 1,40 | 1,42 | 125 → 176 |
| Arcanista (Orin) | 0,72 | 0,78 | 85 → 105 |
| Assassino (Kaizz) | 1,46 | 0,93 | 100 → 98 |
| Guardião (Brann) | 0,46 | 0,77 | 150 → 257 |
| Elementalista (Ilunë) | 0,60 | 1,07 | 95 → 87 |

Nenhuma passa de 2×, a meta escrita antes. O Guardião paga em dano o que ganha em vida. Salas jogadas pelo robô (82 por montagem):
Floresta de 7–10 s para 5,2–5,8 s; Ruínas de 14–36 s para 9–12 s, com vida perdida de 5–18 % para 2–5 %.

**Achado levado ao balanceamento geral (pedido W):** o limite de 12 de vida por segundo só vale para o roubo **do golpe**. O roubo dos
atributos, do sangue e dos sigilos não tem limite por segundo: o Berserker curou 44,9 por segundo contra seis bonecos.

## 6. Testes
153 testes próprios (`gear*`, `swing`, `arsenal`), dentro da suíte de 2 079 aprovados, 14 pulados e 0 falhas. Tipos sem erro. Medição
de desempenho: 12 de 12. Bateria no navegador: ver §8.

## 7. Critérios
| Critério | Situação |
|---|---|
| Sem item, jogo igual ao de antes | testado |
| Categoria muda alcance, ritmo e regra | testado |
| Atributo com origem e soma exata | testado |
| Limites e trocas sem lucro | testado |
| Raridade dentro de ±1 ponto | testado |
| Save 5 → 6 sem perda | testado |
| Mão no cabo a menos de 3 cm nos seis heróis | testado |
| Cinco montagens abaixo de 2× | medido em simulação |
| Nenhum portal exige item | o piloto automático vence sem arsenal |

## 8. Bateria no navegador
28 passos executados no Chromium com vídeo por software: 27 passaram de primeira.

O passo do Lar (`smoke --only hearth`) reprovou. A causa não era o jogo: o roteiro ainda exigia que a tecla do Tear não
abrisse nada no Lar, e desde este trabalho ela abre o Arsenal, como o projeto pede. O roteiro agora confere o
comportamento novo por inteiro: a dica aparece, a tecla abre o Arsenal e não o Tear, Esc fecha, e o mapa continua
fechado. Repetido: 11 de 11 verificações.

Os outros passos: orçamento de desenho, fluxos de teclado e controle simulado, seis heróis, expedição, avisos, quatro
mundos em luta, exploração (seis eventos), lições, recuperação de vídeo, telas em várias resoluções, jogo em português,
três roteiros das Crônicas, partida longa, modelos dos heróis e 25 minutos de piloto automático.

## 9. Pendências
- **Ninguém jogou nem ouviu.** Peso dos golpes, sons e clareza da comparação precisam de uma pessoa.
- Controle físico, telas acima de 60 Hz e placa de vídeo real não foram testados.
- Peças vestidas (capacete, peito, mãos, pés, amuleto, anel) aparecem em ícones e modelos próprios, **ainda não no corpo**.
- O lugar das peças na economia da jornada (preço, frequência) entra na auditoria de balanceamento.
