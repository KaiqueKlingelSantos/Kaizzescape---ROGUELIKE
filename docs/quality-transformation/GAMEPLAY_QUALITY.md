# Jogabilidade: o padrão do combate

01/01/2027. Regras de sensação do combate, cada uma com o teste que a prende.

| Regra | Como está | Prova |
|---|---|---|
| O comando vale no quadro em que é dado | A magia sai no mesmo passo; comando durante esquiva ou pausa fica guardado | `tests/game-details.test.ts` |
| A pausa de impacto é tempero | 2,10 % da luta; só morte, crítico, reação e explosão que acerta | `tests/game-details.test.ts`, limite 3 % |
| Nenhum efeito tira o controle do herói | O vapor atordoa inimigos, nunca quem joga | idem |
| Golpe de corpo para no muro | O aviso desenha só até onde o golpe chega | `tests/fair-combat.test.ts` |
| Ninguém é golpeado sem aviso | Todo golpe que fere tem sinal no chão, no corpo ou na borda da tela, e a derrota diz como responder | `tests/threats.test.ts`, `tests/defeat.test.ts` |
| Arma muda o jeito de bater, não só o número | Cada categoria tem ritmo e corte próprios | [armas](../equipment/RELATORIO.md) |
| Cura tem teto | 12 por segundo, tudo somado | `tests/balance.test.ts` |

**Equilíbrio, medido com robô:** os seis heróis terminam os seis mundos. Perfis novos venceram todos os portais em 94 de 96 casos. O detalhe está em [balance](../balance/RELATORIO.md).

## O que falta
- **Gente jogando.** O robô não sente peso, cansaço nem diversão.
- Teste cego do peso dos golpes com 5 pessoas; um controle físico.
- Fracos conhecidos: armas longas ganham 15 % no meio do jogo; Ruínas e Vazio são os andares mais leves.
- **Decisões suas:** "Votos" e opções de dificuldade.
