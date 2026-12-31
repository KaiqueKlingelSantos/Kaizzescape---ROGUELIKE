# Os seis heróis: entrega executiva (Fases F e G)

Feito por um só agente, em etapas; **nenhum agente paralelo foi usado**. Kaizz e Vessa foram aprovados pelo dono; Brann, Orin, Sefa e Ilunë aguardam.

**Os seis em três situações** (neutro, luz de um bioma, combate real): [tres-situacoes.webp](herois/tres-situacoes.webp).
Antes e depois de cada um: `herois/` e `prototipo/`.

## 1. Diagnóstico inicial
[AUDITORIA.md](AUDITORIA.md): corpos de blocos lisos, uma paleta só, rostos de elipsoide, silhuetas em sino, contorno néon para separar do chão.

## 2. Direção artística e conceitos
[DIRECAO_ARTISTICA.md](DIRECAO_ARTISTICA.md): fantasia sombria esculpida, com ficha de dez itens por herói. Ilunë segue sem rosto, pela história.

## 3. O que melhorou
| | |
|---|---|
| Anatomia | Rostos por medidas (testa, arcada, nariz, lábios, pálpebras), mãos com juntas, um porte para cada herói |
| Materiais | Lã, linho, couro, brocado, seda, latão, ferro e madeira, com brilho e relevo próprios |
| Roupas e acessórios | Dobras, costuras, remendos, joias lapidadas; panos de Sefa caem para cima |
| Animações | Os mesmos 12 clipes e tempos; passos e peso próprios de cada um |
| Armas | As seis categorias na mão de cada herói ([folha](herois/armas-seis-por-seis.jpg)) |
| Equipamentos | Seis espaços vestidos no corpo (`docs/equipment/VISUAL_RELATORIO.md`) |

## 4. Acabamento desta fase
- **Sefa** corria tão inclinada que, vindo para a câmera, virava uma bola. Agora voa mais ereta. Só a pose mudou: velocidade e colisão são as mesmas.
- **Brann** é marrom sobre chão marrom. Recebe mais luz de borda em jogo (0,85 em vez de 0,45), na cor do próprio tecido, sem brilho novo.
- **Faixa do andar:** numa tela de 640 px ela virava uma coluna de uma palavra por linha, em cima do herói. Agora tem largura mínima.

## 5. Modelos, arquivos e otimização
- Modelos: `public/models/heroes/*.glb`, um por herói, dois níveis de detalhe, três imagens, no máximo 3 MB, 3 desenhos.
- Escultura: `art/blender/heroes/` e `art/blender/kzs/`. No jogo: `src/render/heroAssets.ts`, `src/data/heroAssets.ts`.
- Em jogo, de 8.799 a 11.792 triângulos por herói; de perto, até 33.811. Um só modelo, sem cópias por combinação de equipamento.

## 6. Testes obrigatórios (§16)
| Teste | Como foi feito | Resultado |
|---|---|---|
| Seis heróis, 12 animações | Validador e tiras vistas; parado, corrida, esquiva, magia, golpe, dano e queda no jogo | Passou |
| Seis categorias de arma e seis espaços | `e2e/worn.mjs`, 110 verificações, feitas no pedido T e não repetidas aqui | Passou |
| Seis mundos, claros e escuros | Capturas por herói em `herois/` | Passou; ver pendências |
| Efeitos elementais, grupos e chefes | Cada herói em luta de grupo e contra um chefe, nas fases 1 a 3 | Passou |
| Morte, renascimento, troca de herói e de equipamento | Testes do Lar, da expedição e do equipamento no navegador, antes dos três ajustes da seção 4 | Passou |
| Resoluções | 1280 × 800 e 1920 × 1080 em dez telas; 640 × 480 em jogo | Passou, com o conserto da faixa |
| Desempenho | Número de desenhos dentro do teto | Passou; quadros por segundo não medidos |

Tipos sem erro; 2.152 testes de unidade (22 fora, como antes); banco de desempenho 17 de 17; modelo de Sefa refeito duas vezes com o mesmo
resultado; carga dos modelos no navegador 6 de 6; dez telas conferidas em dois tamanhos.

## 7. Critérios (§17)
Os doze foram atendidos no que se pode ver em captura e teste. O 11 (desempenho) só está provado em número de desenhos e triângulos, não em placa real.

## 8. Pendências
- Vessa na Cidadela é vermelho sobre vermelho: o anel no chão e a gola clara a separam, mas é a combinação mais difícil do jogo.
- Orin nas Ruínas é azul sobre azul, pelo mesmo motivo.
- Seu Eco ainda copia o corpo antigo; fica para a luta dele.
- As expressões de Sefa com o rosto novo não foram vistas uma a uma.
- Nada foi medido em placa de vídeo nem no Steam Deck, e ninguém jogou.
