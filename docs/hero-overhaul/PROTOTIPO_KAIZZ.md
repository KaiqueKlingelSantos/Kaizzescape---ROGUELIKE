# Protótipo de qualidade: Kaizz (Fase C)

Situação: **aprovado pelo dono em 30/12/2026.** Depois disso o rosto de Kaizz foi refeito com a mesma técnica dos outros (veja `EXPANSAO.md`); roupa, silhueta e tear são os deste documento.

## O que mudou

| | Antes | Agora |
|---|---|---|
| Rosto | Elipsoide com peças coladas | Escultura por medidas: testa, arcada, maçãs, nariz com narinas, lábios, pálpebras, mandíbula, orelhas; íris pintada |
| Expressões | As sete formas existiam, mas quase não se liam | As sete legíveis no retrato |
| Cabelo | Seis tubos | Mechas em camadas com fios pintados |
| Roupa | Blocos de cor lisos | Lã com dobras a partir do cinto e dos ombros, rasgos costurados, três remendos, barra tecida, forro ameixa |
| Mãos | Cilindros | Dedos com juntas, unhas, linho enrolado |
| Materiais | Um só, com paleta | Lã, linho, couro, madeira, latão e pele, cada um com seu brilho e relevo |
| Silhueta | Sino simétrico | Capuz pontudo com cauda, casaco aberto e mais longo à esquerda, tear com largura de harpa |
| Luz | Contorno néon ciano em volta do corpo | Luz de borda na cor do próprio tecido, discreta de perto e moderada em jogo; clarão de dano que não apaga mais o corpo |

O que **não** mudou: esqueleto, 12 clipes, passos, tempos de ataque, colisão, dano, velocidade, saves.

## Critérios

| | Critério | Resultado | Como foi visto |
|---|---|---|---|
| K1 | Rosto com planos e sete expressões | Cumprido | `kaizz-expressoes.webp` |
| K2 | Sem superfície lisa; quatro materiais distintos | Cumprido | Retrato e capturas |
| K3 | Silhueta em preto, sem arma | Cumprido depois de correção: a primeira versão falhava de frente, e o casaco e o tear foram refeitos | `kaizz-silhueta-antes-depois.webp` |
| K4 | 12 clipes, passos e seis categorias de arma | Cumprido. Os 12 clipes vistos em tiras no visualizador, já com o corpo final; um golpe de cada categoria visto no jogo | `kaizz-seis-armas.webp` |
| K5 | Leitura nos seis mundos | Cumprido, parado e correndo | `kaizz-seis-mundos-antes-depois.webp` |
| K6 | Dentro dos tetos | Cumprido: 33 811 de 34 000 triângulos de perto, 10 289 de 12 000 em jogo, 2,81 de 3 MB, 3 desenhos | Validador e testes |
| K7 | Antes e depois reais | Cumprido: neutro, mundos e combate | Esta pasta |

O "antes" é o jogo compilado com o modelo antigo, no mesmo roteiro de captura.

## Arquitetura

Escultura em código, transferida para um modelo leve com três imagens (cor, relevo, superfície). A técnica está em `docs/characters/CHARACTER_ASSET_PIPELINE.md` §14.
As ferramentas (`art/blender/kzs/`) servem aos seis; de Kaizz é só `heroes/sculpt/kaizz.py`. Nenhum modelo externo, digitalização ou arte gerada por IA.
Nenhum agente paralelo foi usado: as especialidades do pedido foram feitas em etapas.

## Pendências e limites

- Quadros por segundo em placa de vídeo real e no Steam Deck não podem ser medidos aqui.
- Seu Eco ainda copia o corpo antigo, feito por código. Será tratado junto com a luta dele.
- Os outros cinco heróis já estão no novo padrão (`EXPANSAO.md`).
- Os equipamentos vestidos (capacete, peitoral, luvas, botas) ainda não aparecem no corpo; vêm depois dos corpos novos.
- Só o dono avaliou a arte; nenhuma outra pessoa viu.
