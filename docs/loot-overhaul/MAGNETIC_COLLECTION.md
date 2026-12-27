# Coleta magnética

O sistema é o mesmo (`src/sim/pickups.ts`). Alcance, velocidade e quem pode pegar **não mudaram**: 2,8 m em luta, 14 m com a sala limpa.

| Antes | Agora |
|---|---|
| moedas da mesma pilha partiam juntas | partem em fila, 0,045 s entre elas, seis turnos |
| todas pela mesma linha | cada uma desenhada um pouco para o seu lado; voltam à linha antes de chegar |
| item dentro de um bloco sólido ficava preso | é solto e chega |
| ouro no chão se perdia no portal | vai junto para a bolsa, inclusive o do baú ainda abrindo |

O desvio é só imagem: a posição usada pelas regras continua a mesma.

## Obstáculos

- Só parte se não houver parede no caminho. Atrás de uma, espera 3 s e vem mesmo assim.
- Medido: 38.462 moedas largadas em cada canto e beirada de 12 andares por mundo, com o herói no meio da sala. **Depois da mudança, nenhuma ficou.** Antes, 979 (todas nascidas dentro de pedra).
- Cura e mana que o herói não pode usar continuam no chão, visíveis e mais apagadas, até ele precisar. Não vão junto pelo portal.
