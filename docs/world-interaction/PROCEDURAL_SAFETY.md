# Segurança da geração procedural

**Status:** IMPLEMENTADA, AGUARDANDO VALIDAÇÃO (Fase 8, §12 do pedido "World Interaction & Secret Discovery Overhaul").

## 1. As garantias e quem as prova

| Garantia (§12) | Como é garantida | Teste |
|---|---|---|
| Nenhuma passagem obrigatória bloqueada | O validador do andar alcança toda sala sem abrir segredo; se falhar, o andar é gerado de novo | `dungeon`, `world-safety` |
| Nenhum mecanismo inacessível | Cada peça precisa ser alcançada a pé com a parede fechada; se uma não couber, o andar fica sem mecanismo | `mechanisms`, `world-safety` |
| Nenhum puzzle sem solução | O golpe na parede sempre abre. O mecanismo é só a segunda chave | `mechanisms` |
| Nada essencial fora do mapa ou dentro de obstáculo | Todo objeto fica em piso, na sala dele, com espaço para o corpo do herói | `world-safety` |
| Sem softlock | Todas as salas são vencidas, as portas reabrem, o chefe cai, o portal surge e encerra o andar | `world-safety` |
| Recompensa única | Cada baú, altar, escolha e vestígio é pedido três vezes seguidas e paga uma | `world-safety` |
| Evento não se resolve duas vezes | O mesmo teste, e a parede aberta não abre de novo | `world-safety`, `traces` |
| Sem perda de progresso | O vestígio lido é gravado na hora; mecanismos não gravam nada | `traces` |
| Magia nunca é obrigatória | Todo chão perigoso se contorna a pé; nenhum mecanismo pede elemento | `ground`, `mechanisms` |

## 2. O teste que percorre o andar inteiro

`tests/world-safety.test.ts` não olha um sistema por vez. Ele anda pelo andar como o herói anda, com o corpo do herói, numa grade de meio bloco, e confere tudo o que surge no caminho.

- **Em cada execução:** 60 sementes em cada um dos cinco mundos.
- **Rodada longa:** 500 sementes por mundo, **2.500 andares, nenhum defeito**. Repetir: `KZS_SAFETY_SEEDS=500 npx vitest run tests/world-safety.test.ts`.
- **O teste enxerga defeitos?** Plantei três de propósito (baú que paga sempre, objeto fora do piso livre, porta que não reabre). Os três foram pegos.

## 3. A variedade coberta

300 sementes por mundo, cerca de 3.960 salas em cada um:

| | Medido |
|---|---|
| Tamanho da sala | 49 a 484 blocos, mediana 224 (Catacumbas: 81 a 484, mediana 240) |
| Portas por sala | 1: 2.466 · 2: 187 · 3: 746 · 4: 560 |
| Tipos | início, luta, elite, chefe, loja, tesouro, evento e secreta |
| Andares com sala secreta | 252 de 300, nas quatro direções (norte 62, sul 78, leste 60, oeste 52) |
| Andares com mecanismo | 79 a 111 de 300 |

As rotas alternativas da Floresta, desligadas por padrão, têm testes próprios (`explore`).

## 4. O que esta fase encontrou e corrigiu

| Defeito | Como apareceu | Correção |
|---|---|---|
| **O herói travava na quina de um obstáculo.** Bastava andar em linha reta e raspar 10 cm nela para parar de vez | O roteiro que joga com teclas ficou preso nas Catacumbas | O passo perde só a parte que empurra contra a quina (`roundCorners`). Parede lisa e velocidade não mudam (`tests/motion.test.ts`) |
| O nó de caminho nascia colado ao baú e às relíquias na sala das Gêmeas de Cera, e a tecla oferecia o objeto errado | O mesmo roteiro | Nasce do outro lado do baú |
| Tecla apertada num mecanismo adormecido ou num vestígio durante a luta não dizia nada | Revisão da §11 | Um som curto e uma frase dizem por quê |

O primeiro existia antes deste pedido e valia para o jogo inteiro.

## 5. O que não está garantido

- Sementes fora das testadas. 2.500 andares são evidência forte, não prova.
- O Coração da Prisão e o Lar têm mapa fixo e testes próprios.
