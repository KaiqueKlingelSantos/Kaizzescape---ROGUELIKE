# O5 · Detalhes de jogo

Traços de elite têm documento próprio: `docs/enemy-boss-overhaul/ELITES.md`. Testes: `tests/game-details.test.ts`.

## Pausa no golpe (CMB-3)

Regra: a luta parada soma menos de 3 % do tempo. Medido com o robô, 5 mundos, Kaizz e Brann (`KZS_PAUSE_PROBE=1`).

| Versão | Parte da luta parada | Decisão |
|---|---|---|
| Antes | 1,97 a 2,96 % | |
| 0,02 s em todo golpe que acerta | 2,67 a 3,51 % | **Recusada**: passa do limite com Kaizz em todos os mundos |
| 0,025 s na morte de inimigo comum | 2,39 a 3,09 % | Passa por pouco |
| **0,02 s na morte, explosão 10 % mais curta** | **2,20 a 2,87 %** | Ficou |

O golpe comum continua sem pausa. O peso dele vem do clarão, do som e do tranco do corpo, que não param o jogo.

## Regras pequenas (CMB-6)

| Regra | Antes | Agora |
|---|---|---|
| Comando durante o avanço | Golpe ou segundo avanço pedido no começo se perdia: o avanço dura 0,20 s e a memória, 0,15 s | Guardado até o fim do avanço |
| Desequilíbrio do inimigo | Só som | Som e anel claro que se abre debaixo dele |
| Reação inimiga no herói | O vapor tirava o controle por 0,7 s sem nada avisar | Fere, mas nunca tira o controle. No inimigo, nada muda |
| Áreas no chão | Sem limite | 40; a mais antiga some |
| Armadilhas no chão | Sem limite (81 vistas) | 16; a mais antiga já armada estoura, então nenhuma se perde |

Os limites não mudam o equilíbrio: a medição de dano por sigilo (`npm run probe:loom -- parts`) sai idêntica com e sem eles.

## Conquistas (PRG-3)

Eram 17 e cobriam 3 lutas de chefe. Agora são 29: todo chefe (Morvane, Gêmeas, Hemora, Desfiador e Seu Eco entraram), uma vitória com cada herói e a Travessia.

- As doze novas **não pagam Ecos**, para não mexer na economia sem autorização.
- Quem já tinha vencido um chefe ou a Travessia recebe a conquista no fim da próxima jornada. A de herói pede uma vitória nova.
