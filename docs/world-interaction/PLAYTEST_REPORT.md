# Relatório de teste das interações

**Data:** 29/12/2026. **Quem jogou:** um roteiro automático. **Nenhuma pessoa jogou ainda.**

## 1. O que cada tipo de teste prova

| Tipo | Feito? | O que prova |
|---|---|---|
| Testes automáticos | Sim | As regras valem em milhares de andares |
| Integração no navegador | Sim | A versão montada funciona do começo ao fim com teclas, mouse e controle virtual |
| Validação visual | Sim, por imagens | As peças aparecem e se movem como descrito |
| Teste manual | **Não** | – |
| Playtest com jogadores | **Não** | Se é claro, divertido e memorável |

## 2. Os 15 itens

`e2e/world-protocol.mjs` joga a versão montada. O herói anda, bate, lança magia e aperta teclas como um jogador. O roteiro o coloca na sala e derrota os inimigos; todo o resto é entrada de verdade.

- **Teclado e mouse**, abrindo a parede pelo mecanismo: cinco mundos.
- **Controle virtual**, abrindo a parede com um golpe: cinco mundos.

| # | Item | Floresta | Catacumbas | Cidadela | Ruínas | Vazio |
|---|---|---|---|---|---|---|
| 1 | Descobrir a parede | imagens | imagens | imagens | imagens | imagens |
| 2 | Abrir a parede | ✓ ✓ | ✓ ✓ | ✓ ✓ | ✓ ✓ | ✓ ✓ |
| 3 | Entrar na sala secreta | ✓ ✓ | ✓ ✓ | ✓ ✓ | ✓ ✓ | ✓ ✓ |
| 4 | Mecanismo recusa durante a luta | ✓ ✓ | ✓ ✓ | ✓ ✓ | não se aplica | não se aplica |
| 5 | Magia acalma o chão | ✓ ✓ | ✓ ✓ | ✓ ✓ | ✓ ✓ | ✓ ✓ |
| 6 | Resolver o puzzle a pé | ✓ | ✓ | ✓ | ✓ | ✓ |
| 7 | Portas fecham e abrem | ✓ ✓ | ✓ ✓ | ✓ ✓ | ✓ ✓ | ✓ ✓ |
| 8 | Objeto quebra | ✓ ✓ | ✓ ✓ | ✓ ✓ | ✓ ✓ | ✓ ✓ |
| 9 | Vestígio é lido sem pausar | ✓ ✓ | ✓ ✓ | ✓ ✓ | ✓ ✓ | ✓ ✓ |
| 10 | Baú e altar pagam uma vez | ✓ ✓ | ✓ ✓ | ✓ ✓ | ✓ ✓ | ✓ ✓ |
| 11 | Chefe: sala fecha, nome, saída | ✓ ✓ | ✓ ✓ | ✓ ✓ | ✓ ✓ | ✓ ✓ |
| 12 | Controle | ✓ | ✓ | ✓ | ✓ | ✓ |
| 13 | Teclado | ✓ | ✓ | ✓ | ✓ | ✓ |
| 14 | Sementes diferentes | 500 | 500 | 500 | 500 | 500 |
| 15 | Desempenho | §3 | §3 | §3 | §3 | §3 |

Dois sinais: teclado e controle. O item 4 não se aplica às lajes e ao anel, que se usam pisando. No item 6, os dois sinais seriam o mesmo mecanismo; com controle a parede foi aberta por golpe.

**Item 1 é o mais fraco.** O roteiro sabe onde a parede está. Se alguém percebe a pista sozinho, só uma pessoa jogando responde.

## 3. Desempenho

Medido por contagem, porque este computador desenha sem placa de vídeo. **FPS real: não medido.**

| Medida | Resultado |
|---|---|
| Desenhos por quadro nas 6 cenas de referência | Todas dentro do limite: 180 na qualidade baixa, 195 na média |
| Luta cheia com cinco explosões, qualidade média | 124 na Floresta, 117 no Vazio |
| Memória em 3 jornadas seguidas (18 andares) | Sem crescimento de geometrias nem de texturas; memória estável dentro de 8 MB |
| Simulação | 12 de 12 medições de desempenho dentro da meta |

Outras rodadas na mesma versão: 1.888 testes automáticos, 22 de 22 com teclado, 8 de 8 com o jogador automático.

## 4. O que o protocolo encontrou

1. O herói travava na quina de obstáculos. Corrigido (`PROCEDURAL_SAFETY.md`, §4).
2. O nó de caminho nascia colado ao baú na sala das Gêmeas de Cera. Corrigido.

## 5. O que falta

- Pessoas jogando. O roteiro da sessão já existe em `docs/playtest/`.
- Alguém ouvir os sons.
- Controle físico, Windows, Steam Deck, tela de 120 Hz e placa de vídeo real.
- Leitor de tela no texto dos vestígios.
