# Desempenho dos espólios

**Medido** em 27/12/2026, em navegador com desenho por software. Isso conta desenhos e triângulos com precisão, mas **não diz nada sobre quadros por segundo** numa placa de vídeo real.

| Cena | Desenhos antes | Depois |
|---|---|---|
| Bolsa de 8 / 30 / 120 de ouro | 53 / 53 / 53 | 53 / 54 / 55 |
| Elite cai | 58 | 61 |
| Chefe cai | 71 | 72 |
| 192 de ouro, 3 curas, 3 manas ao mesmo tempo | não medido | 56 |

Limites do projeto: 180 no Baixo, 195 no Médio. As seis cenas de controle ficaram entre 29 e 102.

## Decisões

- Cada tipo é um lote só (instâncias), qualquer que seja a quantidade. Os cacos do mundo são mais um lote.
- **Lote cheio dobra de tamanho** em vez de esconder o item. Testado com 700 curas juntas. O robô chegou a 29 itens no máximo em 50 andares, então crescer é raro.
- As moedas soltas param em 150: o enfeite cede lugar, o prêmio nunca.
- Formas e materiais são criados uma vez por andar. Nada é criado por quadro.
- Três jornadas seguidas (18 andares): nenhum crescimento de formas, texturas ou programas; memória dentro de 8 MB.
- Testes de velocidade da simulação: 12 de 12.
